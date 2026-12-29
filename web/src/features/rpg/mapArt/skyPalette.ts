/**
 * The colours of the hour and the weather over a drawn map: the map's own, as its art's are, so a table theme that
 * gives the app's colours new meanings never tints the night with its accent.
 */
export interface SkyWash { fill: string; opacity: number }

const NIGHT = '#1d2041';
const LOW_SUN = '#78350f';
const RAIN_GREY = '#40556b';
const HAZE = '#cbd5e1';
const WHITE = '#d7e2ec';

export const LIGHT_WASH: Readonly<Record<string, SkyWash>> = {
  dark: { fill: NIGHT, opacity: 0.56 }, moonlight: { fill: NIGHT, opacity: 0.56 }, night: { fill: NIGHT, opacity: 0.56 },
  dawn: { fill: LOW_SUN, opacity: 0.24 }, dusk: { fill: LOW_SUN, opacity: 0.24 },
};

export const WEATHER_WASH: Readonly<Record<string, SkyWash>> = {
  blizzard: { fill: WHITE, opacity: 0.11 }, snow: { fill: WHITE, opacity: 0.11 }, snowy: { fill: WHITE, opacity: 0.11 },
  cloud: { fill: RAIN_GREY, opacity: 0.09 }, rain: { fill: RAIN_GREY, opacity: 0.2 }, rainy: { fill: RAIN_GREY, opacity: 0.2 },
  storm: { fill: RAIN_GREY, opacity: 0.34 },
  dust: { fill: LOW_SUN, opacity: 0.26 }, fog: { fill: HAZE, opacity: 0.3 }, foggy: { fill: HAZE, opacity: 0.3 },
};

export const GROUND_WASH: Readonly<Record<string, SkyWash>> = {
  deep_snow: { fill: WHITE, opacity: 0.56 }, snow: { fill: WHITE, opacity: 0.34 },
};

export const VISIBILITY_WASH: Readonly<Record<string, SkyWash>> = {
  foggy: { fill: HAZE, opacity: 0.16 }, low: { fill: HAZE, opacity: 0.16 }, poor: { fill: HAZE, opacity: 0.16 },
  reduced: { fill: HAZE, opacity: 0.07 },
};

/** What falls or blows: drops and gusts are strokes, flakes are filled. */
export const FALLING_INK = {
  rain: { fill: 'none', stroke: WHITE, strokeLinecap: 'round', strokeOpacity: 0.62, strokeWidth: 0.8 },
  snow: { fill: WHITE, fillOpacity: 0.9 },
  wind: { fill: 'none', stroke: WHITE, strokeLinecap: 'round', strokeOpacity: 0.4, strokeWidth: 0.7 },
} as const;
