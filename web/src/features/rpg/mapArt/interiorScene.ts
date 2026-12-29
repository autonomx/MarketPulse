/**
 * Lays out a drawn interior (docs/rpg/design/maps.md) from its definition: the engine's grid of outside, walls,
 * wooden floor and stone tile, its door and its furniture; a site's ground in the open, with its water and rock
 * (Q-67). Every piece is the engine's object, drawn in the cells the engine gave it; nothing here is invented.
 */

import type { RpgMapBounds, RpgMapDefinition, RpgMapObjectDefinition, RpgMapPieceDrawing } from '../api/rpgMapClient';
import { gridOutlines, straightened } from './gridOutline';
import { linePath, type ArtPoint } from './mapArtGeometry';

export interface InteriorPiece {
  /** A designed piece's own drawing (maps.md, Q-16); else the piece is drawn by its kind. */
  drawing?: RpgMapPieceDrawing;
  height: number;
  id: string;
  kind: string;
  width: number;
  x: number;
  y: number;
}

/** A spot on a room's floor against a wall (a cell's top-left corner), with the way into that wall. */
export interface WallSpot { dx: number; dy: number; x: number; y: number }

/**
 * One room of a walled building, found from the grid: the floor between its walls, its doorways counted to the
 * shallower room beside them. A site's open ground is a single room. Read by the picture only (how dark a room is);
 * the engine's own rooms are not sent.
 */
export interface InteriorRoom {
  /** The room's outline. */
  d: string;
  /** Doorways crossed from the room the way in opens into: 0 for that room. */
  depth: number;
  /** How many cells of floor it has. */
  floorCount: number;
  /** The kinds of furniture standing in it. */
  kinds: string[];
  /** Its floor's spots against a wall or rock, clear of furniture and away from doorways: where a lamp may hang. */
  wallSpots: WallSpot[];
}

export interface InteriorScene {
  bounds: RpgMapBounds;
  cell: number;
  /** A site's ground closed in by rock above and on both sides (a cave): no daylight reaches it. */
  enclosed: boolean;
  /** The building's rooms, or a site's ground as one; empty when the grid has no floor. */
  rooms: InteriorRoom[];
  /** The top-left corner of every hard floor cell (tile, flagstones, stone): where the picture's cracks may run. */
  crackCells: ArtPoint[];
  /** A drop no one crosses (a chasm, open air) on a ground drawn from the world's own grid (Q-77). */
  drop: string;
  /** The doorway in a wall; none where the way in is open ground (a site's, Q-67). */
  door: { width: number; x: number; y: number } | null;
  /** The top-left corner of every floor cell indoors (grass is none): where the picture's wear (stains, puddles)
   * may fall. */
  floorCells: ArtPoint[];
  /** The building's inside (every cell but outside). */
  footprint: string;
  floors: { code: string; d: string }[];
  outside: string;
  pieces: InteriorPiece[];
  /** Rock closing a site's ground in, and the top-left corner of each of its cells (each drawn as boulders). */
  rock: string;
  rockCells: ArtPoint[];
  seed: number;
  walls: string;
  /** The top-left corner of every wall cell: where the walls' stones are weathered. */
  wallCells: ArtPoint[];
  /** A site's water, wherever it lies, and the top-left corner of each of its cells (where ripples fall). */
  water: string;
  waterCells: ArtPoint[];
}

/** The floor codes, in the order they are painted: wood, tile, carpet, stone, yard, dance, grass. */
export const INTERIOR_FLOORS = ['.', ',', 'k', 'r', 'y', 'n', 'g'] as const;
/** A site's water and rock (map_interior_assembler.WATER, ROCK). */
export const INTERIOR_WATER = '=';
export const INTERIOR_ROCK = 'o';
/** A drop (map_grid_ground.DROP). */
export const INTERIOR_DROP = '_';
const FLOOR_CODES = new Set<string>(INTERIOR_FLOORS);
/** Hard floors, where cracks run: tile or flagstones, and stone. */
const HARD_FLOORS = new Set([',', 'r']);

export function isInteriorArtLevel(definition: RpgMapDefinition): boolean {
  return definition.level === 'interior' && Boolean(definition.terrain?.rows.length);
}

/**
 * The part of a drawn interior worth looking at: the building (every cell but outside) and one cell around it for
 * its door and whoever stands in it, within the map's bounds. Null when the grid has no building.
 */
export function interiorViewBounds(definition: RpgMapDefinition): RpgMapBounds | null {
  if (!isInteriorArtLevel(definition)) return null;
  const { cell, rows } = definition.terrain!;
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  rows.forEach((row, y) => [...row].forEach((code, x) => {
    if (code === 'x') return;
    left = Math.min(left, x);
    top = Math.min(top, y);
    right = Math.max(right, x + 1);
    bottom = Math.max(bottom, y + 1);
  }));
  if (!Number.isFinite(left) || cell <= 0) return null;
  const { bounds } = definition;
  const x0 = Math.max(bounds.x, (left - 1) * cell);
  const y0 = Math.max(bounds.y, (top - 1) * cell);
  const x1 = Math.min(bounds.x + bounds.width, (right + 1) * cell);
  const y1 = Math.min(bounds.y + bounds.height, (bottom + 1) * cell);
  return x1 > x0 && y1 > y0 ? { x: x0, y: y0, width: x1 - x0, height: y1 - y0 } : null;
}

/** The furniture standing in a drawn interior, each piece on the cells the engine gave it. */
export function interiorPieces(definition: RpgMapDefinition): InteriorPiece[] {
  const drawings = new Map((definition.pieces ?? []).map((drawing) => [drawing.kind, drawing]));
  return definition.objects.map((item) => pieceOf(item, definition.terrain!.cell, drawings)).filter((piece): piece is InteriorPiece => piece !== null);
}

export function buildInteriorScene(definition: RpgMapDefinition): InteriorScene {
  const { cell, rows } = definition.terrain!;
  const outline = (accept: (code: string) => boolean) => gridOutlines(rows, accept)
    .map((loop) => `${linePath(straightened(loop).map(([x, y]): ArtPoint => [x * cell, y * cell]))}Z`)
    .join('');
  const present = new Set(rows.join(''));
  const entrance = definition.objects.find((item) => item.kind === 'entrance');
  const doorRow = entrance ? Math.floor(entrance.y / cell) : -1;
  const doorColumn = entrance ? Math.floor(entrance.x / cell) : -1;
  // A door where the entrance is one, in a wall; an arrival on a ground drawn from the world's grid is none (Q-77).
  const walled = Boolean(entrance?.tags.includes('door')) && [doorColumn - 1, doorColumn + 1].some((column) => rows[doorRow]?.[column] === '#');
  const cellsOf = (accept: (code: string) => boolean) => rows.flatMap((row, y) => [...row].flatMap((code, x): ArtPoint[] => (accept(code) ? [[x * cell, y * cell]] : [])));
  const pieces = interiorPieces(definition);
  return {
    bounds: definition.bounds,
    cell,
    enclosed: isEnclosed(rows),
    rooms: roomsOf(rows, cell, pieces, [doorColumn, doorRow]),
    crackCells: cellsOf((code) => HARD_FLOORS.has(code)),
    drop: present.has(INTERIOR_DROP) ? outline((code) => code === INTERIOR_DROP) : '',
    door: entrance && walled ? { width: cell, x: entrance.x - cell / 2, y: Math.round((entrance.y + cell / 2) / cell) * cell - cell } : null,
    floorCells: cellsOf((code) => FLOOR_CODES.has(code) && code !== 'g'),
    floors: INTERIOR_FLOORS.filter((code) => present.has(code)).map((code) => ({ code, d: outline((item) => item === code) })),
    footprint: outline((code) => code !== 'x'),
    outside: outline((code) => code === 'x'),
    pieces,
    rock: present.has(INTERIOR_ROCK) ? outline((code) => code === INTERIOR_ROCK) : '',
    rockCells: cellsOf((code) => code === INTERIOR_ROCK),
    seed: definition.seed,
    walls: outline((code) => code === '#'),
    wallCells: cellsOf((code) => code === '#'),
    water: present.has(INTERIOR_WATER) ? outline((code) => code === INTERIOR_WATER) : '',
    waterCells: cellsOf((code) => code === INTERIOR_WATER),
  };
}

/**
 * A site's ground with rock all round it (map_interior_assembler's ``rock`` edge, a cave): mostly rock along its top
 * and bottom rows. Ground between cliffs (rock down its sides only) or open to the sky is not; a building never is.
 */
function isEnclosed(rows: readonly string[]): boolean {
  if (!rows.length || rows.join('').includes('#')) return false;
  const rocky = (row: string) => [...row].filter((code) => code === INTERIOR_ROCK).length * 2 > row.length;
  return rocky(rows[0]!) && rocky(rows[rows.length - 1]!);
}

const STEPS: readonly ArtPoint[] = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/**
 * The rooms of a building's grid: its floor (every cell but outside, wall and rock) cut at the doorways, a doorway being
 * a floor cell between two walls. Depth counts the doorways from the room the way in opens into; each doorway joins
 * the shallower room beside it. A grid with no walls is one room, its whole ground.
 */
function roomsOf(rows: readonly string[], cell: number, pieces: readonly InteriorPiece[], door: ArtPoint): InteriorRoom[] {
  const at = (x: number, y: number) => rows[y]?.[x] ?? 'x';
  const floor = (x: number, y: number) => !['x', '#', INTERIOR_ROCK].includes(at(x, y));
  const doorway = (x: number, y: number) => floor(x, y)
    && ((at(x - 1, y) === '#' && at(x + 1, y) === '#') || (at(x, y - 1) === '#' && at(x, y + 1) === '#'));
  const roomAt = new Map<string, number>();
  const cellsByRoom: ArtPoint[][] = [];
  rows.forEach((row, y) => [...row].forEach((_, x) => {
    if (!floor(x, y) || doorway(x, y) || roomAt.has(`${x},${y}`)) return;
    const index = cellsByRoom.length;
    const cells: ArtPoint[] = [];
    const queue: ArtPoint[] = [[x, y]];
    roomAt.set(`${x},${y}`, index);
    while (queue.length) {
      const [cx, cy] = queue.shift()!;
      cells.push([cx, cy]);
      for (const [dx, dy] of STEPS) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (!floor(nx, ny) || doorway(nx, ny) || roomAt.has(`${nx},${ny}`)) continue;
        roomAt.set(`${nx},${ny}`, index);
        queue.push([nx, ny]);
      }
    }
    cellsByRoom.push(cells);
  }));
  if (!cellsByRoom.length) return [];
  // The doorways and the rooms each joins.
  const doorways: { joins: number[]; x: number; y: number }[] = [];
  rows.forEach((row, y) => [...row].forEach((_, x) => {
    if (!doorway(x, y)) return;
    const joins = [...new Set(STEPS.map(([dx, dy]) => roomAt.get(`${x + dx},${y + dy}`)).filter((room): room is number => room !== undefined))];
    doorways.push({ joins, x, y });
  }));
  // Depth from the room the way in opens into (the largest room when there is no door to go by).
  const [doorX, doorY] = door;
  const entered = STEPS.map(([dx, dy]) => roomAt.get(`${doorX + dx},${doorY + dy}`)).find((room) => room !== undefined)
    ?? roomAt.get(`${doorX},${doorY}`)
    ?? cellsByRoom.reduce((best, cells, index) => (cells.length > cellsByRoom[best]!.length ? index : best), 0);
  const depth = cellsByRoom.map(() => Infinity);
  depth[entered] = 0;
  const frontier = [entered];
  while (frontier.length) {
    const room = frontier.shift()!;
    for (const way of doorways) {
      if (!way.joins.includes(room)) continue;
      for (const next of way.joins) {
        if (depth[next]! > depth[room]! + 1) {
          depth[next] = depth[room]! + 1;
          frontier.push(next);
        }
      }
    }
  }
  const finite = (value: number) => (Number.isFinite(value) ? value : 1);
  for (const way of doorways) {
    if (!way.joins.length) continue;
    const shallow = way.joins.reduce((best, room) => (finite(depth[room]!) < finite(depth[best]!) ? room : best));
    roomAt.set(`${way.x},${way.y}`, shallow);
    cellsByRoom[shallow]!.push([way.x, way.y]);
  }
  const taken = new Set<string>();
  for (const piece of pieces) {
    for (let x = piece.x; x < piece.x + piece.width; x += cell) {
      for (let y = piece.y; y < piece.y + piece.height; y += cell) taken.add(`${Math.floor(x / cell)},${Math.floor(y / cell)}`);
    }
  }
  const nearDoorway = (x: number, y: number) => doorways.some((way) => Math.abs(way.x - x) + Math.abs(way.y - y) <= 1);
  return cellsByRoom.map((cells, index) => {
    const member = new Set(cells.map(([x, y]) => `${x},${y}`));
    const mask = rows.map((row, y) => [...row].map((_, x) => (member.has(`${x},${y}`) ? '1' : '0')).join(''));
    const wallSpots = cells.flatMap(([x, y]): WallSpot[] => {
      if (taken.has(`${x},${y}`) || doorway(x, y) || nearDoorway(x, y)) return [];
      const [dx, dy] = STEPS.find(([sx, sy]) => ['#', INTERIOR_ROCK].includes(at(x + sx, y + sy))) ?? [0, 0];
      return dx || dy ? [{ dx, dy, x: x * cell, y: y * cell }] : [];
    });
    return {
      d: gridOutlines(mask, (code) => code === '1')
        .map((loop) => `${linePath(straightened(loop).map(([x, y]): ArtPoint => [x * cell, y * cell]))}Z`)
        .join(''),
      depth: finite(depth[index]!),
      floorCount: cells.length,
      kinds: pieces.filter((piece) => member.has(`${Math.floor((piece.x + piece.width / 2) / cell)},${Math.floor((piece.y + piece.height / 2) / cell)}`)).map((piece) => piece.kind),
      wallSpots,
    };
  });
}

function pieceOf(item: RpgMapObjectDefinition, cell: number, drawings: Map<string, RpgMapPieceDrawing>): InteriorPiece | null {
  if (item.kind !== 'prop' || !item.tags.includes('furniture')) return null;
  const size = item.tags.find((tag) => tag.startsWith('cells:'))?.slice(6).split('x').map(Number) ?? [];
  const [columns, rows] = size.length === 2 && size.every((value) => value > 0) ? size as [number, number] : [1, 1];
  const kind = item.tags.find((tag) => tag !== 'furniture' && !tag.startsWith('cells:')) ?? 'crate';
  const width = columns * cell;
  const height = rows * cell;
  return { drawing: drawings.get(kind), height, id: item.id, kind, width, x: item.x - width / 2, y: item.y - height };
}
