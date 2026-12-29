import type { RpgMapLabelDefinition, RpgMapTerrain } from './api/rpgMapClient';

/** What a room's name never runs over: walls, the outside, water and rock (map_interior_assembler.py's closed set). */
const CLOSED_CODES: ReadonlySet<string> = new Set(['#', 'x', '=', 'o']);
/** The least a name is shrunk to: smaller than this it cannot be read, and two names on one spot overlap anyway. */
export const MIN_LABEL_SCALE = 0.2;

/** A name as drawn: its place, and its natural width and height in the map's units. */
export interface MeasuredMapLabel {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * How wide the room a name sits in is, centred on the name: from its square, along its row, to the wall on each side.
 * The name is centred on its room's columns (map_interior_assembler.py), so twice the nearer side is the room's width.
 * None when the map has no rooms to read (a world or region map, or a name outside the grid).
 */
export function labelRoomWidth(label: Pick<RpgMapLabelDefinition, 'x' | 'y'>, terrain: RpgMapTerrain | null | undefined): number | null {
  if (!terrain || terrain.cell <= 0) return null;
  const row = terrain.rows[Math.floor(label.y / terrain.cell)];
  const column = Math.floor(label.x / terrain.cell);
  if (!row || column < 0 || column >= row.length || CLOSED_CODES.has(row[column]!)) return null;
  let left = column;
  while (left > 0 && !CLOSED_CODES.has(row[left - 1]!)) left -= 1;
  let right = column;
  while (right < row.length - 1 && !CLOSED_CODES.has(row[right + 1]!)) right += 1;
  const half = Math.min(label.x - left * terrain.cell, (right + 1) * terrain.cell - label.x);
  return Math.max(0, 2 * half - terrain.cell * 0.25);  // a little floor showing at each end
}

/**
 * How much each name is shrunk so that none runs past its room's walls or into a name beside it. Two names on one
 * line, their centres `dx` apart, each fit within `dx` less a gap: half of one and half of the other then leave the
 * gap between them. Only names that need it are listed; the rest are drawn at their natural size.
 */
export function fitMapLabels(labels: MeasuredMapLabel[], terrain: RpgMapTerrain | null | undefined): Map<string, number> {
  const scales = new Map<string, number>();
  for (const label of labels) {
    if (label.width <= 0) continue;
    let allowed = labelRoomWidth(label, terrain) ?? Number.POSITIVE_INFINITY;
    for (const other of labels) {
      if (other === label) continue;
      const dx = Math.abs(other.x - label.x);
      const sameLine = Math.abs(other.y - label.y) < Math.max(label.height, other.height);
      if (!sameLine || dx < 1) continue;
      allowed = Math.min(allowed, dx - Math.max(label.height, other.height) * 0.4);
    }
    if (allowed < label.width) scales.set(label.id, Math.max(MIN_LABEL_SCALE, allowed / label.width));
  }
  return scales;
}
