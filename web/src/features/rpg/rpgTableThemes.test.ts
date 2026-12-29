import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error: a plain Node script, without type declarations
import { BRIDGE_PATH, bridgeRole, renderBridge } from '../../../scripts/rpg-theme-bridge.mjs';
import { RPG_PLAY_PANEL_IDS } from './rpgPlayPanelList';
import {
  RPG_CONTRAST_PAIRS,
  RPG_FRAME_TEXT,
  RPG_PAGE_TEXT,
  RPG_TABLE_THEME_IDS,
  RPG_TABLE_THEMES,
  RPG_THEME_TOKENS,
  genreKey,
  tableThemeAttributes,
  tableThemeFor,
  type RpgTableThemeId,
} from './rpgTableThemes';

const THEMES_DIR = join(process.cwd(), 'src/features/rpg/themes');
const ASSETS = join(THEMES_DIR, 'assets');
const GENRE_THEMES = RPG_TABLE_THEMES.filter((theme) => theme.id !== 'omnix');
const SYSTEM_FONTS = new Set(['georgia', 'times new roman', 'serif', 'sans-serif', 'system-ui', 'segoe ui', 'roboto',
  'helvetica neue', 'arial', '-apple-system', 'ui-serif', 'ui-sans-serif', 'palatino linotype', 'monospace']);

function themeTokens(id: RpgTableThemeId): Map<string, string> {
  const text = readFileSync(join(THEMES_DIR, `${id}.css`), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const tokens = new Map<string, string>();
  for (const match of text.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/g)) tokens.set(match[1], match[2].trim());
  return tokens;
}

function luminance(hex: string): number {
  const channel = (offset: number) => {
    const value = Number.parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

/** `top` laid over `bottom` at `alpha`, as a six-digit hex colour. */
function blend(top: string, bottom: string, alpha: number): string {
  const mix = (offset: number) => {
    const value = Math.round(Number.parseInt(top.slice(offset, offset + 2), 16) * alpha
      + Number.parseInt(bottom.slice(offset, offset + 2), 16) * (1 - alpha));
    return value.toString(16).padStart(2, '0');
  };
  return `#${mix(1)}${mix(3)}${mix(5)}`;
}

/** The colour of `var(--rpg-x)` or `color-mix(in srgb, a N%, b)`, with the theme's tokens read by `token`. */
function resolved(value: string, token: (name: string) => string): string {
  const text = value.trim();
  const named = /^var\(--rpg-([a-z-]+)\)$/.exec(text);
  if (named) return token(named[1]);
  const mixed = /^color-mix\(in srgb, (var\([^)]+\)) (\d+)%, (var\([^)]+\))\)$/.exec(text);
  if (!mixed) throw new Error(`not a colour the check can read: ${text}`);
  return blend(resolved(mixed[1], token), resolved(mixed[3], token), Number(mixed[2]) / 100);
}

/** The stops of a gradient made of the theme's colours. */
function gradientStops(value: string, token: (name: string) => string): string[] {
  return [...value.matchAll(/color-mix\(in srgb, var\([^)]+\) \d+%, var\([^)]+\)\)|var\(--rpg-[a-z-]+\)/g)]
    .map((match) => resolved(match[0], token));
}

describe('the resolver (6.4)', () => {
  it('matches a genre whole against the aliases, as the server normalizes it', () => {
    expect(genreKey('Space Opera')).toBe('space_opera');
    expect(tableThemeFor({ genre: 'Space Opera' })).toBe('space');
    expect(tableThemeFor({ genre: 'space_fantasy' })).toBe('space');
    expect(tableThemeFor({ genre: 'grimdark', artStyle: 'cyber' })).toBe('medieval');
    expect(tableThemeFor({ genre: 'Noir' })).toBe('modern');
    expect(tableThemeFor({ genre: 'gothic horror' })).toBe('horror');
  });

  it('never splits a genre into words: one listed nowhere takes its art style', () => {
    expect(tableThemeFor({ genre: 'steampunk', artStyle: 'village' })).toBe('fantasy');
    expect(tableThemeFor({ genre: 'neon_noir', artStyle: 'cyber' })).toBe('cyberpunk');
    expect(tableThemeFor({ genre: 'horror_comedy' })).toBe('fantasy');
  });

  it('reads neither as Fantasy, and a style no theme claims as Omnix', () => {
    expect(tableThemeFor({})).toBe('fantasy');
    expect(tableThemeFor({ genre: '', artStyle: '' })).toBe('fantasy');
    expect(tableThemeFor({ genre: 'steampunk', artStyle: 'watercolour' })).toBe('omnix');
  });

  it('lists no alias or art style under two themes', () => {
    for (const field of ['aliases', 'artStyles'] as const) {
      const all = RPG_TABLE_THEMES.flatMap((theme) => theme[field]);
      expect(new Set(all).size).toBe(all.length);
    }
    for (const alias of RPG_TABLE_THEMES.flatMap((theme) => theme.aliases)) expect(genreKey(alias)).toBe(alias);
  });
});

describe('each theme stylesheet (6.6)', () => {
  it.each(GENRE_THEMES.map((theme) => theme.id))('%s holds the contract tokens and nothing else', (id) => {
    const raw = readFileSync(join(THEMES_DIR, `${id}.css`), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(raw).not.toMatch(/@font-face|url\(|data-omnix-(appearance|theme)/);
    const selectors = [...raw.matchAll(/([^{}]+)\{/g)].map((match) => match[1].trim());
    expect(selectors).toEqual(['@layer themes', `[data-rpg-theme="${id}"]`]);
    const tokens = themeTokens(id);
    expect([...tokens.keys()].sort()).toEqual(Object.keys(RPG_THEME_TOKENS).map((name) => `--rpg-${name}`).sort());
    const font = RPG_TABLE_THEMES.find((theme) => theme.id === id)?.kit?.font?.family.toLowerCase();
    for (const [name, kind] of Object.entries(RPG_THEME_TOKENS)) {
      const value = tokens.get(`--rpg-${name}`) ?? '';
      if (kind === 'colour') expect(value, name).toMatch(/^#[0-9a-f]{6}$/);
      if (kind === 'material') {
        expect(value, name).not.toMatch(/#|url\(/);
        for (const ref of value.matchAll(/var\(--rpg-([a-z-]+)\)/g)) expect(RPG_THEME_TOKENS[ref[1] as keyof typeof RPG_THEME_TOKENS], ref[1]).toBe('colour');
      }
      if (name === 'story-font' || name === 'heading-font') {
        const families = value.split(',').map((family) => family.trim().replace(/^'|'$/g, '').toLowerCase());
        for (const family of families) {
          const allowed = SYSTEM_FONTS.has(family) || (name === 'heading-font' && family === font);
          expect(allowed, `${name}: ${family}`).toBe(true);
        }
      }
    }
  });

  it('has a stylesheet for every theme in the catalog, and the catalog has every stylesheet', () => {
    const files = readdirSync(THEMES_DIR).filter((name) => name.endsWith('.css')).map((name) => name.replace('.css', ''));
    const notThemes = ['bridge', 'table'];
    expect(files.filter((name) => !notThemes.includes(name)).sort()).toEqual([...RPG_TABLE_THEME_IDS].sort());
  });

  it.each(GENRE_THEMES.map((theme) => theme.id))('%s meets the contrast bar on every pair, stop and texture', (id) => {
    const tokens = themeTokens(id);
    const colour = (name: string) => tokens.get(`--rpg-${name}`) as string;
    for (const pair of RPG_CONTRAST_PAIRS) {
      expect(contrast(colour(pair.fg), colour(pair.bg)), `${pair.fg} on ${pair.bg}`).toBeGreaterThanOrEqual(pair.min);
    }
    const kit = RPG_TABLE_THEMES.find((theme) => theme.id === id)!.kit!;
    const fills = gradientStops(tokens.get('--rpg-surface-fill') ?? '', colour);
    expect(fills.length).toBeGreaterThan(0);
    for (const fill of [...fills, kit.material.lightest, kit.material.darkest]) {
      for (const text of RPG_PAGE_TEXT) expect(contrast(colour(text), fill), `${text} on ${fill}`).toBeGreaterThanOrEqual(4.5);
    }
    for (const fill of [colour('frame-fill'), kit.frameMaterial.lightest, kit.frameMaterial.darkest]) {
      for (const text of RPG_FRAME_TEXT) expect(contrast(colour(text), fill), `${text} on ${fill}`).toBeGreaterThanOrEqual(text === 'icon-colour' ? 3 : 4.5);
    }
    const lit = gradientStops(tokens.get('--rpg-accent-fill') ?? '', colour);
    expect(lit.length).toBeGreaterThan(0);
    for (const fill of lit) expect(contrast(colour('accent-ink'), fill), `accent-ink on ${fill}`).toBeGreaterThanOrEqual(4.5);
  });

  it.each(GENRE_THEMES.filter((theme) => theme.framedPanel).map((theme) => theme.id))("%s's side panel, of the frame's material, is as readable", (id) => {
    const tokens = themeTokens(id);
    const own = (name: string) => tokens.get(`--rpg-${name}`) as string;
    const table = readFileSync(join(THEMES_DIR, 'table.css'), 'utf8').replace(/\r\n/g, '\n');
    const block = /\[data-rpg-panel="frame"\] \.rpg-play-panel \{([\s\S]*?)\n {2}\}/.exec(table)![1];
    const panel = new Map([...block.matchAll(/--rpg-([a-z-]+): ([^;]+);/g)].map((match) => [match[1], resolved(match[2], own)]));
    const colour = (name: string) => panel.get(name) ?? own(name);
    const { lightest, darkest } = RPG_TABLE_THEMES.find((theme) => theme.id === id)!.kit!.frameMaterial;
    for (const fill of [lightest, darkest, ...['surface', 'surface-raised', 'surface-sunken', 'hover-surface', 'pressed-surface'].map(colour)]) {
      for (const text of RPG_PAGE_TEXT) expect(contrast(colour(text), fill), `${text} on ${fill}`).toBeGreaterThanOrEqual(4.5);
    }
    for (const line of ['edge', 'focus']) expect(contrast(colour(line), colour('surface')), line).toBeGreaterThanOrEqual(3);
  });
});

describe('each kit (6.5)', () => {
  const provenance = readFileSync(join(ASSETS, 'PROVENANCE.md'), 'utf8');

  it('names only files that exist, and every file in its folder is named or is its font licence', () => {
    for (const theme of GENRE_THEMES) {
      const kit = theme.kit;
      expect(kit, theme.id).not.toBeNull();
      const named = [kit?.frame?.src, kit?.emblem, kit?.material.src, kit?.frameMaterial.src, kit?.backdrop, kit?.font?.src,
        ...Object.values(kit?.icons ?? {})].filter((url): url is string => Boolean(url));
      const files = readdirSync(join(ASSETS, theme.id));
      for (const file of files) {
        if (file === kit?.font?.licence) continue;
        expect(named.some((url) => url.split('?')[0].endsWith(`/${theme.id}/${file}`)), `${theme.id}/${file} is named`).toBe(true);
      }
      if (kit?.font) expect(existsSync(join(ASSETS, theme.id, kit.font.licence))).toBe(true);
      if (kit?.icons) expect(Object.keys(kit.icons).sort()).toEqual([...RPG_PLAY_PANEL_IDS].sort());
      for (const file of files) expect(provenance, `${theme.id}/${file} has a provenance line`).toContain(`| ${theme.id}/${file} |`);
    }
  });

  it('keeps what was measured of each material true to its file', () => {
    const facts = JSON.parse(readFileSync(join(ASSETS, 'materials.json'), 'utf8')) as Record<string, { sha256: string }>;
    for (const theme of GENRE_THEMES) {
      for (const name of ['material.webp', 'frame-material.webp']) {
        const hash = createHash('sha256').update(readFileSync(join(ASSETS, theme.id, name))).digest('hex');
        expect(facts[`${theme.id}/${name}`].sha256, `${theme.id}/${name}: run scripts/rpg_theme_materials.py`).toBe(hash);
      }
    }
    expect(Object.keys(facts)).toHaveLength(GENRE_THEMES.length * 2);
  });

  it("draws each frame at the slice and width its manifest names", () => {
    for (const theme of GENRE_THEMES) {
      const frame = theme.kit?.frame;
      if (!frame) continue;
      expect(themeTokens(theme.id).get('--rpg-frame-slice'), theme.id).toBe(String(frame.slice));
      expect(themeTokens(theme.id).get('--rpg-frame-width'), theme.id).toBe(frame.width);
      expect(themeTokens(theme.id).get('--rpg-frame-reach'), theme.id).toBe(frame.reach);
      // Without a size of its own a border image is stretched over the whole panel before it is sliced.
      expect(readFileSync(join(ASSETS, theme.id, 'frame.svg'), 'utf8'), theme.id).toMatch(/<svg [^>]*width="\d+" height="\d+"/);
    }
  });

  it('carries its art to the workspace root as tokens, never in a stylesheet', () => {
    const fantasy = tableThemeAttributes('fantasy');
    expect(fantasy['data-rpg-theme']).toBe('fantasy');
    expect(fantasy.style['--rpg-frame-image']).toMatch(/^url\(".*frame\.svg(\?[^"]*)?"\)$/);
    expect(tableThemeAttributes('modern').style['--rpg-frame-image']).toBe('none');
    expect(fantasy.style['--rpg-material-image']).toMatch(/material\.webp/);
    expect(fantasy['data-rpg-panel']).toBe('frame');
    expect(tableThemeAttributes('space')['data-rpg-panel']).toBeUndefined();
    expect(fantasy['data-own-theme']).toBe('');
    expect(fantasy.style.colorScheme).toBe('light');
    expect(tableThemeAttributes('omnix')).toEqual({ 'data-rpg-theme': 'omnix', 'data-own-theme': undefined, style: {} });
  });
});

describe('the bridge (6.3)', () => {
  it('is what its script would write: every app token the RPG reads means a theme colour', () => {
    expect(readFileSync(BRIDGE_PATH, 'utf8').replace(/\r\n/g, '\n')).toBe(renderBridge());
  });

  it('reads app tokens by role and step', () => {
    expect(bridgeRole('--fg-slate-930')).toBe('ink');
    expect(bridgeRole('--fg-slate-730')).toBe('ink-muted');
    expect(bridgeRole('--bg-slate-130')).toBe('surface-sunken');
    expect(bridgeRole('--fg-red-770')).toBe('danger');
    expect(bridgeRole('--c-yellow-910')).toBe('highlight');
    expect(bridgeRole('--c-neutral-0')).toBe('shadow');
    expect(bridgeRole('--omnix-topbar-height')).toBeNull();
  });
});

describe('forced colours (6.6)', () => {
  it('gives up the materials under Windows high contrast', () => {
    const table = readFileSync(join(THEMES_DIR, 'table.css'), 'utf8');
    const forced = table.slice(table.indexOf('@media (forced-colors: active)'));
    expect(forced).toContain('border-image: none');
    expect(forced).toContain('background: Canvas');
    expect(forced).toContain('outline: 2px solid Highlight');
  });
});
