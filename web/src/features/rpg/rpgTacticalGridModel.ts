/**
 * The tactical grid of a local map (settlement, dungeon, interior, encounter), as an observer's projection shows it
 * (GET/POST /api/rpg/map-instances/{id}/observers/{actor}/...). What the hero's points reach is the server's word:
 * each square's price, and what it is worth, come with the view (docs/rpg/design/action-points.md, 8 and 9).
 */

import type { components } from './api/generated';

export type RpgGridPoint = [number, number];

export interface RpgGridTerrainRule {
  code: string;
  terrain_id: string;
  walkable: boolean;
  movement_cost: number;
  blocks_sight: boolean;
}

export interface RpgGridActor {
  actor_id: string;
  cell: RpgGridPoint;
  facing?: string;
  footprint_width?: number;
  footprint_height?: number;
  hidden?: boolean;
}

export interface RpgGridPortal {
  portal_id: string;
  source: { map_id: string; cell: RpgGridPoint };
  target: { map_id: string; cell: RpgGridPoint };
  state?: string;
}

export interface RpgGridZone {
  zone_id: string;
  name: string;
  cells: RpgGridPoint[];
}

export interface RpgGridProjection {
  map_instance_id: string;
  map_id: string;
  map_state_revision: number;
  observer_actor_id: string;
  visible_cells: RpgGridPoint[];
  known_cells: RpgGridPoint[];
  grid: {
    width: number;
    height: number;
    terrain_rows: string[];
    terrain_palette: RpgGridTerrainRule[];
    unknown_code: string;
    /** The drawn room this grid is (maps.md, "One layout"): drawn under it. */
    drawn_from?: string;
    /** The square the place is come into and left by, where it has one. */
    door?: RpgGridPoint;
  };
  portals: RpgGridPortal[];
  zones: RpgGridZone[];
  actors: RpgGridActor[];
  /** Everyone here alive, seen or not, and the dead lying here (maps.md, "Coming and going"). */
  people?: { here?: string[]; dead?: string[] };
}

type Schemas = components['schemas'];

/** A square the hero's points walk to, and what the way there costs and draws (the server's `RpgGridSquareBody`). */
export type RpgGridSquare = Schemas['RpgGridSquareBody'];

/** The observer's turn in combat, as the server tells it (`grid_contracts.py`); the tactical commands check it again. */
export type RpgGridTactical = Schemas['RpgGridTacticalBody'];

/** One of the hero's powers to aim on the grid, its price and what it wants. */
export type RpgGridPower = Schemas['RpgGridPower'];

/** A square the power being aimed may be put on, the squares it would take from there, and whom it would catch. */
export type RpgGridAimSpot = Schemas['RpgGridAimSquare'];

/** What a power left lying on the ground: a barrier or a hazard, and its squares the hero sees. */
export type RpgGridGround = Schemas['RpgGridGround'];

export interface RpgGridView {
  projection: RpgGridProjection;
  campaign_revision: number | null;
  tactical: RpgGridTactical;
}

export interface RpgGridCell {
  point: RpgGridPoint;
  /** Null where the observer has never seen the cell. */
  terrain: RpgGridTerrainRule | null;
  visible: boolean;
  zone: RpgGridZone | null;
  portal: RpgGridPortal | null;
}

export const cellKey = ([column, row]: RpgGridPoint): string => `${column},${row}`;

/** Who stands on each square: a big one on every square of its body (docs/rpg/design/fight-tactics.md, 9). */
export function actorsByCell(actors: RpgGridActor[]): Map<string, RpgGridActor> {
  const found = new Map<string, RpgGridActor>();
  for (const actor of actors) {
    for (let down = 0; down < (actor.footprint_height ?? 1); down += 1) {
      for (let across = 0; across < (actor.footprint_width ?? 1); across += 1) {
        found.set(cellKey([actor.cell[0] + across, actor.cell[1] + down]), actor);
      }
    }
  }
  return found;
}

/** What lies on each square (docs/rpg/design/fight-tactics.md, 12): one square may hold several fires. */
export function groundByCell(ground: RpgGridGround[] = []): Map<string, RpgGridGround[]> {
  const found = new Map<string, RpgGridGround[]>();
  for (const one of ground) {
    for (const cell of one.cells) found.set(cellKey(cell), [...(found.get(cellKey(cell)) ?? []), one]);
  }
  return found;
}

export function gridCells(projection: RpgGridProjection): RpgGridCell[][] {
  const palette = new Map(projection.grid.terrain_palette.map((rule) => [rule.code, rule]));
  const visible = new Set(projection.visible_cells.map(cellKey));
  const zones = new Map<string, RpgGridZone>();
  for (const zone of projection.zones) for (const cell of zone.cells) zones.set(cellKey(cell), zone);
  const portals = new Map(projection.portals.map((portal) => [cellKey(portal.source.cell), portal]));
  return Array.from({ length: projection.grid.height }, (_row, row) => Array.from({ length: projection.grid.width }, (_column, column) => {
    const point: RpgGridPoint = [column, row];
    const code = projection.grid.terrain_rows[row]?.[column] ?? projection.grid.unknown_code;
    const key = cellKey(point);
    return {
      point,
      terrain: code === projection.grid.unknown_code ? null : palette.get(code) ?? null,
      visible: visible.has(key),
      zone: zones.get(key) ?? null,
      portal: portals.get(key) ?? null,
    };
  }));
}

/** A readable name for an actor id ("npc:liora-fen" is "Liora Fen"). */
export function actorLabel(actorId: string, playerActorId: string, heroName: string, names: Record<string, string> = {}): string {
  if (actorId === playerActorId) return heroName || 'You';
  if (names[actorId]) return names[actorId];
  const name = actorId.includes(':') ? actorId.slice(actorId.lastIndexOf(':') + 1) : actorId;
  return name.split(/[-_]/).filter(Boolean).map((part) => part[0]!.toUpperCase() + part.slice(1)).join(' ') || actorId;
}

/** The colour family a terrain is drawn in, from its id and its rules. */
export function terrainFamily(rule: RpgGridTerrainRule | null): string {
  if (!rule) return 'unknown';
  const id = rule.terrain_id.toLowerCase();
  if (/water|river|lake|sea/.test(id)) return 'water';
  if (/void|chasm|pit|abyss/.test(id)) return 'void';
  if (/wall|cliff|rock|collapsed/.test(id)) return 'wall';
  if (/door|gate|portal/.test(id)) return 'door';
  if (/road|path|bridge|cobble/.test(id)) return 'road';
  if (/forest|tree|wood(?!-floor)|thicket/.test(id)) return 'forest';
  if (/moss|vine|root/.test(id)) return 'moss';
  if (/floor|stone|tile|plank/.test(id)) return 'floor';
  if (/counter|table|furniture|crate/.test(id)) return 'furniture';
  if (/grass|meadow|field|dirt/.test(id)) return 'grass';
  return rule.walkable ? 'grass' : 'wall';
}
