/**
 * A drawn room under its local grid (docs/rpg/design/maps.md, "One layout"): the grid of a place whose map is a
 * drawn interior is that drawing square for square, so the Local map shows the drawing with the grid laid over it.
 * A site's ground drawn from the world's own grid (Q-77) is that grid square for square too, and is drawn under it.
 */

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { getRpgMapChain, getRpgMapDefinition, getRpgMapOverlay, type RpgMapDefinition } from './api/rpgMapClient';
import { MapArtLayer, mapArtPackOf } from './mapArt/MapArtLayer';
import { buildInteriorScene, interiorViewBounds } from './mapArt/interiorScene';
import { RpgMapEnvironmentLayer } from './RpgMapEnvironment';
import { rpgMapDefinitionQueryKey } from './RpgMapHierarchyNav';
import { RpgMapLabelLayer } from './RpgMapOverlayLayers';

/**
 * The drawing to show under a grid: the drawn room it was made from (``drawnFrom``), else the site's ground drawn
 * from it, when the map chain says the hero's place is one (``drawn_from_grid`` is this grid's map); else ''. The
 * chain is asked again at each turn (``revision``): a "no" (the hero elsewhere, a grid the server could not read)
 * never outlives the turn it was given for.
 */
export function useGridArtSource(sessionId: string, gridMapId: string, drawnFrom: string, revision: number): string {
  const query = useQuery({
    queryKey: ['feature', 'rpg', 'map-chain', sessionId, 'grid', gridMapId, revision],
    queryFn: () => getRpgMapChain(sessionId),
    enabled: Boolean(sessionId && gridMapId && !drawnFrom),
    placeholderData: keepPreviousData,
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
  });
  if (drawnFrom) return drawnFrom;
  const chain = query.data;
  return chain && chain.drawn_from_grid && chain.drawn_from_grid === gridMapId ? chain.chain.at(-1) ?? '' : '';
}

/** The drawing a grid was made from, when the campaign's maps can draw it; null for any other grid. */
export function useDrawnRoom(sessionId: string, drawnFrom: string): RpgMapDefinition | null {
  const query = useQuery({
    queryKey: rpgMapDefinitionQueryKey(sessionId, drawnFrom),
    queryFn: () => getRpgMapDefinition(drawnFrom, undefined, sessionId),
    enabled: Boolean(sessionId && drawnFrom),
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
  });
  const definition = query.data?.definition ?? null;
  return definition && definition.level === 'interior' && definition.terrain?.cell && mapArtPackOf(definition)
    ? definition : null;
}

/** The part of the grid worth showing, in the board's units (``cell`` a square): the building and the door. */
export function drawnViewBox(definition: RpgMapDefinition, cell: number, width: number, height: number): string {
  const scale = cell / definition.terrain!.cell;
  const bounds = interiorViewBounds(definition);
  if (!bounds) return `0 0 ${width * cell} ${height * cell}`;
  return `${bounds.x * scale} ${bounds.y * scale} ${bounds.width * scale} ${bounds.height * scale}`;
}

/** The hour and the weather over a drawn ground in the open, as its own map has them at this turn; none in a building. */
function useSkyOver(sessionId: string, definition: RpgMapDefinition, revision: number): Record<string, string> | undefined {
  const inside = useMemo(() => Boolean(buildInteriorScene(definition).door), [definition]);
  const query = useQuery({
    queryKey: ['feature', 'rpg', 'map-overlay', sessionId, definition.map_id, 'sky', revision],
    queryFn: () => getRpgMapOverlay(sessionId, definition.map_id),
    enabled: Boolean(sessionId && !inside),
    placeholderData: keepPreviousData,
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
  });
  return query.data?.overlay?.environment;
}

/** The drawing, scaled so one of its cells is one square of the board, with its names (rooms, a site's areas). */
export function DrawnRoomArt({ cell, definition, revision, sessionId }: { cell: number; definition: RpgMapDefinition; revision: number; sessionId: string }) {
  const pack = mapArtPackOf(definition);
  const sky = useSkyOver(sessionId, definition, revision);
  if (!pack) return null;
  return (
    <g className="rpg-grid-drawn-art" transform={`scale(${cell / definition.terrain!.cell})`}>
      <MapArtLayer definition={definition} pack={pack} />
      {sky ? <RpgMapEnvironmentLayer definition={definition} environment={sky} /> : null}
      {definition.labels.length ? <RpgMapLabelLayer labels={definition.labels} terrain={definition.terrain} /> : null}
    </g>
  );
}

/** A thing drawn in a room, as a square of the grid under it names it: what it is, and what more is said of it. */
export interface DrawnThing { description: string; label: string }

/**
 * The drawn room's furnishings by the grid squares they stand on (``column,row``, as the grid keys its cells): each
 * piece covers the squares the engine gave it, so a square under a table is that table's.
 */
export function drawnThingsByCell(definition: RpgMapDefinition): Map<string, DrawnThing> {
  const scene = buildInteriorScene(definition);
  const objects = new Map(definition.objects.map((item) => [item.id, item]));
  const things = new Map<string, DrawnThing>();
  for (const piece of scene.pieces) {
    const item = objects.get(piece.id);
    const label = item?.label.trim() ?? '';
    if (!item || !label) continue;
    const description = item.description.trim() === label ? '' : item.description.trim();
    const left = Math.round(piece.x / scene.cell);
    const top = Math.round(piece.y / scene.cell);
    for (let column = left; column < left + Math.round(piece.width / scene.cell); column += 1) {
      for (let row = top; row < top + Math.round(piece.height / scene.cell); row += 1) {
        if (!things.has(`${column},${row}`)) things.set(`${column},${row}`, { description, label });
      }
    }
  }
  return things;
}
