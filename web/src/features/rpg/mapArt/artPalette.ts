/**
 * The drawn maps' own colours beyond each pack's settlement palette (villageStyle.ts, cyberStyle.ts): the colours of
 * a picture, fixed like an image's pixels, not the interface's theme colours.
 */

export const VILLAGE_LAND = {
  desert: '#ead398',
  forest: '#6aae4c',
  hills: '#9cc865',
  inland: '#8fca5c',
  mountain: '#bdb6a6',
  sand: '#eedcaa',
  sea: '#4d9ad2',
  shadow: 'rgba(30, 50, 20, 0.22)',
  shallows: '#8fcdf0',
  vignette: '#1d3a52',
  snow: '#ffffff',
  snowLine: '#b8c8d0',
  swamp: '#79a066',
  swampEdge: '#4f7a46',
  tundra: '#eef3f1',
  tundraEdge: '#c5d2d4',
  volcanic: '#7a6355',
} as const;

export const CYBER_LAND = {
  desert: { edge: '#4a3a22', fill: '#2c2720' },
  forest: { edge: '#1f5a3c', fill: '#13301f' },
  hills: { edge: '#25443a', fill: '#1b2b29' },
  inland: '#1d2133',
  mountain: { edge: '#3e4359', fill: '#262a3a' },
  sand: '#262b40',
  sea: '#07121d',
  shadow: 'rgba(0, 0, 0, 0.45)',
  shallows: '#0c2a3a',
  vignette: '#05060c',
  snow: '#cfe8ff',
  swamp: { edge: '#1d4a3c', fill: '#15302a' },
  tundra: { edge: '#4b5a78', fill: '#2a3346' },
  urban: { edge: '#3a3f58', fill: '#24283c' },
  volcanic: { edge: '#6a1f26', fill: '#351518' },
} as const;

export const INTERIOR_EXTRAS = {
  cream: '#fff6e0',
  /** A healer's cabinet's mark. */
  cross: '#d8423a',
  /** The foam and glint on a site's water (Q-67). */
  foam: '#ebf5fa',
  /** The dark of a drop (a chasm, open air) on a site's ground. */
  drop: '#0c0f16',
  linen: '#f4f0e6',
  paper: '#f6f1e2',
  straw: { base: '#b8972f', dark: '#8a7020', light: '#e2c34d', line: '#4a3a0d' },
} as const;

/** A village building's inside: its wares, bottles, ale and firelight. */
export const VILLAGE_INTERIOR_EXTRAS = {
  /** The dark of an unlit room: warm, as a fire-lit house's is. */
  dark: '#1c0f06',
  drink: '#9a5a22',
  /** Scuffs and the lighter, worn patches of a floor. */
  dust: '#f3e2bf',
  ember: '#ffb347',
  flame: '#ff8a2a',
  /** The darker patches a floor and walls gather, and a hearth's soot. */
  grime: '#3b2614',
  glass: ['#5d9a5a', '#7a4a2a', '#4f7fb0', '#b0603a'] as const,
  goods: ['#d9483b', '#f0a030', '#86c23f', '#f2d04a', '#7d4fa0', '#c98b4a'] as const,
  shadow: 'rgba(40, 24, 10, 0.5)',
  stain: '#4a3018',
} as const;

/** A city building's inside: synthetic wares, lit bottles, puddles and a hot stove. */
export const CYBER_INTERIOR_EXTRAS = {
  awning: '#2c3050',
  dark: '#020309',
  dust: '#8a93b8',
  ember: '#ff9a4a',
  flame: '#ff5a2f',
  grime: '#02040a',
  goods: ['#ff2bd6', '#22e6ff', '#ffe14d', '#7dff6a', '#ff7a2f', '#f4f0e6'] as const,
  puddle: '#0b1a2a',
  puddleSheen: '#7ef5ff',
  shadow: 'rgba(0, 0, 0, 0.6)',
} as const;
