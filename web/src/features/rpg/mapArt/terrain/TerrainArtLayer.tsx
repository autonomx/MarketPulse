/** A drawn world or region map: the land from its terrain, in an art pack's look, under the map's interactive layers. */

import { Fragment, useId, type ReactNode } from 'react';
import { PAINT_OPACITY, TERRAIN_SURFACES, useMapPaint } from '../mapPaint';
import type { TerrainGlyph, TerrainLine, TerrainPlace, TerrainScene } from '../terrainScene';

export interface TerrainLook {
  areas: Record<string, { edge: string; fill: string }>;
  coast: string;
  /** Glyph symbols (`<g id="{prefix}-{kind}-{variant}">`), base point at the origin, sized for a 250-unit cell. */
  defs: ReactNode;
  id: 'cyber' | 'village';
  inland: string;
  /** Drawn over the land (a texture), or null. */
  landOverlay: string | null;
  lake: string;
  /** How a known place is marked. */
  place: (place: TerrainPlace, cell: number) => ReactNode;
  prefix: string;
  regionName: (place: TerrainPlace, cell: number) => ReactNode;
  river: { edge: string; fill: string };
  road: (road: TerrainLine, cell: number) => ReactNode;
  sand: string;
  sea: string;
  /** Drawn over the sea (a texture), or null. */
  seaOverlay: string | null;
  /** Under raised land (forest, hills, mountains): its shadow, cast down and to the right. */
  shadow: string;
  shallows: string;
  /** The map's edges darken toward this colour, so the eye rests on the middle. */
  vignette: string;
}

export function TerrainArtLayer({ backdrop, guide = false, knownRouteIds, look, scene, visibleObjectIds }: {
  /** The map's painted backdrop (maps.md, "Painted maps"), drawn in place of the land under the roads and places. */
  backdrop?: string;
  /** The land alone, as the painter's guide: no roads, places, names or vignette. */
  guide?: boolean;
  /** The routes the hero knows; null draws them all. */
  knownRouteIds: ReadonlySet<string> | null;
  look: TerrainLook;
  scene: TerrainScene;
  /** The places the hero knows; null draws them all. */
  visibleObjectIds: ReadonlySet<string> | null;
}) {
  const { bounds, cell } = scene;
  // The clip is this map's own size: unique per drawing, so another map on the page never clips this one.
  const clipId = `${look.prefix}-clip-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const paint = useMapPaint(look.id, 'terrain', cell * 2);
  const places = guide ? [] : scene.places.filter((place) => !visibleObjectIds || visibleObjectIds.has(place.id));
  const roads = guide ? [] : scene.roads.filter((road) => !knownRouteIds || knownRouteIds.has(road.id));
  return (
    <g aria-hidden="true" className={`rpg-terrain-art rpg-terrain-art-${look.id}`} data-map-art-pack={look.id} data-map-layer="map-art" pointerEvents="none">
      <defs>
        <clipPath id={clipId}>
          <rect height={bounds.height} width={bounds.width} x={bounds.x} y={bounds.y} />
        </clipPath>
        {look.defs}
        {paint.defs}
        <radialGradient id={`${clipId}-vignette`} r="0.75">
          <stop offset="0.55" stopColor={look.vignette} stopOpacity="0" />
          <stop offset="1" stopColor={look.vignette} stopOpacity="0.55" />
        </radialGradient>
      </defs>
      <g clipPath={`url(#${clipId})`}>
        {backdrop ? (
          <image data-map-paint="backdrop" height={bounds.height} href={backdrop} preserveAspectRatio="none" width={bounds.width} x={bounds.x} y={bounds.y} />
        ) : (
          <>
            <rect fill={look.sea} height={bounds.height} width={bounds.width} x={bounds.x} y={bounds.y} />
            <Painted d={null} fill={paint.fill('sea')} rect={bounds} />
            {look.seaOverlay ? <rect fill={look.seaOverlay} height={bounds.height} width={bounds.width} x={bounds.x} y={bounds.y} /> : null}
            {scene.sea ? <path d={scene.land} fill="none" stroke={look.shallows} strokeLinejoin="round" strokeWidth={cell * 0.9} /> : null}
            <path d={scene.land} data-terrain="land" fill={look.sand} stroke={look.coast} strokeLinejoin="round" strokeWidth={cell * 0.06} />
            <Painted d={scene.land} fill={paint.fill('shore')} />
            <path d={scene.inland} fill={look.inland} />
            <Painted d={scene.inland} fill={paint.fill('grassland')} />
            <g data-terrain="relief" transform={`translate(${cell * 0.08} ${cell * 0.14})`}>
              {scene.areas.filter((area) => RAISED.has(area.code) && look.areas[area.code]).map((area) => <path d={area.d} fill={look.shadow} key={area.code} />)}
            </g>
            {scene.areas.map((area) => {
              const tone = look.areas[area.code];
              const painted = paint.fill(TERRAIN_SURFACES[area.code]);
              return tone ? (
                <Fragment key={area.code}>
                  <path d={area.d} data-terrain={area.code} fill={tone.fill} stroke={tone.edge} strokeLinejoin="round" strokeWidth={cell * 0.05} />
                  <Painted d={area.d} fill={painted} />
                </Fragment>
              ) : null;
            })}
            {look.landOverlay ? <path d={scene.land} fill={look.landOverlay} /> : null}
            {scene.lakes ? <path d={scene.lakes} fill={look.lake} stroke={look.coast} strokeWidth={cell * 0.05} /> : null}
            {scene.lakes ? <Painted d={scene.lakes} fill={paint.fill('lake')} /> : null}
            {scene.rivers.map((river) => <path d={river.d} data-terrain="river" fill={look.river.fill} key={river.id} stroke={look.river.edge} strokeLinejoin="round" strokeWidth={cell * 0.035} />)}
          </>
        )}
        <g data-terrain="roads">{roads.map((road) => <g key={road.id}>{look.road(road, cell)}</g>)}</g>
        {backdrop ? null : <g data-terrain="glyphs">{scene.glyphs.map((glyph, index) => <Glyph glyph={glyph} key={index} prefix={look.prefix} />)}</g>}
        <g data-terrain="places">{places.map((place) => (
          <g data-terrain-place={place.kind} data-terrain-place-sort={place.sort} key={place.id}>
            {place.kind === 'region' ? look.regionName(place, cell) : look.place(place, cell)}
          </g>
        ))}</g>
        {guide ? null : <rect fill={`url(#${clipId}-vignette)`} height={bounds.height} width={bounds.width} x={bounds.x} y={bounds.y} />}
      </g>
    </g>
  );
}

/** A painted surface over a drawn shape: mostly the painting, a little of the drawn tone through it, so the pack's
 * colours still hold the map together. Nothing while the surface is drawn. */
function Painted({ d, fill, rect }: { d: string | null; fill: string | undefined; rect?: { height: number; width: number; x: number; y: number } }) {
  if (!fill) return null;
  return rect
    ? <rect data-map-paint="surface" fill={fill} height={rect.height} opacity={PAINT_OPACITY} width={rect.width} x={rect.x} y={rect.y} />
    : <path d={d ?? ''} data-map-paint="surface" fill={fill} opacity={PAINT_OPACITY} />;
}

/** The kinds of land that stand above their surroundings and cast a shadow. */
const RAISED = new Set(['f', 'h', 'm', 'u', 'v']);

function Glyph({ glyph, prefix }: { glyph: TerrainGlyph; prefix: string }) {
  const sx = glyph.flip ? -glyph.scale : glyph.scale;
  return <use href={`#${prefix}-${glyph.kind}-${glyph.variant}`} transform={`translate(${glyph.x} ${glyph.y}) scale(${round(sx)} ${round(glyph.scale)})`} />;
}

const round = (value: number) => Math.round(value * 1000) / 1000;

/** Positions for a town's buildings around its centre, nearest first (a 250-unit cell). */
export const TOWN_SPOTS: readonly (readonly [number, number])[] = [
  [0, -10], [-80, -40], [78, -36], [-40, 30], [46, 34], [-118, 10], [120, 14], [6, -72], [-8, 62],
];

export const TOWN_BUILDINGS: Record<string, number> = { city: 9, hamlet: 2, town: 6, village: 4 };

/** A town's drawn size; the same on every map level, so the world map's towns stand out against its land. */
export function townScale(size: string): number {
  return 1.7 * ({ city: 1.45, hamlet: 0.8, town: 1.2, village: 1 }[size] ?? 1);
}

/** A site's drawn size. */
export const SITE_SCALE = 1.9;
