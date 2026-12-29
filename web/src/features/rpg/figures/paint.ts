/**
 * How a look's names become paint (docs/rpg/design/looks.md, Q-283, Q-292). A look carries only names from the
 * engine's closed lists (`world/looks/vocabulary.py`); a name the kit does not know paints as its fallback, so no
 * value from a look is ever written into the drawing as it came.
 */

export type FigureStyle = 'village' | 'cyber';

export const figureStyle = (value: unknown): FigureStyle => (value === 'cyber' ? 'cyber' : 'village');

/** The outline each style draws in. */
export const INK: Record<FigureStyle, string> = { village: '#3a2614', cyber: '#0b0f1c' };
/** The rim light a cyber figure catches from the city's signs. */
export const RIM: Record<FigureStyle, string | null> = { village: null, cyber: '#3fe0ff' };

const COLOURS: Record<string, string> = {
  ash: '#8a8c92', charcoal: '#3d3a3e', bone: '#e6dabd', cream: '#efe3c4', sand: '#cdb88a', tan: '#b08a5a',
  brown: '#7a5232', rust: '#a4552a', brick: '#9c3a2e', ochre: '#c08a2e', gold: '#d9a83a', moss: '#6f9a3a',
  olive: '#7d7a3a', pine: '#2f5a3c', teal: '#2f7a76', slate: '#5d6c7a', sky: '#8fb8d8', indigo: '#3b4f8a',
  plum: '#6a3a6a', wine: '#7a2a3a', ember: '#e8662a', frost: '#cfe6ee', ink: '#23283a', white: '#f4f1ea',
  chrome: '#c9d1d8', gunmetal: '#4a5058', neon_cyan: '#3fe0ff', neon_magenta: '#ff3fb0', neon_lime: '#a8ff3f',
  hazard: '#f2c12e',
};

export function paint(name: unknown, fallback = '#8a8c92'): string {
  return typeof name === 'string' && Object.prototype.hasOwnProperty.call(COLOURS, name) ? COLOURS[name] : fallback;
}

const SKINS: Record<string, [string, string]> = {
  porcelain: ['#f3d9c4', '#d9b49a'], fair: ['#ecc7a2', '#cda07a'], olive: ['#cf9f70', '#ad7d50'],
  tan: ['#b8825a', '#966440'], brown: ['#8e5d3c', '#6f4329'], deep: ['#5e3c27', '#45291a'],
};
export const skinOf = (name: unknown): [string, string] =>
  (typeof name === 'string' && Object.prototype.hasOwnProperty.call(SKINS, name) ? SKINS[name] : SKINS.fair);

const HAIRS: Record<string, string> = {
  black: '#241c1a', brown: '#5a3a22', auburn: '#8a3a1a', red: '#b8502a', blond: '#d8b060', grey: '#9a9a98',
  white: '#e8e6e0', neon_cyan: '#3fe0ff', neon_magenta: '#ff3fb0',
};
export const hairOf = (name: unknown): string =>
  (typeof name === 'string' && Object.prototype.hasOwnProperty.call(HAIRS, name) ? HAIRS[name] : HAIRS.brown);

function channels(hex: string): number[] {
  return [1, 3, 5].map((index) => parseInt(hex.slice(index, index + 2), 16));
}

/** `a` moved toward `b` by `t` (0 to 1). */
export function mix(a: string, b: string, t: number): string {
  const to = channels(b);
  return `#${channels(a).map((value, index) => Math.round(value + (to[index] - value) * t).toString(16).padStart(2, '0')).join('')}`;
}
export const lighter = (hex: string, t = 0.45) => mix(hex, '#ffffff', t);
export const darker = (hex: string, t = 0.45) => mix(hex, '#000000', t);

/** A seeded stream of numbers in [0, 1): the same text gives the same stream on every draw. */
export function seeded(text: string): () => number {
  let state = 0;
  for (let index = 0; index < text.length; index += 1) state = (Math.imul(state, 31) + text.charCodeAt(index)) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

/** A string kept only when it is one of `options`. */
export function oneOf<T extends string>(value: unknown, options: readonly T[], fallback: T): T {
  return typeof value === 'string' && (options as readonly string[]).includes(value) ? (value as T) : fallback;
}
