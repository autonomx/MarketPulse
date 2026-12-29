/**
 * Painted maps over the drawn ones (docs/rpg/design/maps.md, "Painted maps"; Q-300 to Q-303). In a painted world the
 * World Forge may have painted two kinds of picture for the maps, and the drawing uses each one ready:
 *
 * - a **surface** per kind of ground (`surface:{style}:{name}`): the drawing fills that ground with it, tiled
 *   mirror-wise so its seams meet themselves, under the drawing's own edges, shading and light;
 * - a **backdrop** per world and region map (`backdrop:{map_id}:{terrain_key}`): the whole land painted from the drawn
 *   map, laid under the roads, places and names. It is fitted to the terrain it was painted from, so a map whose
 *   terrain changed since finds none and is drawn.
 *
 * Without a painted world, or before a picture is ready, every map is drawn as before.
 */

import { useId, useMemo, type ReactNode } from 'react';
import { pictureUrl, usePictures } from '../figures/pictures';

export type PaintStyle = 'cyber' | 'village';
export type PaintLevel = 'interior' | 'settlement' | 'terrain';

/** The kinds of ground a map's drawing may fill with a painted surface, by where it is drawn (the engine's list:
 * `genesis/worlds/map_paint.py`, SURFACES). */
export const SURFACES = {
  sea: 'terrain',
  shore: 'terrain',
  grassland: 'terrain',
  desert: 'terrain',
  forest: 'terrain',
  hills: 'terrain',
  mountain: 'terrain',
  tundra: 'terrain',
  townland: 'terrain',
  volcanic: 'terrain',
  swamp: 'terrain',
  lake: 'terrain',
  ground: 'settlement',
  plaza: 'settlement',
  flagstones: 'interior',
  planks: 'interior',
  grass: 'interior',
  carpet: 'interior',
  polished: 'interior',
  stone: 'interior',
  yard: 'interior',
  wall: 'interior',
  outside: 'interior',
} as const satisfies Record<string, PaintLevel>;

export type SurfaceName = keyof typeof SURFACES;

/** A world or region map's land by its terrain codes: the surface each is painted with. */
export const TERRAIN_SURFACES: Readonly<Record<string, SurfaceName>> = {
  d: 'desert', f: 'forest', h: 'hills', m: 'mountain', t: 'tundra', u: 'townland', v: 'volcanic', w: 'swamp',
};

/** A room's floors by their codes: the surface each is painted with. */
export const FLOOR_SURFACES: Readonly<Record<string, SurfaceName>> = {
  ',': 'flagstones', '.': 'planks', g: 'grass', k: 'carpet', n: 'polished', r: 'stone', y: 'yard',
};

/** The fingerprint a backdrop is fitted to: FNV-1a (32 bits) over the terrain rows joined by newlines, as the
 * engine computes it (`map_paint.terrain_key`). */
export function terrainKey(rows: readonly string[]): string {
  let value = 0x811c9dc5;
  for (const byte of new TextEncoder().encode(rows.join('\n'))) {
    value = Math.imul(value ^ byte, 0x01000193) >>> 0;
  }
  return value.toString(16).padStart(8, '0');
}

/** How much of a painted surface covers the drawn tone under it: the pack's colours still show a little through,
 * so a map holds together while only some of its surfaces are painted. */
export const PAINT_OPACITY = 0.85;
/** A surface's width on a town's map, in its units (a building is a few hundred). */
export const SETTLEMENT_TILE = 480;

export interface MapPaint {
  /** The pattern definitions for the surfaces ready, to put in the drawing's `<defs>`. */
  defs: ReactNode;
  /** The fill of a painted surface (`url(#…)`), or undefined while it is drawn. */
  fill: (name: SurfaceName | undefined) => string | undefined;
}

/**
 * The painted surfaces ready for a level of map in a style. `tile` is a texture's width in the drawing's units:
 * a pattern repeats it four times, mirrored, so its edges always meet their own reflection.
 */
export function useMapPaint(style: PaintStyle, level: PaintLevel, tile: number): MapPaint {
  const pictures = usePictures();
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  return useMemo(() => {
    const ready = new Map<SurfaceName, string>();
    for (const [name, where] of Object.entries(SURFACES) as [SurfaceName, PaintLevel][]) {
      const asset = where === level ? pictures[`surface:${style}:${name}`] : undefined;
      if (asset) ready.set(name, asset);
    }
    const patternId = (name: SurfaceName) => `rpg-paint-${uid}-${name}`;
    return {
      defs: ready.size ? (
        [...ready].map(([name, asset]) => <MirroredTile href={pictureUrl(asset)} id={patternId(name)} key={name} tile={tile} />)
      ) : null,
      fill: (name) => (name && ready.has(name) ? `url(#${patternId(name)})` : undefined),
    };
  }, [level, pictures, style, tile, uid]);
}

/** A world or region map's painted backdrop, when one is ready for the terrain it draws. */
export function useBackdrop(mapId: string, rows: readonly string[] | undefined): string | undefined {
  const pictures = usePictures();
  const key = useMemo(() => (rows?.length ? `backdrop:${mapId}:${terrainKey(rows)}` : ''), [mapId, rows]);
  const asset = key ? pictures[key] : undefined;
  return asset ? pictureUrl(asset) : undefined;
}

function MirroredTile({ href, id, tile }: { href: string; id: string; tile: number }) {
  const t = tile;
  const flips: readonly (readonly [number, number])[] = [[1, 1], [-1, 1], [1, -1], [-1, -1]];
  return (
    <pattern data-map-paint="surface" height={2 * t} id={id} patternUnits="userSpaceOnUse" width={2 * t}>
      {flips.map(([sx, sy]) => (
        <image
          height={t}
          href={href}
          key={`${sx}${sy}`}
          preserveAspectRatio="none"
          transform={`translate(${sx < 0 ? 2 * t : 0} ${sy < 0 ? 2 * t : 0}) scale(${sx} ${sy})`}
          width={t}
        />
      ))}
    </pattern>
  );
}
