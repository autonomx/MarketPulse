/**
 * Footpaths from each door to the nearest road.
 *
 * A cheapest-path search on a coarse grid walks around buildings and water; cells an earlier path used are cheaper,
 * so paths merge into shared lanes the way worn village paths do.
 */

import type { RpgMapBounds } from '../api/rpgMapClient';
import { chaikin, distanceToRect, expandRect, nearestOnPolyline, type ArtPoint, type ArtRect } from './mapArtGeometry';
import type { MapArtDoor, MapArtPath, MapArtRoad, MapArtWater } from './mapArtScene';

const CELL = 100;
const PATH_WIDTH = 120;
const FRONT_STEP = 110;

export function layoutFootpaths(
  bounds: RpgMapBounds,
  doors: readonly MapArtDoor[],
  roads: readonly MapArtRoad[],
  river: MapArtWater | null,
  blockers: readonly ArtRect[],
): MapArtPath[] {
  if (!roads.length || !doors.length) return [];
  const columns = Math.ceil(bounds.width / CELL);
  const rows = Math.ceil(bounds.height / CELL);
  const count = columns * rows;
  const blocked = new Uint8Array(count);
  const target = new Uint8Array(count);
  const weight = new Float32Array(count).fill(1);
  const center = (index: number): ArtPoint => [bounds.x + ((index % columns) + 0.5) * CELL, bounds.y + (Math.floor(index / columns) + 0.5) * CELL];
  const padded = blockers.map((rect) => expandRect(rect, 25));

  for (let index = 0; index < count; index += 1) {
    const [x, y] = center(index);
    if (padded.some((rect) => distanceToRect(x, y, rect) === 0)) blocked[index] = 1;
    if (river) {
      const hit = nearestOnPolyline(x, y, river.points);
      if (hit.distance < 260) blocked[index] = 1;
    }
    if (roads.some((road) => nearestOnPolyline(x, y, road.points).distance < road.width / 2 - 20)) target[index] = 1;
    if (!blocked[index] && padded.some((rect) => distanceToRect(x, y, rect) < 110)) weight[index] = 1.8;
  }

  const paths: MapArtPath[] = [];
  for (const door of [...doors].sort((left, right) => left.id.localeCompare(right.id))) {
    const startX = door.x;
    const startY = door.y + FRONT_STEP;
    const column = Math.floor((startX - bounds.x) / CELL);
    const row = Math.floor((startY - bounds.y) / CELL);
    if (column < 0 || row < 0 || column >= columns || row >= rows) continue;
    const route = cheapestRoute(row * columns + column, columns, rows, blocked, target, weight);
    if (!route) continue;
    for (const index of route) weight[index] = Math.min(weight[index]!, 0.3);
    const cells = route.map(center);
    const last = cells[cells.length - 1]!;
    const end = nearestRoadPoint(last[0], last[1], roads);
    const points = simplify([[door.x, door.y - 10], [startX, startY], ...cells.slice(1, -1), end]);
    paths.push({ points: chaikin(points, 3), width: PATH_WIDTH });
  }
  return paths;
}

function nearestRoadPoint(x: number, y: number, roads: readonly MapArtRoad[]): ArtPoint {
  let best = nearestOnPolyline(x, y, roads[0]!.points);
  for (const road of roads.slice(1)) {
    const hit = nearestOnPolyline(x, y, road.points);
    if (hit.distance < best.distance) best = hit;
  }
  return best.point;
}

/** Drops middle points of straight runs so smoothing rounds only the turns. */
function simplify(points: ArtPoint[]): ArtPoint[] {
  const result: ArtPoint[] = [points[0]!];
  for (let index = 1; index < points.length - 1; index += 1) {
    const [ax, ay] = result[result.length - 1]!;
    const [bx, by] = points[index]!;
    const [cx, cy] = points[index + 1]!;
    if (Math.abs((bx - ax) * (cy - by) - (by - ay) * (cx - bx)) > 1) result.push(points[index]!);
  }
  result.push(points[points.length - 1]!);
  return result;
}

const NEIGHBOURS = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, Math.SQRT2], [-1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, -1, Math.SQRT2],
] as const;

function cheapestRoute(
  start: number,
  columns: number,
  rows: number,
  blocked: Uint8Array,
  target: Uint8Array,
  weight: Float32Array,
): number[] | null {
  const cost = new Float64Array(columns * rows).fill(Infinity);
  const previous = new Int32Array(columns * rows).fill(-1);
  const heap = new MinHeap();
  cost[start] = 0;
  heap.push(0, start);
  while (heap.size) {
    const [current, index] = heap.pop();
    if (current > cost[index]!) continue;
    if (target[index]) {
      const route = [index];
      while (previous[route[route.length - 1]!]! >= 0) route.push(previous[route[route.length - 1]!]!);
      return route.reverse();
    }
    const column = index % columns;
    const row = Math.floor(index / columns);
    for (const [dx, dy, step] of NEIGHBOURS) {
      const nc = column + dx;
      const nr = row + dy;
      if (nc < 0 || nr < 0 || nc >= columns || nr >= rows) continue;
      const next = nr * columns + nc;
      if (blocked[next] && !target[next]) continue;
      if (dx && dy && (blocked[row * columns + nc] || blocked[nr * columns + column])) continue;
      const candidate = current + step * weight[next]!;
      if (candidate < cost[next]!) {
        cost[next] = candidate;
        previous[next] = index;
        heap.push(candidate, next);
      }
    }
  }
  return null;
}

class MinHeap {
  private readonly keys: number[] = [];
  private readonly values: number[] = [];

  get size(): number {
    return this.keys.length;
  }

  push(key: number, value: number): void {
    this.keys.push(key);
    this.values.push(value);
    let index = this.keys.length - 1;
    while (index > 0) {
      const parent = (index - 1) >> 1;
      if (this.keys[parent]! <= key) break;
      this.swap(index, parent);
      index = parent;
    }
  }

  pop(): [number, number] {
    const top: [number, number] = [this.keys[0]!, this.values[0]!];
    const lastKey = this.keys.pop()!;
    const lastValue = this.values.pop()!;
    if (this.keys.length) {
      this.keys[0] = lastKey;
      this.values[0] = lastValue;
      let index = 0;
      for (;;) {
        const left = index * 2 + 1;
        const right = left + 1;
        let smallest = index;
        if (left < this.keys.length && this.keys[left]! < this.keys[smallest]!) smallest = left;
        if (right < this.keys.length && this.keys[right]! < this.keys[smallest]!) smallest = right;
        if (smallest === index) break;
        this.swap(index, smallest);
        index = smallest;
      }
    }
    return top;
  }

  private swap(left: number, right: number): void {
    [this.keys[left], this.keys[right]] = [this.keys[right]!, this.keys[left]!];
    [this.values[left], this.values[right]] = [this.values[right]!, this.values[left]!];
  }
}
