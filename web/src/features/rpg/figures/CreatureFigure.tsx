/**
 * A creature's picture from its look (docs/rpg/design/looks.md, Q-283, Q-285): its body plan drawn by the parts kit,
 * standing in its habitat's light on a framed card. The same look and id draw the same markup every time.
 */
import { figureStyle, INK, oneOf, paint, seeded } from './paint';
import { type CreatureLook, kitFor } from './creatureParts';
import { PLANS } from './creaturePlans';
import { f, g, h, type Node } from './shapes';

const SIZES = ['tiny', 'small', 'medium', 'large', 'huge'] as const;
const SCALE: Record<(typeof SIZES)[number], number> = { tiny: 0.62, small: 0.78, medium: 0.92, large: 1, huge: 1.06 };

/** A look from the player view or a design, kept only where it reads as one; else null. */
export function creatureLookOf(value: unknown): CreatureLook | null {
  if (!value || typeof value !== 'object') return null;
  const row = value as Record<string, unknown>;
  if (typeof row.plan !== 'string' || !(row.plan in PLANS)) return null;
  const text = (key: string, fallback: string) => (typeof row[key] === 'string' ? (row[key] as string) : fallback);
  const colours = row.colours && typeof row.colours === 'object' ? (row.colours as Record<string, unknown>) : {};
  const colour = (key: string, fallback: string) => (typeof colours[key] === 'string' ? (colours[key] as string) : fallback);
  return {
    style: figureStyle(row.style), plan: row.plan, build: text('build', ''), size: oneOf(row.size, SIZES, 'medium'),
    covering: text('covering', 'fur'), pattern: text('pattern', 'none'),
    colours: { base: colour('base', 'ash'), accent: colour('accent', 'gold'), eye: colour('eye', 'gold') },
    head: text('head', 'none'), legs: text('legs', 'none'), tail: text('tail', 'none'), wings: text('wings', 'none'),
    horns: text('horns', 'none'),
    extras: Array.isArray(row.extras) ? row.extras.filter((extra): extra is string => typeof extra === 'string').slice(0, 4) : [],
    glow: row.glow === true,
  };
}

type Habitat = 'forest' | 'marsh' | 'mountain' | 'cave' | 'ember' | 'deep' | 'sand' | 'city';
const SKIES: Record<Habitat, [string, string]> = {
  forest: ['#46623a', '#1c2a17'], marsh: ['#5d8a86', '#24423f'], mountain: ['#7d93a8', '#3a4856'],
  cave: ['#3a3630', '#141210'], ember: ['#7a3018', '#2a0c06'], deep: ['#1a2f55', '#050a18'], sand: ['#d8b27a', '#8a6a3a'],
  city: ['#2a2350', '#0a0a1c'],
};
const TERRAIN_HABITAT: Record<string, Habitat> = {
  forest: 'forest', jungle: 'forest', fields: 'forest', hills: 'forest', grove: 'forest', swamp: 'marsh',
  marsh: 'marsh', coast: 'marsh', river: 'marsh', mountain: 'mountain', snow: 'mountain', tundra: 'mountain',
  underground: 'cave', cave: 'cave', cellar: 'cave', sewer: 'cave', crypt: 'cave', ruin: 'cave', mine: 'cave',
  volcanic: 'ember', desert: 'sand', urban: 'city', city: 'city', road: 'forest',
};

function habitatOf(look: CreatureLook, terrain: string | undefined): Habitat {
  if (look.plan === 'fish') return 'deep';
  const found = terrain ? TERRAIN_HABITAT[terrain.toLowerCase()] : undefined;
  if (found) return found;
  if (look.style === 'cyber') return 'city';
  if (look.covering === 'flame') return 'ember';
  return look.plan === 'bird' && look.build === 'wader' ? 'marsh' : 'forest';
}

function backdrop(habitat: Habitat, id: string): Node {
  const [top, bottom] = SKIES[habitat];
  const next = seeded(habitat);
  const ground: Record<Habitat, string | null> = { forest: '#3e301e', marsh: '#2a5052', mountain: '#6b6256', cave: '#2a2420',
    ember: '#241815', deep: null, sand: '#b08a52', city: '#15142a' };
  const parts: Node[] = [
    h('defs', null, h('linearGradient', { id: `${id}-sky`, x1: 0, y1: 0, x2: 0, y2: 1 },
      h('stop', { offset: 0, stopColor: top }), h('stop', { offset: 1, stopColor: bottom }))),
    h('rect', { width: 160, height: 120, fill: `url(#${id}-sky)` }),
  ];
  if (habitat === 'mountain') parts.push(h('path', { d: 'M0 70L30 40L52 62L84 28L120 66L140 50L160 64V104H0Z', fill: '#5d6c7a' }), h('path', { d: 'M84 28L76 38L84 36L90 40Z', fill: '#e8eef2' }));
  if (habitat === 'city') parts.push(...[10, 34, 58, 104, 128, 146].map((x, index) => h('rect', { x, y: 30 + (index % 3) * 14, width: 18, height: 90, fill: '#1c1838' })),
    ...[16, 40, 110, 134].map((x, index) => h('rect', { x, y: 40 + index * 6, width: 4, height: 3, fill: index % 2 ? '#ff3fb0' : '#3fe0ff', opacity: 0.8 })));
  if (habitat === 'marsh') parts.push(h('path', { d: 'M8 100V60M12 100V52M16 100V66M146 100V56M150 100V48M154 100V62', stroke: '#2c4a3e', strokeWidth: 2.4, strokeLinecap: 'round' }));
  if (habitat === 'deep') parts.push(...Array.from({ length: 24 }, () => h('circle', { cx: f(next() * 160), cy: f(next() * 120), r: f(0.4 + next() * 0.8), fill: '#a9c4e8', opacity: f(0.2 + next() * 0.4) })));
  if (habitat === 'ember') parts.push(...Array.from({ length: 10 }, () => h('circle', { cx: f(next() * 160), cy: f(next() * 95), r: f(0.5 + next()), fill: '#ffae4a', opacity: f(0.4 + next() * 0.5) })));
  const soil = ground[habitat];
  if (soil) parts.push(h('path', { d: 'M0 102Q40 98 80 102T160 101V120H0Z', fill: soil }));
  return g(null, ...parts);
}

export interface CreatureFigureProps {
  look: CreatureLook;
  /** The creature's id: it seeds the drawing and names its ids. */
  seed: string;
  /** Where it was met (a bestiary row's first terrain), for its card's light. */
  terrain?: string;
  label: string;
  className?: string;
}

export function CreatureFigure({ look, seed, terrain, label, className }: CreatureFigureProps) {
  const id = `cf-${seed.replace(/[^a-zA-Z0-9_-]/g, '-')}`;
  const kit = kitFor(look, id, `${seed}:${look.plan}:${look.build}`);
  const draw = PLANS[look.plan] ?? PLANS.quadruped;
  const scale = SCALE[look.size as (typeof SIZES)[number]] ?? 0.92;
  const glow = paint(look.colours.accent, '#d9a83a');
  const frame = INK[look.style];
  return (
    <svg aria-label={label} className={className} data-plan={look.plan} role="img" viewBox="0 0 160 120">
      <defs>
        <radialGradient id={kit.glowId}>
          <stop offset="0" stopColor={glow} stopOpacity={0.75} />
          <stop offset="1" stopColor={glow} stopOpacity={0} />
        </radialGradient>
        <clipPath id={`${id}-card`}><rect height="114" rx="9" width="154" x="3" y="3" /></clipPath>
      </defs>
      <g clipPath={`url(#${id}-card)`}>
        {backdrop(habitatOf(look, terrain), id)}
        <g transform={`translate(80 104) scale(${scale}) translate(-80 -104)`}>{draw(kit)}</g>
      </g>
      <rect fill="none" height="114" rx="9" stroke={frame} strokeWidth="3" width="154" x="3" y="3" />
      <rect fill="none" height="109" opacity="0.6" rx="7" stroke={look.style === 'cyber' ? '#3fe0ff' : '#e0b85a'} strokeWidth="1" width="149" x="5.5" y="5.5" />
    </svg>
  );
}
