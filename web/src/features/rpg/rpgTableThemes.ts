import { useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import { withRpgTransition } from '../../design/motion/crossfade';
import type { RpgRailPanelId } from './rpgPlayPanelList';
import MATERIALS from './themes/assets/materials.json';

/**
 * The table themes (play-screen-look.md, 6): the one list of ids, what each looks like, which worlds it dresses, its
 * kit of art, and the one resolver from a world to a theme. The appearance settings, the play screen and the tests
 * all read it.
 */
export type RpgTableThemeId = 'omnix' | 'fantasy' | 'medieval' | 'cyberpunk' | 'space' | 'modern' | 'horror';
export type RpgThemeBrightness = 'light' | 'dark' | 'app';

/** The token contract (6.2): every `--rpg-*` token a genre theme sets, and its kind. */
export const RPG_THEME_TOKENS = {
  surface: 'colour', 'surface-raised': 'colour', 'surface-sunken': 'colour', ink: 'colour', 'ink-muted': 'colour',
  rule: 'colour', edge: 'colour', accent: 'colour', 'accent-text': 'colour', 'accent-ink': 'colour',
  highlight: 'colour', focus: 'colour', 'hover-surface': 'colour', 'pressed-surface': 'colour',
  'disabled-ink': 'colour', 'disabled-surface': 'colour', danger: 'colour', success: 'colour', warning: 'colour',
  'meter-health': 'colour', 'meter-stamina': 'colour', 'meter-mana': 'colour', 'meter-needs': 'colour', 'meter-xp': 'colour',
  'meter-track': 'colour', 'icon-colour': 'colour', shadow: 'colour', glare: 'colour', 'frame-fill': 'colour',
  'frame-ink': 'colour', 'frame-focus': 'colour', 'frame-danger': 'colour', 'frame-success': 'colour', 'frame-warning': 'colour',
  speech: 'colour', 'speech-ink': 'colour',
  'surface-fill': 'material', 'surface-shadow': 'material', 'accent-fill': 'material', glow: 'material', 'frame-slice': 'material',
  'frame-width': 'material', 'frame-reach': 'material', radius: 'material', 'backdrop-scrim': 'material',
  'story-font': 'type', 'heading-font': 'type', 'story-size': 'type',
} as const;
export type RpgThemeToken = keyof typeof RPG_THEME_TOKENS;

/** The art tokens, set on the workspace from a kit (6.5): no theme stylesheet names a file. */
export const RPG_ART_TOKENS = ['--rpg-frame-image', '--rpg-emblem-image', '--rpg-material-image', '--rpg-frame-material-image',
  '--rpg-backdrop-image'] as const;

/**
 * The colour pairs the RPG's stylesheets put together (6.6), each with WCAG's bar: 4.5 for text, 3 for a boundary,
 * a focus ring, an icon or a meter. A surface with a gradient fill is checked at every stop, and a painted one at its
 * material's lightest and darkest pixel.
 */
export const RPG_CONTRAST_PAIRS: ReadonlyArray<{ fg: RpgThemeToken; bg: RpgThemeToken; min: number }> = [
  ...(['surface', 'surface-raised', 'surface-sunken', 'hover-surface', 'pressed-surface'] as const).flatMap((bg) => [
    { fg: 'ink' as const, bg, min: 4.5 },
    { fg: 'ink-muted' as const, bg, min: 4.5 },
    { fg: 'accent-text' as const, bg, min: 4.5 },
    { fg: 'highlight' as const, bg, min: 4.5 },
    { fg: 'danger' as const, bg, min: 4.5 },
    { fg: 'success' as const, bg, min: 4.5 },
    { fg: 'warning' as const, bg, min: 4.5 },
  ]),
  { fg: 'accent-ink', bg: 'accent', min: 4.5 },
  { fg: 'speech-ink', bg: 'speech', min: 4.5 },
  { fg: 'frame-ink', bg: 'frame-fill', min: 4.5 },
  { fg: 'edge', bg: 'surface', min: 3 },
  { fg: 'focus', bg: 'surface', min: 3 },
  { fg: 'frame-focus', bg: 'frame-fill', min: 3 },
  { fg: 'icon-colour', bg: 'frame-fill', min: 3 },
  { fg: 'meter-health', bg: 'meter-track', min: 3 },
  { fg: 'meter-stamina', bg: 'meter-track', min: 3 },
  { fg: 'meter-mana', bg: 'meter-track', min: 3 },
  { fg: 'meter-needs', bg: 'meter-track', min: 3 },
  { fg: 'meter-xp', bg: 'meter-track', min: 3 },
];

/** Text drawn straight on the page's material: checked against the paint itself. */
export const RPG_PAGE_TEXT: readonly RpgThemeToken[] = ['ink', 'ink-muted', 'accent-text', 'highlight', 'danger', 'success', 'warning'];
/** Text drawn straight on the frame's material: the header, the rail and a side panel made of it. */
export const RPG_FRAME_TEXT: readonly RpgThemeToken[] = ['frame-ink', 'icon-colour', 'frame-danger', 'frame-success', 'frame-warning'];

/** A painted surface: a tiling picture, with its lightest and darkest pixel as `materials.json` measured them (6.6). */
export interface RpgThemeMaterial { src: string; lightest: string; darkest: string }

export interface RpgThemeKit {
  frame?: { src: string; slice: number; width: string; reach: string };
  emblem?: string;
  /** The seven panels' icons by their stable ids, or null for the shared default icons. */
  icons: Record<RpgRailPanelId, string> | null;
  /** What the page's text lies on: parchment, glass, plaster. */
  material: RpgThemeMaterial;
  /** What the header, the rail and a side panel of the frame are made of: leather, iron, steel. */
  frameMaterial: RpgThemeMaterial;
  backdrop?: string;
  font?: { family: string; src: string; weight: string; licence: string };
}

export interface RpgTableTheme {
  id: RpgTableThemeId;
  label: string;
  description: string;
  brightness: RpgThemeBrightness;
  /** Genre keys, matched whole and only whole (Q-615). */
  aliases: readonly string[];
  /** The art styles it dresses when the genre matches no alias. */
  artStyles: readonly string[];
  kit: RpgThemeKit | null;
  /** The side panel is of the frame's material and ink, beside a light page; else it is a page like the story's. */
  framedPanel?: boolean;
  /** The preview card's colours: its frame, its surface, its ink and its accent. */
  preview: { frame: string; surface: string; ink: string; accent: string };
}

// `no-inline`: a kit's file stays a file, fetched only when its theme is on screen (6.5), however small.
const KIT_FILES = import.meta.glob<string>('./themes/assets/*/*.{svg,webp,woff2}', { query: '?no-inline', import: 'default', eager: true });

/** A kit file's URL: the one place a kit's files are named. Exported for the manifest test. */
export function kitFile(theme: RpgTableThemeId, name: string): string {
  const url = KIT_FILES[`./themes/assets/${theme}/${name}`];
  if (!url) throw new Error(`table theme ${theme}: no kit file ${name}`);
  return url;
}

function painted(theme: RpgTableThemeId, name: 'material.webp' | 'frame-material.webp'): RpgThemeMaterial {
  const { lightest, darkest } = MATERIALS[`${theme}/${name}` as keyof typeof MATERIALS];
  return { src: kitFile(theme, name), lightest, darkest };
}

function kit(theme: RpgTableThemeId, parts: {
  frame?: { slice: number; width: string; reach: string };
  icons?: boolean;
  backdrop?: boolean;
  font?: { family: string; weight: string };
}): RpgThemeKit {
  const icons = parts.icons
    ? Object.fromEntries((['pack', 'character', 'journal', 'world', 'game-master', 'voices', 'settings'] as const)
      .map((id) => [id, kitFile(theme, `icon-${id}.svg`)])) as Record<RpgRailPanelId, string>
    : null;
  return {
    frame: parts.frame ? { src: kitFile(theme, 'frame.svg'), ...parts.frame } : undefined,
    emblem: kitFile(theme, 'emblem.svg'),
    icons,
    material: painted(theme, 'material.webp'),
    frameMaterial: painted(theme, 'frame-material.webp'),
    backdrop: parts.backdrop ? kitFile(theme, 'backdrop.svg') : undefined,
    font: parts.font ? { ...parts.font, src: kitFile(theme, 'heading.woff2'), licence: 'OFL.txt' } : undefined,
  };
}

export const RPG_TABLE_THEMES: readonly RpgTableTheme[] = [
  {
    id: 'fantasy', label: 'Fantasy', brightness: 'light',
    description: 'Worn parchment in a carved wooden frame, brass trim and gold icons.',
    aliases: ['fantasy', 'classic_fantasy', 'high_fantasy', 'epic_fantasy', 'sword_and_sorcery', 'fairy_tale', 'mythic'],
    artStyles: ['village'],
    kit: kit('fantasy', {
      frame: { slice: 76, width: '12px', reach: '34px' }, icons: true,
      font: { family: 'Omnix Cinzel', weight: '700' },
    }),
    framedPanel: true,
    preview: { frame: '#3a2414', surface: '#efe2c4', ink: '#2b1d10', accent: '#e8c46a' },
  },
  {
    id: 'medieval', label: 'Medieval', brightness: 'light',
    description: 'Rough parchment in riveted iron plates, with muted gold.',
    aliases: ['medieval', 'historical', 'historical_fantasy', 'low_fantasy', 'dark_fantasy', 'grimdark', 'political',
      'intrigue', 'survival'],
    artStyles: [],
    kit: kit('medieval', {
      frame: { slice: 76, width: '11px', reach: '34px' },
      font: { family: 'Omnix IM Fell English SC', weight: '400' },
    }),
    framedPanel: true,
    preview: { frame: '#1b1a19', surface: '#ddcda8', ink: '#241b12', accent: '#d4b062' },
  },
  {
    id: 'cyberpunk', label: 'Cyberpunk', brightness: 'dark',
    description: 'Dark glass behind thin neon lines, magenta and cyan.',
    aliases: ['cyberpunk', 'cyber', 'dystopia', 'dystopian'],
    artStyles: ['cyber'],
    kit: kit('cyberpunk', {
      frame: { slice: 76, width: '10px', reach: '38px' },
      font: { family: 'Omnix Orbitron', weight: '600' },
    }),
    preview: { frame: '#07050e', surface: '#120d1f', ink: '#eae6ff', accent: '#ff2bd6' },
  },
  {
    id: 'space', label: 'Space', brightness: 'dark',
    description: 'Deep space and holographic blue, in rounded instrument frames.',
    aliases: ['space', 'space_opera', 'space_fantasy', 'science_fantasy', 'sci_fi', 'scifi', 'science_fiction'],
    artStyles: [],
    kit: kit('space', {
      frame: { slice: 76, width: '10px', reach: '36px' }, backdrop: true,
      font: { family: 'Omnix Exo 2', weight: '600' },
    }),
    preview: { frame: '#050912', surface: '#0c1424', ink: '#e4efff', accent: '#5ab0ff' },
  },
  {
    id: 'modern', label: 'Modern', brightness: 'light',
    description: 'Clean light panels with a steel-blue header and rail.',
    aliases: ['modern', 'contemporary', 'urban_fantasy', 'mystery', 'noir', 'thriller', 'detective', 'urban'],
    artStyles: [],
    kit: kit('modern', {}),
    preview: { frame: '#34536f', surface: '#ffffff', ink: '#1b2430', accent: '#2f5f8f' },
  },
  {
    id: 'horror', label: 'Horror', brightness: 'dark',
    description: 'Dark gothic panels, blackened wood and muted blood red.',
    aliases: ['horror', 'gothic', 'gothic_horror', 'cosmic_horror'],
    artStyles: [],
    kit: kit('horror', {
      frame: { slice: 76, width: '10px', reach: '34px' },
      font: { family: 'Omnix Cormorant SC', weight: '600' },
    }),
    preview: { frame: '#0d0a0a', surface: '#1a1414', ink: '#e8dcd6', accent: '#8f1d17' },
  },
  {
    id: 'omnix', label: 'Omnix', brightness: 'app',
    description: "Your app theme's own look, as everywhere else in Omnix.",
    aliases: [], artStyles: [], kit: null,
    preview: { frame: '#1e2233', surface: '#2a2f45', ink: '#e8ecf8', accent: '#8b7bff' },
  },
];

export const RPG_TABLE_THEME_IDS = RPG_TABLE_THEMES.map((theme) => theme.id);

export function rpgTableTheme(id: RpgTableThemeId): RpgTableTheme {
  return RPG_TABLE_THEMES.find((theme) => theme.id === id) ?? RPG_TABLE_THEMES[RPG_TABLE_THEMES.length - 1];
}

/** A genre as the server normalizes it (`normalize_genre_key`): lower case, words joined by `_`. */
export function genreKey(value: string | null | undefined): string {
  return (String(value ?? '').toLowerCase().match(/[a-z0-9]+/g) ?? []).join('_');
}

/**
 * The one resolver from a world to a theme (6.4, Q-602, Q-615): its genre matched whole against the aliases, else its
 * art style, else Fantasy when neither is set, else Omnix for a style no theme claims.
 */
export function tableThemeFor(world: { genre?: string | null; artStyle?: string | null }): RpgTableThemeId {
  const genre = genreKey(world.genre);
  if (genre) {
    const byGenre = RPG_TABLE_THEMES.find((theme) => theme.aliases.includes(genre));
    if (byGenre) return byGenre.id;
  }
  const style = String(world.artStyle ?? '').trim().toLowerCase();
  if (style) return RPG_TABLE_THEMES.find((theme) => theme.artStyles.includes(style))?.id ?? 'omnix';
  return 'fantasy';
}

/* The player's choice (6.4): Follow the world, or one theme for every campaign, kept in the browser. */
export const TABLE_THEME_KEY = 'omnix.rpg.tableTheme';
export const TABLE_THEME_NOTICE_KEY = 'omnix.rpg.tableThemeNoticeSeen';
export type RpgTableThemeChoice = 'follow' | RpgTableThemeId;
const CHANGED = 'omnix-rpg-table-theme';

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function keep(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // A browser that keeps nothing goes on as it was.
  }
}

function tellOfChange() {
  window.dispatchEvent(new Event(CHANGED));
}

export function tableThemeChoice(): RpgTableThemeChoice {
  const value = read(TABLE_THEME_KEY);
  return value && (RPG_TABLE_THEME_IDS as readonly string[]).includes(value) ? value as RpgTableThemeId : 'follow';
}

/**
 * A new choice restyles the play screen inside the RPG's typed crossfade (6.7, Q-611), the new look drawn at once. It
 * is kept before the crossfade starts, so leaving the page straight away loses nothing. Chosen on the Settings page,
 * where no play screen shows, it changes at once.
 */
export function setTableThemeChoice(choice: RpgTableThemeChoice) {
  keep(TABLE_THEME_KEY, choice);
  if (document.querySelector('.rpg-workstation')) withRpgTransition(() => flushSync(tellOfChange));
  else tellOfChange();
}

export function tableThemeNoticeSeen(): boolean {
  return read(TABLE_THEME_NOTICE_KEY) === '1';
}

export function dismissTableThemeNotice() {
  keep(TABLE_THEME_NOTICE_KEY, '1');
  tellOfChange();
}

function subscribe(listener: () => void) {
  window.addEventListener(CHANGED, listener);
  window.addEventListener('storage', listener);
  return () => {
    window.removeEventListener(CHANGED, listener);
    window.removeEventListener('storage', listener);
  };
}

export function useTableThemeChoice(): RpgTableThemeChoice {
  return useSyncExternalStore(subscribe, tableThemeChoice, () => 'follow');
}

export function useTableThemeNoticeSeen(): boolean {
  return useSyncExternalStore(subscribe, tableThemeNoticeSeen, () => true);
}

const registered = new Set<string>();

/** Registers a kit's font the first time its theme is applied, so a player of another theme never downloads it. */
export function registerKitFont(theme: RpgTableTheme) {
  const font = theme.kit?.font;
  if (!font || registered.has(font.family) || typeof FontFace === 'undefined' || !document.fonts) return;
  registered.add(font.family);
  const face = new FontFace(font.family, `url(${font.src}) format('woff2')`, { display: 'swap', weight: font.weight });
  document.fonts.add(face);
  void face.load().catch(() => undefined);  // the heading's system stack stands in
}

/**
 * What a theme sets on the workspace root (6.5): its name, its brightness and its art, the only place art reaches the
 * page. `data-rpg-panel` says the side panel is made of the frame. `data-own-theme` tells the app theme's rules for plain elements (`button`, `input`, `p`) to leave it alone.
 */
export function tableThemeAttributes(id: RpgTableThemeId): {
  'data-rpg-theme': RpgTableThemeId; 'data-rpg-panel': 'frame' | undefined; 'data-own-theme': string | undefined; style: Record<string, string>;
} {
  const theme = rpgTableTheme(id);
  const art = theme.kit;
  const style: Record<string, string> = theme.brightness === 'app' ? {} : { colorScheme: theme.brightness };
  if (art) {
    style['--rpg-frame-image'] = art.frame ? `url("${art.frame.src}")` : 'none';
    style['--rpg-emblem-image'] = art.emblem ? `url("${art.emblem}")` : 'none';
    style['--rpg-material-image'] = `url("${art.material.src}")`;
    style['--rpg-frame-material-image'] = `url("${art.frameMaterial.src}")`;
    style['--rpg-backdrop-image'] = `url("${art.backdrop ?? art.frameMaterial.src}")`;
  }
  return { 'data-rpg-theme': id, 'data-rpg-panel': theme.framedPanel ? 'frame' : undefined, 'data-own-theme': theme.brightness === 'app' ? undefined : '', style };
}
