/**
 * The hour's light. Every piece is drawn once, in its colours by night; `litBy` turns those colours into another
 * hour's. Lamps and lit windows aren't recoloured: they are on or off.
 */
export interface SceneLight {
  /** The sky from its top to the horizon, and the ground's haze. */
  sky: readonly [string, string, string, string, string];
  /** Below 1 lifts the dark colours, as daylight does. */
  gamma: number;
  tint: readonly [number, number, number];
  saturation: number;
  /** 0 to 1: how strongly lamps, windows and doors shine. */
  lamps: number;
  /** The disc in the sky, and where it stands (0 the horizon, 1 the top). */
  disc: { colour: string; glow: string; size: number; height: number; isMoon: boolean };
  stars: number;
  /** A cloud from its lit edge to its deepest shade. */
  clouds: readonly [string, string, string, string];
}

const NIGHT: SceneLight = {
  sky: ['#0a1848', '#1c3a82', '#3f69b4', '#86a6dc', '#2a3866'], gamma: 1, tint: [1, 1, 1], saturation: 1, lamps: 1, stars: 90,
  clouds: ['#a9c4f6', '#6585cb', '#34509a', '#1d3068'],
  disc: { colour: '#f0f5ff', glow: '#9dbcf5', size: 66, height: .86, isMoon: true },
};

const LIGHTS: Record<string, SceneLight> = {
  night: NIGHT,
  dawn: {
    sky: ['#3c5590', '#8c8fb8', '#e7ab9c', '#ffd9a4', '#a98f96'], gamma: .7, tint: [1.1, .95, .94], saturation: 1.04, lamps: .5, stars: 8,
    clouds: ['#fff0dc', '#f4c0ae', '#b48fa6', '#75719a'],
    disc: { colour: '#fff0c8', glow: '#ffc27c', size: 46, height: .4, isMoon: false },
  },
  day: {
    sky: ['#2f74c4', '#64a2dd', '#a6cdec', '#dcebf2', '#9fb0b0'], gamma: .56, tint: [1.02, 1, .92], saturation: 1.22, lamps: 0, stars: 0,
    clouds: ['#ffffff', '#eef4f8', '#c3d3e0', '#93abc2'],
    disc: { colour: '#fffdf0', glow: '#fff4cc', size: 44, height: .92, isMoon: false },
  },
  dusk: {
    sky: ['#2a2a62', '#6d4a86', '#d3706c', '#ffb469', '#6a4a60'], gamma: .8, tint: [1.16, .92, .9], saturation: 1.06, lamps: .85, stars: 20,
    clouds: ['#ffd3a0', '#ea8c78', '#94587e', '#4b3868'],
    disc: { colour: '#ffe2a0', glow: '#ff9a50', size: 52, height: .36, isMoon: false },
  },
  // A place without an hour: a room, a cellar, a cave. Lamps are all there is.
  lamplight: { ...NIGHT, gamma: .92, tint: [1.08, .98, .86], saturation: 1.02, lamps: 1 },
};

/** How much of the sky is cloud; from .9 the sun and the moon are behind it. */
const CLOUDS: Record<string, number> = {
  clear: .2, windy: .4, none: .35, partly_cloudy: .5, dust: .6, cloudy: .8, overcast: 1, rain: .9, storm: 1, snow: .95, blizzard: 1, fog: 1,
};

export function cloudOf(sky: string): number {
  return CLOUDS[sky] ?? CLOUDS.none;
}

/** The hour's light under that sky: cloud takes the colour out of it and dims a day. */
export function lightOf(word: string, sky = 'none'): SceneLight {
  const light = LIGHTS[word] ?? NIGHT;
  const cover = light.lamps === 1 ? 0 : Math.max(0, cloudOf(sky) - .5) * 2;
  if (!cover) return light;
  const grey = sky === 'dust' ? '#c2965e' : word === 'day' ? '#8f9ca8' : '#6d6c80';
  const dull = <Colours extends readonly string[]>(colours: Colours) => colours.map((colour) => mix(colour, grey, cover * .6)) as unknown as Colours;
  return {
    ...light,
    sky: dull(light.sky),
    clouds: dull(light.clouds),
    gamma: light.gamma + cover * .12,
    saturation: light.saturation - cover * .22,
    lamps: Math.max(light.lamps, cover > .7 ? .4 : 0),
  };
}

/** The one colour of a small lit window or lamp; unlit, it is dark glass. */
export const LAMP = '#ffd27a';
const DARK_GLASS = '#33415c';

export function rgbOf(colour: string): [number, number, number] {
  return [1, 3, 5].map((at) => parseInt(colour.slice(at, at + 2), 16)) as [number, number, number];
}

export function hexOf(channels: readonly number[]): string {
  return `#${channels.map((value) => Math.max(0, Math.min(255, Math.round(value))).toString(16).padStart(2, '0')).join('')}`;
}

export function mix(from: string, to: string, share: number): string {
  const end = rgbOf(to);
  return hexOf(rgbOf(from).map((value, index) => value + (end[index] - value) * share));
}

/** A colour that is already this hour's, written so that `litBy` leaves it as it is. */
export function asIs(colour: string): string {
  return `rgb(${rgbOf(colour).join(',')})`;
}

/** The light as a function from a colour by night to the same thing's colour now. */
export function litBy(light: SceneLight): (colour: string) => string {
  const known = new Map<string, string>([[LAMP, light.lamps > .3 ? LAMP : DARK_GLASS]]);
  return (colour) => {
    let lit = known.get(colour);
    if (lit === undefined) {
      const lifted = rgbOf(colour).map((value, index) => 255 * (value / 255) ** light.gamma * light.tint[index]);
      const grey = lifted[0] * .3 + lifted[1] * .59 + lifted[2] * .11;
      lit = hexOf(lifted.map((value) => grey + (value - grey) * light.saturation));
      known.set(colour, lit);
    }
    return lit;
  };
}
