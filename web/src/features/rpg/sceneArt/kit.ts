import { LAMP, litBy, mix, rgbOf, type SceneLight } from './light';

/**
 * The drawing kit: seeded chance, a small camera and the few SVG shapes the pieces are made of. A drawing is markup
 * that stands by itself (no outside picture or style sheet), so it can be shown as an image and handed to a painter.
 */
export type Point = readonly [number, number];
export type Stop = readonly [offset: number, colour: string, opacity?: number];

export const WIDTH = 1920;
export const HEIGHT = 1080;
/** The camera: the horizon's line, the middle, the focal length and the eye's height in metres. */
const HORIZON = 675;
const FOCAL = 1500;
export const EYE = .7;

/** A number as the markup writes it. */
export const num = (value: number): string => String(Math.round(value * 10) / 10);

/** A point in metres (right, up, away) on the picture. */
export const project = (x: number, y: number, z: number): Point => [WIDTH / 2 + (FOCAL * x) / z, HORIZON - (FOCAL * (y - EYE)) / z];
/** Pixels in a metre at that distance. */
export const scaleAt = (z: number): number => FOCAL / z;

const stopsOf = (stops: readonly Stop[]) =>
  stops.map(([offset, colour, opacity = 1]) => `<stop offset="${offset}" stop-color="${colour}" stop-opacity="${opacity}"/>`).join('');

export const downward = (id: string, ...stops: Stop[]) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${stopsOf(stops)}</linearGradient>`;
export const across = (id: string, ...stops: Stop[]) => `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="0">${stopsOf(stops)}</linearGradient>`;
export const slanted = (id: string, from: Point, to: Point, ...stops: Stop[]) =>
  `<linearGradient id="${id}" x1="${from[0]}" y1="${from[1]}" x2="${to[0]}" y2="${to[1]}">${stopsOf(stops)}</linearGradient>`;
export const outward = (id: string, ...stops: Stop[]) => `<radialGradient id="${id}">${stopsOf(stops)}</radialGradient>`;

const lineOf = (points: readonly Point[]) => `M${points.map(([x, y]) => `${num(x)} ${num(y)}`).join('L')}`;
export const shape = (points: readonly Point[], fill: string, more = '') => `<path d="${lineOf(points)}Z" fill="${fill}" ${more}/>`;
export const line = (points: readonly Point[], stroke: string, width: number, more = '') =>
  `<path d="${lineOf(points)}" fill="none" stroke="${stroke}" stroke-width="${num(width)}" ${more}/>`;
export const oval = (x: number, y: number, rx: number, ry: number, fill: string, more = '') =>
  `<ellipse cx="${num(x)}" cy="${num(y)}" rx="${num(rx)}" ry="${num(ry)}" fill="${fill}" ${more}/>`;
/** Light falling around a point: `glow` is wide and warm, `hot` its middle. */
export const glow = (x: number, y: number, rx: number, ry: number, id: 'glow' | 'hot' = 'glow', opacity = 1) =>
  oval(x, y, rx, ry, `url(#${id})`, `opacity="${opacity}"`);

const blur = (id: string, by: number) =>
  `<filter id="${id}" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="${by}"/></filter>`;
const uneven = (id: string, frequency: number, by: number) =>
  `<filter id="${id}" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency="${frequency}" numOctaves="2" seed="4"/><feDisplacementMap in="SourceGraphic" scale="${by}" xChannelSelector="R" yChannelSelector="G"/></filter>`;

export interface NoisePlan {
  colour: string;
  across: number;
  down: number;
  octaves: number;
  /** Alpha is `gain` times the noise plus `bias`: how much of it shows, in patches. */
  gain: number;
  bias: number;
  seed?: number;
}

export type Kit = ReturnType<typeof createKit>;

export function createKit(seed: number, light: SceneLight) {
  const lit = litBy(light);
  let state = (Math.abs(Math.trunc(seed)) % 2147483646) + 1;
  let ids = 0;
  const chance = () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
  const between = (low: number, high: number) => low + (high - low) * chance();

  /** Patches of one colour, from noise, over whatever shape wears the filter. */
  const noise = (id: string, plan: NoisePlan) => {
    const [red, green, blue] = rgbOf(lit(plan.colour)).map((value) => (value / 255).toFixed(3));
    return `<filter id="${id}" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency="${plan.across} ${plan.down}" numOctaves="${plan.octaves}" seed="${plan.seed ?? 3}"/><feColorMatrix values="0 0 0 0 ${red} 0 0 0 0 ${green} 0 0 0 0 ${blue} ${plan.gain} 0 0 0 ${plan.bias}"/><feComposite in2="SourceGraphic" operator="in"/></filter>`;
  };

  /** What every drawing may use by name. The lamps' own gradients aren't recoloured; by day they are out. */
  const shared = () => {
    const shine = light.lamps;
    const panes = shine > .3
      ? outward('window', [0, '#fff3b0'], [.45, '#ffd65c'], [.8, '#fda92e'], [1, '#e8801c']) + outward('window-dim', [0, '#ffd98a'], [.6, '#f0a84a'], [1, '#a8622a'])
        + downward('doorway', [0, '#ffd873'], [.4, '#ffc145'], [1, '#f09a2c'])
      : downward('window', [0, '#7f9ab4'], [.5, '#3e5068'], [1, '#2a3648']) + downward('window-dim', [0, '#6c859c'], [1, '#2a3648'])
        + downward('doorway', [0, '#4a3222'], [1, '#2c1c14']);
    return panes
      + outward('glow', [0, LAMP, .85 * shine], [.25, '#ffab44', .45 * shine], [.6, '#ff8a20', .14 * shine], [1, '#ff7a10', 0])
      + outward('hot', [0, '#fff6cf', shine], [.3, '#ffe08a', .8 * shine], [1, '#ffb040', 0])
      + blur('soft2', 2) + blur('soft4', 4) + blur('soft8', 7) + blur('soft16', 16) + blur('soft30', 30) + uneven('uneven', .05, 2.4);
  };

  return {
    light,
    chance,
    between,
    noise,
    pick: <Value,>(values: readonly Value[]): Value => values[Math.floor(chance() * values.length)],
    /** The same colour, a little lighter or darker. */
    vary: (colour: string, by = .12) => {
      const share = between(-by, by);
      return mix(colour, share < 0 ? '#000000' : '#ffffff', Math.abs(share));
    },
    nextId: (name: string) => `${name}${++ids}`,
    repeat: (count: number, draw: (index: number) => string) => Array.from({ length: Math.round(count) }, (_, index) => draw(index)).join(''),
    /** The finished picture: the pieces in this hour's colours. */
    finish: (body: string, defs = '') => {
      const recoloured = (markup: string) => markup.replace(/#[0-9a-f]{6}\b/g, lit);
      return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}"><defs>${shared()}${recoloured(defs)}</defs>${recoloured(body)}</svg>`;
    },
  };
}
