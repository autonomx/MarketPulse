import { memo, useId, type CSSProperties } from 'react';
import type { RpgMapDefinition } from './api/rpgMapClient';
import { isDrawnAtNight, MapNightLights } from './mapArt/MapArtLayer';
import { FALLING_INK, GROUND_WASH, LIGHT_WASH, VISIBILITY_WASH, WEATHER_WASH } from './mapArt/skyPalette';
import './RpgMapEnvironment.css';

/** What falls or blows, and how it is drawn: marks in a square repeated over the map, which moves down it or across. */
const FALLING: Record<string, 'rain' | 'snow' | 'wind'> = {
  blizzard: 'snow', dust: 'wind', rain: 'rain', rainy: 'rain', snow: 'snow', snowy: 'snow', storm: 'rain', wind: 'wind',
};

/**
 * The hour and the weather over a drawn map (docs/rpg/design/maps.md, "Night and weather"): the snow on the ground, the
 * sky's grey, the dark with the windows lit in it, and what falls. Under a roof none of it shows, and a city drawn at
 * night already is not darkened again. It is what the campaign says of its sky, never a look of its own.
 */
export const RpgMapEnvironmentLayer = memo(function RpgMapEnvironmentLayer({ definition, environment }: {
  definition: RpgMapDefinition;
  environment: Record<string, string>;
}) {
  const said = (key: string) => environment[key]?.toLowerCase() ?? '';
  const [light, weather, visibility, ground] = [said('light'), said('weather'), said('visibility'), said('ground')];
  const heavy = said('strength') === 'heavy' || weather === 'storm' || weather === 'blizzard';
  if (said('shelter') === 'inside' || !(light || weather || visibility || ground)) return null;
  const { height, width, x, y } = definition.bounds;
  const area = { height, width, x, y };
  const dark = isDrawnAtNight(definition) ? '' : light;
  const wash = (name: string, { fill, opacity }: { fill?: string; opacity?: number } = {}) => (
    fill ? <rect data-map-wash={name} fill={fill} fillOpacity={opacity} {...area} /> : null);
  const falling = FALLING[weather];
  return (
    <g aria-hidden="true" className="rpg-map-environment" data-map-environment-light={light || undefined}
      data-map-environment-weather={weather || undefined} data-map-layer="environment">
      {wash('ground', GROUND_WASH[ground])}
      {wash('weather', WEATHER_WASH[weather])}
      {wash('light', LIGHT_WASH[dark])}
      {dark === 'night' || dark === 'dusk' ? <MapNightLights definition={definition} /> : null}
      {wash('visibility', VISIBILITY_WASH[visibility])}
      {falling ? <Falling area={area} heavy={heavy} kind={falling} /> : null}
    </g>
  );
});

function Falling({ area, heavy, kind }: { area: { height: number; width: number; x: number; y: number }; heavy: boolean; kind: 'rain' | 'snow' | 'wind' }) {
  const id = useId();
  // One square of the pattern: the same on the screen whatever the map measures.
  const tile = Math.max(area.width, area.height) / (heavy ? 9 : 6);
  const unit = tile / 100;
  const seconds = heavy ? 3 : kind === 'wind' ? 5 : 6;  // to cross one square
  return (
    <>
      <defs>
        <clipPath id={`${id}-map`}><rect {...area} /></clipPath>
        <pattern height={tile} id={`${id}-marks`} patternUnits="userSpaceOnUse" width={tile} x={area.x} y={area.y}>
          <g data-map-falling={kind} {...FALLING_INK[kind]} transform={`scale(${unit})`}>{MARKS[kind]}</g>
        </pattern>
      </defs>
      <g clipPath={`url(#${id}-map)`}>
        <rect className={`rpg-map-falling rpg-map-falling-${kind === 'wind' ? 'across' : 'down'}`}
          data-map-falling-heavy={heavy || undefined} fill={`url(#${id}-marks)`} height={area.height + tile}
          style={{ '--rpg-map-falling-tile': `${tile}px`, '--rpg-map-falling-time': `${seconds}s` } as CSSProperties}
          width={area.width + tile} x={area.x - tile} y={area.y - tile} />
      </g>
    </>
  );
}

/** Each in a square of 100 by 100, whole within it so its edges meet. */
const MARKS = {
  rain: <path d="M14 8l-4 13M42 30l-4 13M71 5l-4 13M88 47l-4 13M22 62l-4 13M56 74l-4 13M80 82l-4 13" />,
  snow: (
    <>
      <circle cx="12" cy="14" r="1.6" /><circle cx="44" cy="32" r="1.2" /><circle cx="76" cy="12" r="1.8" />
      <circle cx="90" cy="54" r="1.3" /><circle cx="26" cy="66" r="1.9" /><circle cx="58" cy="82" r="1.4" /><circle cx="64" cy="54" r="1" />
    </>
  ),
  wind: <path d="M8 18q12 -5 24 0t24 0M50 52q10 -4 20 0t22 0M12 80q9 -4 18 0t18 0" />,
};
