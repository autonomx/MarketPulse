import { unwrap } from '../../../api/http';
import { api } from './gateway';
import type { components } from './generated';

export type RpgMapAvailability = 'ready' | 'unavailable' | 'stale' | 'error';
export type RpgMapLayer =
  | 'background'
  | 'terrain'
  | 'routes'
  | 'ground_props'
  | 'structures'
  | 'markers'
  | 'labels'
  | 'fog'
  | 'interaction';
export type RpgMapObjectStatus = 'normal' | 'open' | 'closed' | 'damaged' | 'burned' | 'occupied';

export interface RpgMapBounds {
  height: number;
  width: number;
  x: number;
  y: number;
}

export interface RpgMapRenderOrder {
  layer: RpgMapLayer;
  offset: number;
  sort_y: number;
}

export interface RpgMapPolygon {
  kind: 'polygon';
  points: [number, number][];
}

export interface RpgMapSprite {
  asset_id: string;
  height: number;
  width: number;
}

export interface RpgMapObjectDefinition {
  anchor: 'bottom_center' | 'center' | 'top_left';
  child_map_id?: string | null;
  description: string;
  footprint?: RpgMapPolygon | null;
  hitbox?: RpgMapPolygon | null;
  id: string;
  kind: string;
  label: string;
  location_id?: string | null;
  render_order: RpgMapRenderOrder;
  sprite?: RpgMapSprite | null;
  tags: string[];
  x: number;
  y: number;
}

export interface RpgMapRouteGeometry {
  points: [number, number][];
  route_id: string;
  style: string;
}

export interface RpgMapLabelDefinition {
  id: string;
  priority: number;
  text: string;
  x: number;
  y: number;
}

/**
 * A code-drawn map's land: a coarse grid of terrain codes, one string per row, and its rivers (docs/rpg/design/maps.md).
 * Codes: `~` sea, `=` water, `s` shore, `p` plain, `f` forest, `h` hills, `m` mountain, `d` desert, `v` volcanic,
 * `w` swamp, `t` tundra, `u` urban; inside a building `x` outside, `#` wall, `.` floor, `,` tile, `k` carpet,
 * `r` stone, `y` yard, `n` dance floor.
 */
export interface RpgMapTerrain {
  cell: number;
  rivers?: [number, number][][];
  rows: string[];
}

/**
 * One shape of a designed piece (maps.md, Q-16), in cells within the piece's box, painted by name. `values`: rect
 * x y w h r; circle cx cy r; ellipse cx cy rx ry rotate; line x1 y1 x2 y2; poly none (its `points`).
 */
export interface RpgMapPieceShape {
  closed: boolean;
  fill: string;
  opacity: number;
  points: [number, number][];
  stroke: string;
  type: string;
  values: number[];
  width: number;
}

/** A piece of furniture a place's design drew for itself: its kind (as its furniture's tag names it), size, light. */
export interface RpgMapPieceDrawing {
  height: number;
  kind: string;
  label: string;
  light_paint: string;
  light_reach: number;
  shapes: RpgMapPieceShape[];
  width: number;
}

export interface RpgMapDefinition {
  /** The world's art style for a code-drawn map (`village`, `cyber`); empty on other maps. */
  art_style?: string;
  background?: {
    asset_id: string;
    destination_bounds: RpgMapBounds;
    source_crop?: RpgMapBounds | null;
  } | null;
  bounds: RpgMapBounds;
  definition_revision: string;
  labels: RpgMapLabelDefinition[];
  level: string;
  map_id: string;
  objects: RpgMapObjectDefinition[];
  parent_map_id?: string | null;
  route_geometry: RpgMapRouteGeometry[];
  schema_version: number;
  seed: number;
  terrain?: RpgMapTerrain | null;
  /** A designed interior's own pieces (maps.md, Q-16). */
  pieces?: RpgMapPieceDrawing[];
  /**
   * `pending` while the place is being designed (its role's plan stands in), `designed` once it is, `redesigning`
   * while the campaign's redesign is on its way (the design shown stands until it is ready).
   */
  design?: string;
  /** The campaign's own redesign of the place may be undone. */
  design_undo?: boolean;
}

export interface RpgMapMarker {
  id: string;
  kind: string;
  label: string;
  object_id?: string | null;
  x: number;
  y: number;
}

export interface RpgMapRouteOverlay {
  known: boolean;
  reason: string;
  route_id: string;
  safe: boolean;
  status: 'open' | 'blocked' | 'locked' | 'unknown';
}

export interface RpgMapObjectDynamicState {
  discovered: boolean;
  object_id: string;
  presentation_hint: string;
  status: RpgMapObjectStatus;
  visible: boolean;
}

export interface RpgMapFogPolygon {
  id: string;
  points: [number, number][];
}

export interface RpgMapActionCapability {
  disabled_reason: string;
  enabled: boolean;
  route_id?: string | null;
  target_location_id?: string | null;
  target_object_id: string;
  type: 'travel' | 'inspect' | 'enter' | 'talk' | 'trade';
}

/** A line of the world (travel-modes.md, section 11), drawn between its stops: a cab is not drawn. */
export interface RpgMapLine {
  id: string;
  name: string;
  role: string;
  stops: string[];
  way: string;
}

/** Who governs each place (politics.md, section 21), by location or region id; colours index the world's polities. */
export interface RpgMapPolitics {
  sovereigns: Record<string, { polity: string; colour: number }>;
  occupied?: Record<string, { by: string; colour: number }>;
  fronts?: string[];
  forces?: Array<{ place: string; side: string; colour: number; strength: number }>;
  embargoes?: string[];
}

/** The floods, wildfires, closed roads and burnt ground the hero knows of (living-nature.md, section 8). */
export interface RpgMapNature {
  places?: Record<string, { kind: string; stage: string; text: string }>;
  roads?: Array<{ id: string; from: string; to: string; kind: string; stage: string; text: string }>;
  burnt?: Record<string, string>;
}

export interface RpgMapOverlay {
  availability: RpgMapAvailability;
  capabilities: RpgMapActionCapability[];
  current_location_id?: string | null;
  definition_revision: string;
  discovered_object_ids: string[];
  environment: Record<string, string>;
  fog_polygons?: RpgMapFogPolygon[];
  lines?: RpgMapLine[];
  map_id: string;
  nature?: RpgMapNature;
  politics?: RpgMapPolitics;
  /** Of the room the hero is in: everyone here alive, drawn or not, and the dead lying here; empty on other maps. */
  people?: { here?: string[]; dead?: string[] };
  markers: RpgMapMarker[];
  object_states?: RpgMapObjectDynamicState[];
  overlay_revision: number;
  routes: RpgMapRouteOverlay[];
  session_id: string;
  session_turn_index: number;
  unavailable_reason: string;
  visible_object_ids: string[];
}

// The route validates the envelope; the definition and overlay documents are read through the views above.
export type RpgMapDefinitionResponse = components['schemas']['RpgMapDefinitionResponse'] & { definition: RpgMapDefinition | null };

export type RpgMapOverlayResponse = components['schemas']['RpgMapOverlayResponse'] & { overlay: RpgMapOverlay };

export async function getRpgMapDefinition(
  mapId: string,
  knownDefinitionRevision?: string,
  sessionId?: string,
): Promise<RpgMapDefinitionResponse> {
  const query = {
    ...(knownDefinitionRevision ? { known_definition_revision: knownDefinitionRevision } : {}),
    ...(sessionId ? { session_id: sessionId } : {}),
  };
  // A campaign's map changes with it (its world's atlas adopted, a place found): the browser revalidates it by its
  // ETag rather than trusting a kept copy; a map with no campaign is the same for everyone.
  return await unwrap(api.GET('/api/rpg/maps/{map_id}', {
    params: { path: { map_id: mapId }, query },
    ...(sessionId ? { cache: 'no-cache' as RequestCache } : {}),
  })) as RpgMapDefinitionResponse;
}

export async function getRpgMapOverlay(
  sessionId: string,
  mapId: string,
): Promise<RpgMapOverlayResponse> {
  return await unwrap(api.GET('/api/rpg/sessions/{session_id}/maps/{map_id}/overlay', {
    params: { path: { session_id: sessionId, map_id: mapId } },
  })) as RpgMapOverlayResponse;
}

export type RpgMapChainResponse = components['schemas']['RpgMapChainResponse'];

/** The maps from the world down to where the hero is that they may open; the viewer opens at the last. */
export async function getRpgMapChain(sessionId: string): Promise<RpgMapChainResponse> {
  return await unwrap(api.GET('/api/rpg/sessions/{session_id}/map-chain', {
    params: { path: { session_id: sessionId } },
  }));
}

export type RpgInteriorDesignResponse = components['schemas']['RpgInteriorDesignResponse'];

/** A building's inside designed again for this campaign only, with an optional note for the designer (maps.md, Q-16). */
export async function redesignRpgInterior(sessionId: string, mapId: string, instructions: string): Promise<RpgInteriorDesignResponse> {
  return await unwrap(api.POST('/api/rpg/sessions/{session_id}/maps/{map_id}/interior-design/redesign', {
    params: { path: { session_id: sessionId, map_id: mapId } },
    body: { instructions },
  }));
}

/** The design the campaign's last redesign of the place replaced comes back. */
export async function undoRpgInteriorRedesign(sessionId: string, mapId: string): Promise<RpgInteriorDesignResponse> {
  return await unwrap(api.POST('/api/rpg/sessions/{session_id}/maps/{map_id}/interior-design/undo', {
    params: { path: { session_id: sessionId, map_id: mapId } },
  }));
}
