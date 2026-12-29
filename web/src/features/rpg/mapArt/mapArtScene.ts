/**
 * Lays out a drawn settlement from its map definition, for any art pack.
 *
 * Every placed thing comes from the definition (its buildings, gates, landmarks and roads stay exactly where the
 * engine put them) or from the map's seed (water, paths, greenery, props). Nothing here is a place: decoration never
 * looks like a building, so the picture cannot invent somewhere the hero could go. An art pack (`MapArtStyle`) says
 * how a role looks and what fills the ground; this module decides where things go.
 */

import type { RpgMapBounds, RpgMapDefinition, RpgMapObjectDefinition } from '../api/rpgMapClient';
import {
  ART_FIELD,
  ART_NO_TALL,
  ART_ROAD,
  ART_SOLID,
  ART_WATER,
  ArtOccupancyGrid,
  distanceToRect,
  expandRect,
  nearestOnPolyline,
  pointAlong,
  polylineLength,
  rectAround,
  segmentIntersection,
  subdivide,
  type ArtPoint,
  type ArtRect,
} from './mapArtGeometry';
import { layoutFootpaths } from './mapArtPaths';
import { createMapArtRng, type MapArtRng } from './mapArtRandom';
import { MAP_ART_ROLES } from './mapArtTypes';
import type {
  MapArtBridge,
  MapArtBuildingBase,
  MapArtDetail,
  MapArtDoor,
  MapArtLot,
  MapArtPatch,
  MapArtPath,
  MapArtPlaza,
  MapArtRoad,
  MapArtRole,
  MapArtScene,
  MapArtSprite,
  MapArtStyle,
  MapArtWater,
  SpriteExtent,
} from './mapArtTypes';
export * from './mapArtTypes';

interface PlacedBuilding<B extends MapArtBuildingBase> {
  art: B;
  x: number;
  y: number;
}

interface Structures<B extends MapArtBuildingBase> {
  blockers: ArtRect[];
  buildings: PlacedBuilding<B>[];
  doors: MapArtDoor[];
  plazas: MapArtPlaza[];
  townRect: ArtRect;
}

const BLOCK_MASK = ART_SOLID | ART_ROAD | ART_WATER;

export function isMapArtSupported(definition: RpgMapDefinition): boolean {
  return definition.level === 'settlement' && definition.bounds.width > 0 && definition.bounds.height > 0;
}

export function mapArtRoleOf(item: RpgMapObjectDefinition): MapArtRole {
  const tags = new Set(item.tags.map((tag) => tag.toLowerCase()));
  return MAP_ART_ROLES.find((role) => tags.has(role)) ?? 'house';
}

/** The engine's footprint width of an object, or null when it has none. */
export function footprintWidth(item: RpgMapObjectDefinition): number | null {
  return polygonExtent(item)?.width ?? null;
}

export function buildMapArtScene<B extends MapArtBuildingBase>(definition: RpgMapDefinition, style: MapArtStyle<B>): MapArtScene<B> {
  const { bounds } = definition;
  const rng = (purpose: string) => createMapArtRng(definition.seed, `${definition.map_id}:${style.id}:${purpose}`);
  const grid = new ArtOccupancyGrid(bounds, 50);
  const sprites: MapArtSprite<B>[] = [];

  const roads = layoutRoads(definition, style, rng('roads'));
  const structures = placeStructures(definition, style, roads, grid, sprites, rng('structures'));
  for (const road of roads) grid.markPolyline(road.points, road.width / 2 + 20, ART_ROAD);
  for (const plaza of structures.plazas) grid.markDisc(plaza.x, plaza.y, plaza.radius, ART_ROAD);

  const water = style.water ? chooseWater(bounds, style.water, structures.blockers, roads, rng('water')) : null;
  const bridges = water ? waterBridges(water, roads) : [];
  if (water) {
    water.points.forEach(([x, y], index) => grid.markDisc(x, y, (water.halfWidths[index] ?? 180) + 70, ART_WATER));
  }

  const paths = layoutFootpaths(bounds, structures.doors, roads, water, structures.blockers);
  for (const path of paths) grid.markPolyline(path.points, path.width / 2 + 15, ART_ROAD);

  placeYardProps(style, structures.buildings, grid, sprites, rng('yards'));
  const lots = placeLots(bounds, style, grid, structures.townRect, rng('lots'));
  placeLamps(style, roads, structures.plazas, grid, structures.townRect, sprites);
  if (water) placeWaterside(style, water, bridges, bounds, sprites, rng('waterside'));
  placeScatter(bounds, style, grid, structures.townRect, sprites, rng('scatter'));

  const details = placeDetails(bounds, style, grid, structures.buildings, roads, paths, water, rng('details'))
    .filter((detail) => insideBounds(bounds, detail.x, detail.y, { down: 20, side: 40, up: 40 }));
  const patches = placePatches(bounds, rng('patches'));
  const placed = sprites
    .filter((item) => item.building || insideBounds(bounds, item.x, item.y, mapArtSpriteExtent(style, item)))
    .sort((left, right) => left.y - right.y || left.x - right.x);
  return {
    bounds,
    bridges,
    crossings: roadCrossings(roads),
    details,
    lots,
    patches,
    paths,
    plazas: structures.plazas,
    roads,
    sprites: placed,
    water,
  };
}

/** How far a drawn sprite reaches from its base point, shadow included. */
export function mapArtSpriteExtent<B extends MapArtBuildingBase>(style: MapArtStyle<B>, item: MapArtSprite<B>): SpriteExtent {
  const own = style.spriteExtent(item.kind, item.scale);
  if (own) return own;
  const [side, up, down] = style.props.extent[item.kind] ?? [110, 140, 40];
  return { down: (down + 40) * item.scale, side: (side + 60) * item.scale, up: (up + 40) * item.scale };
}

function insideBounds(bounds: RpgMapBounds, x: number, y: number, extent: SpriteExtent): boolean {
  return x - extent.side >= bounds.x
    && x + extent.side <= bounds.x + bounds.width
    && y - extent.up >= bounds.y
    && y + extent.down <= bounds.y + bounds.height;
}

function sprite<B extends MapArtBuildingBase>(kind: string, x: number, y: number, extra: Partial<MapArtSprite<B>> = {}): MapArtSprite<B> {
  return { angle: 0, flip: false, kind, scale: 1, tone: 0, variant: 0, x, y, ...extra };
}

function polygonExtent(item: RpgMapObjectDefinition): { height: number; width: number } | null {
  const points = item.footprint?.points ?? [];
  if (points.length < 2) return null;
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  return { height: Math.max(...ys) - Math.min(...ys), width: Math.max(...xs) - Math.min(...xs) };
}

function placeStructures<B extends MapArtBuildingBase>(
  definition: RpgMapDefinition,
  style: MapArtStyle<B>,
  roads: MapArtRoad[],
  grid: ArtOccupancyGrid,
  sprites: MapArtSprite<B>[],
  rng: MapArtRng,
): Structures<B> {
  const blockers: ArtRect[] = [];
  const buildings: PlacedBuilding<B>[] = [];
  const doors: MapArtDoor[] = [];
  const plazas: MapArtPlaza[] = [];
  const ordered = [...definition.objects].sort((left, right) => left.id.localeCompare(right.id));
  const arts = new Map(ordered.filter((item) => item.kind === 'building').map((item) => [item.id, style.building(item, mapArtRoleOf(item), rng)]));
  capHeights(ordered, arts);
  for (const item of ordered) {
    const art = arts.get(item.id);
    if (item.kind === 'building' && art) {
      const body = { x0: item.x - art.width / 2 - 30, x1: item.x + art.width / 2 + 30, y0: item.y - art.height - 40, y1: item.y + 30 };
      grid.markRect(body, ART_SOLID);
      grid.markRect({ x0: body.x0 - 40, x1: body.x1 + 40, y0: body.y0 - 40, y1: item.y + 380 }, ART_NO_TALL);
      // Paths and water keep off the ground a building stands on, not the sky a tower reaches into: a tower's
      // upper floors hang over the yard of the building behind it, and that yard's door still needs a way out.
      blockers.push({ ...body, y0: item.y - Math.min(art.height, 600) - 40 });
      buildings.push({ art, x: item.x, y: item.y });
      doors.push({ id: item.id, x: item.x + art.door * art.width, y: item.y + 10 });
      sprites.push(sprite<B>('building', item.x, item.y, { building: art }));
    } else if (item.kind === 'gate') {
      const road = nearestRoad(item.x, item.y, roads);
      const angle = road ? road.hit.angle : 0;
      const half = road ? road.road.width / 2 + 90 : 220;
      const nx = -Math.sin(angle);
      const ny = Math.cos(angle);
      for (const side of [-1, 1]) {
        const px = item.x + nx * half * side;
        const py = item.y + ny * half * side;
        grid.markDisc(px, py, 110, ART_SOLID | ART_NO_TALL);
        sprites.push(sprite<B>(style.gate, px, py, { angle, variant: side < 0 ? 0 : 1 }));
      }
      blockers.push(rectAround(item.x, item.y - 150, 420, 330));
    } else if (item.kind === 'landmark') {
      const extent = polygonExtent(item);
      const central = item.tags.includes('settlement_center');
      const radius = central ? Math.max(style.plazaRadius, (extent?.width ?? 520) / 2 + 260) : 260;
      plazas.push({ central, radius, x: item.x, y: item.y });
      grid.markDisc(item.x, item.y, central ? 300 : 120, ART_SOLID | ART_NO_TALL);
      blockers.push(rectAround(item.x, item.y, radius, radius));
      sprites.push(sprite<B>(central ? style.landmark.central : style.landmark.other, item.x, item.y + (central ? 60 : 0), { scale: central ? 1.15 : 1 }));
    } else {
      const extent = polygonExtent(item) ?? { height: 300, width: 300 };
      blockers.push(rectAround(item.x, item.y - extent.height / 2, extent.width / 2 + 60, extent.height / 2 + 60));
    }
  }
  const townRect = buildings.length
    ? expandRect({
      x0: Math.min(...buildings.map((item) => item.x - item.art.width / 2)),
      x1: Math.max(...buildings.map((item) => item.x + item.art.width / 2)),
      y0: Math.min(...buildings.map((item) => item.y - Math.min(item.art.height, 700))),
      y1: Math.max(...buildings.map((item) => item.y)),
    }, 220)
    : rectAround(definition.bounds.x + definition.bounds.width / 2, definition.bounds.y + definition.bounds.height / 2, 600, 400);
  return { blockers, buildings, doors, plazas, townRect };
}

/** A building is drawn no taller than the gap to the building behind it, so it never hides that one's front. */
function capHeights<B extends MapArtBuildingBase>(objects: readonly RpgMapObjectDefinition[], arts: Map<string, B>): void {
  const placed = objects.filter((item) => arts.has(item.id));
  for (const item of placed) {
    const art = arts.get(item.id)!;
    let limit = art.height;
    for (const other of placed) {
      const behind = arts.get(other.id)!;
      if (other.y >= item.y || Math.abs(other.x - item.x) >= (art.width + behind.width) / 2 + 40) continue;
      limit = Math.min(limit, item.y - other.y - 140);
    }
    if (limit < art.height) arts.set(item.id, { ...art, height: Math.max(320, limit) });
  }
}

function nearestRoad(x: number, y: number, roads: MapArtRoad[]) {
  let best: { hit: ReturnType<typeof nearestOnPolyline>; road: MapArtRoad } | null = null;
  for (const road of roads) {
    const hit = nearestOnPolyline(x, y, road.points);
    if (!best || hit.distance < best.hit.distance) best = { hit, road };
  }
  return best;
}

function layoutRoads<B extends MapArtBuildingBase>(definition: RpgMapDefinition, style: MapArtStyle<B>, rng: MapArtRng): MapArtRoad[] {
  const { bounds } = definition;
  return definition.route_geometry
    .filter((route) => route.points.length >= 2)
    .map((route) => {
      const width = style.roads.widths[route.style] ?? style.roads.fallback;
      const vertices = extendToEdges(route.points.map(([x, y]) => [x, y] as ArtPoint), bounds);
      const phase = rng.between(0, Math.PI * 2);
      const amplitude = width * style.roads.wobble;
      const points = subdivide(vertices, 200).map(([x, y], index, all) => {
        if (!amplitude) return [x, y] as ArtPoint;
        const fixed = vertices.reduce((nearest, vertex) => Math.min(nearest, Math.hypot(vertex[0] - x, vertex[1] - y)), Infinity);
        const envelope = Math.min(1, fixed / 500);
        const previous = all[Math.max(0, index - 1)]!;
        const next = all[Math.min(all.length - 1, index + 1)]!;
        const angle = Math.atan2(next[1] - previous[1], next[0] - previous[0]);
        const offset = envelope * amplitude * (Math.sin(index * 0.55 + phase) + 0.5 * Math.sin(index * 1.7 + phase * 2));
        return [x - Math.sin(angle) * offset, y + Math.cos(angle) * offset] as ArtPoint;
      });
      return { id: route.route_id, points, style: route.style, width };
    });
}

function extendToEdges(points: ArtPoint[], bounds: RpgMapBounds): ArtPoint[] {
  const extend = (end: ArtPoint, inner: ArtPoint): ArtPoint | null => {
    const length = Math.hypot(end[0] - inner[0], end[1] - inner[1]);
    if (!length) return null;
    const dx = (end[0] - inner[0]) / length;
    const dy = (end[1] - inner[1]) / length;
    const reach = [
      dx > 0 ? (bounds.x + bounds.width - end[0]) / dx : dx < 0 ? (bounds.x - end[0]) / dx : Infinity,
      dy > 0 ? (bounds.y + bounds.height - end[1]) / dy : dy < 0 ? (bounds.y - end[1]) / dy : Infinity,
    ];
    const distance = Math.min(...reach);
    // To the edge and no further: the map's interactive layers measure from the drawing's top-left corner.
    return distance > 0 && distance < 900 ? [end[0] + dx * distance, end[1] + dy * distance] : null;
  };
  const result = [...points];
  const head = extend(points[0]!, points[1]!);
  const tail = extend(points[points.length - 1]!, points[points.length - 2]!);
  if (head) result.unshift(head);
  if (tail) result.push(tail);
  return result;
}

/** Where two different roads cross, for crossings a pack may paint. */
function roadCrossings(roads: MapArtRoad[]): ArtPoint[] {
  const found: ArtPoint[] = [];
  roads.forEach((road, index) => {
    for (const other of roads.slice(index + 1)) {
      for (let a = 1; a < road.points.length; a += 1) {
        for (let b = 1; b < other.points.length; b += 1) {
          const hit = segmentIntersection(road.points[a - 1]!, road.points[a]!, other.points[b - 1]!, other.points[b]!);
          if (hit && !found.some(([x, y]) => Math.hypot(x - hit[0], y - hit[1]) < 400)) found.push(hit);
        }
      }
    }
  });
  return found;
}

function chooseWater(
  bounds: RpgMapBounds,
  shape: NonNullable<MapArtStyle<MapArtBuildingBase>['water']>,
  blockers: ArtRect[],
  roads: MapArtRoad[],
  rng: MapArtRng,
): MapArtWater | null {
  const waves = {
    a1: rng.between(shape.amplitude[0], shape.amplitude[1]),
    a2: rng.between(shape.ripple[0], shape.ripple[1]),
    p1: rng.between(0, Math.PI * 2),
    p2: rng.between(0, Math.PI * 2),
    p3: rng.between(0, Math.PI * 2),
    w1: rng.between(shape.wavelength[0], shape.wavelength[1]),
    w2: rng.between(800, 1200),
  };
  const candidates: { score: number; water: MapArtWater }[] = [];
  const margin = waves.a1 + waves.a2 + shape.halfWidth + shape.variation + 140;
  for (const vertical of [true, false]) {
    const across = vertical ? bounds.width : bounds.height;
    const along = vertical ? bounds.height : bounds.width;
    const steps = Math.max(2, Math.round(along / 120));
    for (let offset = margin; offset <= across - margin; offset += 150) {
      const points: ArtPoint[] = [];
      const halfWidths: number[] = [];
      for (let step = 0; step <= steps; step += 1) {
        const s = (step / steps) * along;
        const cross = offset + waves.a1 * Math.sin((s / waves.w1) * Math.PI * 2 + waves.p1) + waves.a2 * Math.sin((s / waves.w2) * Math.PI * 2 + waves.p2);
        points.push(vertical ? [bounds.x + cross, bounds.y + s] : [bounds.x + s, bounds.y + cross]);
        halfWidths.push(shape.halfWidth + shape.variation * Math.sin((s / 1700) * Math.PI * 2 + waves.p3));
      }
      const score = scoreWater({ halfWidths, points }, blockers, roads, Math.min(offset, across - offset));
      if (score !== null) candidates.push({ score, water: { halfWidths, points } });
    }
  }
  if (!candidates.length) return null;
  const best = Math.max(...candidates.map((item) => item.score));
  return rng.pick(candidates.filter((item) => item.score >= best - 120)).water;
}

function scoreWater(water: MapArtWater, blockers: ArtRect[], roads: MapArtRoad[], edgeDistance: number): number | null {
  let clearance = Infinity;
  const widest = Math.max(160, ...roads.map((road) => road.width));
  let run = 0;
  let crossings = 0;
  for (let index = 0; index < water.points.length; index += 1) {
    const [x, y] = water.points[index]!;
    const half = water.halfWidths[index] ?? 180;
    for (const blocker of blockers) clearance = Math.min(clearance, distanceToRect(x, y, blocker) - half);
    if (clearance < 200) return null;
    const near = roads.some((road) => nearestOnPolyline(x, y, road.points).distance < half + road.width / 2 + 30);
    if (near) {
      run += 1;
      if (run * 120 > 2 * half + widest + 420) return null;
    } else {
      if (run) crossings += 1;
      run = 0;
    }
  }
  return Math.min(clearance, 700) + (crossings ? 450 : 0) - Math.max(0, crossings - 2) * 300 - (edgeDistance < 900 ? 400 : 0);
}

function waterBridges(water: MapArtWater, roads: MapArtRoad[]): MapArtBridge[] {
  const bridges: MapArtBridge[] = [];
  for (const road of roads) {
    for (let r = 1; r < road.points.length; r += 1) {
      for (let w = 1; w < water.points.length; w += 1) {
        const hit = segmentIntersection(road.points[r - 1]!, road.points[r]!, water.points[w - 1]!, water.points[w]!);
        if (!hit || bridges.some((bridge) => Math.hypot(bridge.x - hit[0], bridge.y - hit[1]) < 320)) continue;
        const [ax, ay] = road.points[r - 1]!;
        const [bx, by] = road.points[r]!;
        const half = water.halfWidths[w] ?? 180;
        bridges.push({ angle: Math.atan2(by - ay, bx - ax), length: half * 2 + 200, width: road.width + 50, x: hit[0], y: hit[1] });
      }
    }
  }
  return bridges;
}

function placeYardProps<B extends MapArtBuildingBase>(
  style: MapArtStyle<B>,
  buildings: PlacedBuilding<B>[],
  grid: ArtOccupancyGrid,
  sprites: MapArtSprite<B>[],
  rng: MapArtRng,
): void {
  for (const { art, x, y } of buildings) {
    const half = art.width / 2;
    const side = Math.min(art.height, 600) * 0.55;
    for (const kind of style.props.byRole[art.role]) {
      const [hw, up, down] = style.props.extent[kind] ?? [80, 100, 20];
      const slots: ArtPoint[] = rng.chance(0.5)
        ? [[x - half - 50 - hw, y - 20], [x + half + 50 + hw, y - 20], [x - half - 60 - hw, y - side], [x + half + 60 + hw, y - side]]
        : [[x + half + 50 + hw, y - 20], [x - half - 50 - hw, y - 20], [x + half + 60 + hw, y - side], [x - half - 60 - hw, y - side]];
      if (hw <= 90) slots.push([x - art.width * 0.36, y + 150], [x + art.width * 0.36, y + 150]);
      for (const [px, py] of slots) {
        const footprint = { x0: px - hw, x1: px + hw, y0: py - up, y1: py + down };
        if (!grid.isFreeRect(expandRect(footprint, 20), BLOCK_MASK)) continue;
        grid.markRect(footprint, ART_SOLID);
        grid.markRect({ ...footprint, y1: py + 220 }, ART_NO_TALL);
        sprites.push(sprite<B>(kind, px, py, { flip: px < x, tone: rng.int(0, 5), variant: rng.int(0, 3) }));
        break;
      }
    }
  }
}

function placeLots<B extends MapArtBuildingBase>(bounds: RpgMapBounds, style: MapArtStyle<B>, grid: ArtOccupancyGrid, townRect: ArtRect, rng: MapArtRng): MapArtLot[] {
  const lots: MapArtLot[] = [];
  if (!style.lots.kinds.length) return lots;
  for (let attempt = 0; attempt < 400 && lots.length < style.lots.most; attempt += 1) {
    const width = rng.between(750, 1250);
    const height = rng.between(440, 720);
    const x0 = rng.between(bounds.x + 120, bounds.x + bounds.width - width - 120);
    const y0 = rng.between(bounds.y + 160, bounds.y + bounds.height - height - 120);
    const rect = { x0, x1: x0 + width, y0, y1: y0 + height };
    const distance = distanceToRect((x0 + rect.x1) / 2, (y0 + rect.y1) / 2, townRect);
    if (distance < 150 || distance > 2800) continue;
    if (!grid.isFreeRect(expandRect(rect, 90), BLOCK_MASK | ART_FIELD | ART_NO_TALL)) continue;
    grid.markRect(expandRect(rect, 30), ART_FIELD);
    lots.push({ border: rng.chance(0.5), kind: rng.pick(style.lots.kinds), rect, variant: rng.int(0, 3) });
  }
  return lots;
}

function placeLamps<B extends MapArtBuildingBase>(
  style: MapArtStyle<B>,
  roads: MapArtRoad[],
  plazas: MapArtPlaza[],
  grid: ArtOccupancyGrid,
  townRect: ArtRect,
  sprites: MapArtSprite<B>[],
): void {
  for (const road of roads) {
    const length = polylineLength(road.points);
    let side = 1;
    for (let distance = 350; distance < length; distance += style.lamp.spacing) {
      const { angle, point } = pointAlong(road.points, distance);
      const offset = road.width / 2 + 75;
      const x = point[0] - Math.sin(angle) * offset * side;
      const y = point[1] + Math.cos(angle) * offset * side;
      side = -side;
      if (distanceToRect(x, y, townRect) > 0) continue;
      if (plazas.some((plaza) => Math.hypot(plaza.x - x, plaza.y - y) < plaza.radius + 120)) continue;
      if (!grid.isFreeDisc(x, y, 60, BLOCK_MASK)) continue;
      grid.markDisc(x, y, 50, ART_SOLID);
      sprites.push(sprite<B>(style.lamp.kind, x, y, { flip: side > 0 }));
    }
  }
}

function placeWaterside<B extends MapArtBuildingBase>(
  style: MapArtStyle<B>,
  water: MapArtWater,
  bridges: MapArtBridge[],
  bounds: RpgMapBounds,
  sprites: MapArtSprite<B>[],
  rng: MapArtRng,
): void {
  water.points.forEach(([x, y], index) => {
    if (index % 2) return;
    const previous = water.points[Math.max(0, index - 1)]!;
    const next = water.points[Math.min(water.points.length - 1, index + 1)]!;
    const angle = Math.atan2(next[1] - previous[1], next[0] - previous[0]);
    const half = water.halfWidths[index] ?? 180;
    for (const side of [-1, 1]) {
      const bx = x - Math.sin(angle) * (half + 25) * side;
      const by = y + Math.cos(angle) * (half + 25) * side;
      if (bx < bounds.x || by < bounds.y || bx > bounds.x + bounds.width || by > bounds.y + bounds.height + 100) continue;
      if (bridges.some((bridge) => Math.hypot(bridge.x - bx, bridge.y - by) < bridge.width + 200)) continue;
      let roll = rng.next();
      for (const [kind, chance] of style.bank) {
        if (roll < chance) {
          sprites.push(sprite<B>(kind, bx, by, { flip: rng.chance(0.5), scale: rng.between(0.8, 1.15), variant: rng.int(0, 2) }));
          break;
        }
        roll -= chance;
      }
    }
  });
}

function placeScatter<B extends MapArtBuildingBase>(
  bounds: RpgMapBounds,
  style: MapArtStyle<B>,
  grid: ArtOccupancyGrid,
  townRect: ArtRect,
  sprites: MapArtSprite<B>[],
  rng: MapArtRng,
): void {
  const step = style.scatter.step;
  for (let gy = bounds.y + step / 2; gy < bounds.y + bounds.height + step; gy += step) {
    for (let gx = bounds.x + step / 2; gx < bounds.x + bounds.width; gx += step) {
      const x = gx + rng.between(-0.42, 0.42) * step;
      const y = gy + rng.between(-0.42, 0.42) * step;
      const edgeDistance = Math.min(x - bounds.x, bounds.x + bounds.width - x, y - bounds.y, bounds.y + bounds.height - y);
      const place = { edge: edgeDistance < 650, townDistance: distanceToRect(x, y, townRect), upper: y < bounds.y + bounds.height * 0.4 };
      const roll = rng.next();
      const pick = style.scatter.pick(rng, place);
      if (roll >= style.scatter.chance(place)) continue;
      const mask = BLOCK_MASK | ART_FIELD | (pick.tall ? ART_NO_TALL : 0);
      if (!grid.isFreeDisc(x, y, pick.radius, mask)) continue;
      if (pick.tall && !grid.isFreeRect({ x0: x - pick.radius, x1: x + pick.radius, y0: y - pick.radius * 3, y1: y }, ART_SOLID | ART_ROAD)) continue;
      grid.markDisc(x, y, Math.min(pick.radius, 60), ART_SOLID);
      sprites.push(sprite<B>(pick.kind, x, y, { flip: pick.variant % 2 === 1, scale: pick.scale, tone: pick.tone, variant: pick.variant }));
    }
  }
}

function placeDetails<B extends MapArtBuildingBase>(
  bounds: RpgMapBounds,
  style: MapArtStyle<B>,
  grid: ArtOccupancyGrid,
  buildings: PlacedBuilding<B>[],
  roads: MapArtRoad[],
  paths: MapArtPath[],
  water: MapArtWater | null,
  rng: MapArtRng,
): MapArtDetail[] {
  const details: MapArtDetail[] = [];
  const open = (x: number, y: number) => !(grid.flagsAt(x, y) & (ART_SOLID | ART_ROAD | ART_WATER | ART_FIELD));
  const area = (bounds.width * bounds.height) / 1_000_000;
  for (const [kind, density] of style.details.ground) {
    for (let index = 0; index < area * density; index += 1) {
      const x = rng.between(bounds.x, bounds.x + bounds.width);
      const y = rng.between(bounds.y, bounds.y + bounds.height);
      if (open(x, y)) details.push({ kind, scale: rng.between(0.8, 1.3), variant: rng.int(0, 5), x, y });
    }
  }
  if (style.details.nearBuildings) {
    const [kind, count] = style.details.nearBuildings;
    for (const { art, x, y } of buildings) {
      for (let index = 0; index < count; index += 1) {
        const fx = x + rng.between(-art.width * 0.9, art.width * 0.9);
        const fy = y + rng.between(-Math.min(art.height, 600) * 0.2, 260);
        if (open(fx, fy)) details.push({ kind, scale: rng.between(0.9, 1.3), variant: rng.int(0, 5), x: fx, y: fy });
      }
    }
  }
  if (style.details.track) {
    const [kind, roadEvery, pathEvery] = style.details.track;
    for (const track of [...roads, ...paths]) {
      const length = polylineLength(track.points);
      const every = track.width > 150 ? roadEvery : pathEvery;
      for (let distance = 0; distance < length; distance += every) {
        const { angle, point } = pointAlong(track.points, distance + rng.between(0, every));
        const offset = rng.between(-0.42, 0.42) * track.width;
        details.push({ kind, scale: rng.between(0.6, 1.3), variant: rng.int(0, 2), x: point[0] - Math.sin(angle) * offset, y: point[1] + Math.cos(angle) * offset });
      }
    }
  }
  if (water && style.details.water) {
    const kind = style.details.water;
    water.points.forEach(([x, y], index) => {
      if (index % 5 !== 2 || !rng.chance(0.5)) return;
      const half = water.halfWidths[index] ?? 180;
      details.push({ kind, scale: rng.between(0.8, 1.2), variant: rng.int(0, 2), x: x + rng.between(-0.55, 0.55) * half, y });
    });
  }
  return details;
}

function placePatches(bounds: RpgMapBounds, rng: MapArtRng): MapArtPatch[] {
  const count = Math.round((bounds.width * bounds.height) / 1_400_000);
  return Array.from({ length: count }, () => {
    const rx = Math.min(rng.between(300, 850), bounds.width / 2);
    const ry = Math.min(rng.between(200, 560), bounds.height / 2);
    return {
      light: rng.chance(0.55),
      rx,
      ry,
      x: rng.between(bounds.x + rx, bounds.x + bounds.width - rx),
      y: rng.between(bounds.y + ry, bounds.y + bounds.height - ry),
    };
  });
}
