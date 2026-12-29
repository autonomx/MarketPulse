/** Plane geometry and an occupancy grid for laying out drawn map art. */

import type { RpgMapBounds } from '../api/rpgMapClient';

export type ArtPoint = readonly [number, number];

export interface ArtRect {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

export interface PolylineHit {
  angle: number;
  distance: number;
  point: ArtPoint;
}

export function rectAround(x: number, y: number, halfWidth: number, halfHeight: number): ArtRect {
  return { x0: x - halfWidth, x1: x + halfWidth, y0: y - halfHeight, y1: y + halfHeight };
}

export function expandRect(rect: ArtRect, by: number): ArtRect {
  return { x0: rect.x0 - by, x1: rect.x1 + by, y0: rect.y0 - by, y1: rect.y1 + by };
}

export function distanceToRect(x: number, y: number, rect: ArtRect): number {
  const dx = Math.max(rect.x0 - x, 0, x - rect.x1);
  const dy = Math.max(rect.y0 - y, 0, y - rect.y1);
  return Math.hypot(dx, dy);
}

export function nearestOnPolyline(x: number, y: number, points: readonly ArtPoint[]): PolylineHit {
  let best: PolylineHit = { angle: 0, distance: Number.POSITIVE_INFINITY, point: points[0] ?? [x, y] };
  for (let index = 1; index < points.length; index += 1) {
    const [ax, ay] = points[index - 1]!;
    const [bx, by] = points[index]!;
    const dx = bx - ax;
    const dy = by - ay;
    const length = dx * dx + dy * dy;
    const t = length === 0 ? 0 : Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / length));
    const px = ax + dx * t;
    const py = ay + dy * t;
    const distance = Math.hypot(x - px, y - py);
    if (distance < best.distance) best = { angle: Math.atan2(dy, dx), distance, point: [px, py] };
  }
  return best;
}

export function segmentIntersection(a: ArtPoint, b: ArtPoint, c: ArtPoint, d: ArtPoint): ArtPoint | null {
  const rx = b[0] - a[0];
  const ry = b[1] - a[1];
  const sx = d[0] - c[0];
  const sy = d[1] - c[1];
  const denominator = rx * sy - ry * sx;
  if (Math.abs(denominator) < 1e-9) return null;
  const t = ((c[0] - a[0]) * sy - (c[1] - a[1]) * sx) / denominator;
  const u = ((c[0] - a[0]) * ry - (c[1] - a[1]) * rx) / denominator;
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;
  return [a[0] + rx * t, a[1] + ry * t];
}

/** Corner-cutting smoothing that keeps both end points. */
export function chaikin(points: readonly ArtPoint[], iterations: number): ArtPoint[] {
  let current = [...points];
  for (let round = 0; round < iterations && current.length > 2; round += 1) {
    const next: ArtPoint[] = [current[0]!];
    for (let index = 0; index < current.length - 1; index += 1) {
      const [ax, ay] = current[index]!;
      const [bx, by] = current[index + 1]!;
      next.push([ax * 0.75 + bx * 0.25, ay * 0.75 + by * 0.25], [ax * 0.25 + bx * 0.75, ay * 0.25 + by * 0.75]);
    }
    next.push(current[current.length - 1]!);
    current = next;
  }
  return current;
}

/** Splits each segment into pieces no longer than `step`. */
export function subdivide(points: readonly ArtPoint[], step: number): ArtPoint[] {
  const result: ArtPoint[] = [];
  for (let index = 0; index < points.length - 1; index += 1) {
    const [ax, ay] = points[index]!;
    const [bx, by] = points[index + 1]!;
    const pieces = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / step));
    for (let piece = 0; piece < pieces; piece += 1) {
      const t = piece / pieces;
      result.push([ax + (bx - ax) * t, ay + (by - ay) * t]);
    }
  }
  if (points.length) result.push(points[points.length - 1]!);
  return result;
}

export function polylineLength(points: readonly ArtPoint[]): number {
  let length = 0;
  for (let index = 1; index < points.length; index += 1) {
    length += Math.hypot(points[index]![0] - points[index - 1]![0], points[index]![1] - points[index - 1]![1]);
  }
  return length;
}

/** The point and heading `distance` along a polyline. */
export function pointAlong(points: readonly ArtPoint[], distance: number): { angle: number; point: ArtPoint } {
  let remaining = distance;
  for (let index = 1; index < points.length; index += 1) {
    const [ax, ay] = points[index - 1]!;
    const [bx, by] = points[index]!;
    const length = Math.hypot(bx - ax, by - ay);
    if (remaining <= length || index === points.length - 1) {
      const t = length === 0 ? 0 : Math.min(1, remaining / length);
      return { angle: Math.atan2(by - ay, bx - ax), point: [ax + (bx - ax) * t, ay + (by - ay) * t] };
    }
    remaining -= length;
  }
  return { angle: 0, point: points[0] ?? [0, 0] };
}

/** Left and right edges of a polyline drawn with a varying half width. */
export function ribbonEdges(points: readonly ArtPoint[], halfWidths: readonly number[]): { left: ArtPoint[]; right: ArtPoint[] } {
  const left: ArtPoint[] = [];
  const right: ArtPoint[] = [];
  points.forEach(([x, y], index) => {
    const previous = points[Math.max(0, index - 1)]!;
    const next = points[Math.min(points.length - 1, index + 1)]!;
    const angle = Math.atan2(next[1] - previous[1], next[0] - previous[0]);
    const half = halfWidths[index] ?? 0;
    const nx = -Math.sin(angle) * half;
    const ny = Math.cos(angle) * half;
    left.push([x + nx, y + ny]);
    right.push([x - nx, y - ny]);
  });
  return { left, right };
}

const round = (value: number) => Math.round(value * 10) / 10;

export function linePath(points: readonly ArtPoint[]): string {
  return points.map(([x, y], index) => `${index ? 'L' : 'M'}${round(x)} ${round(y)}`).join('');
}

/** A smooth path through the points (Catmull-Rom as cubic Béziers). */
export function smoothPath(points: readonly ArtPoint[], closed = false): string {
  if (points.length < 3) return linePath(points) + (closed ? 'Z' : '');
  const count = points.length;
  const at = (index: number): ArtPoint => (closed
    ? points[(index + count) % count]!
    : points[Math.max(0, Math.min(count - 1, index))]!);
  let path = `M${round(points[0]![0])} ${round(points[0]![1])}`;
  const last = closed ? count : count - 1;
  for (let index = 0; index < last; index += 1) {
    const p0 = at(index - 1);
    const p1 = at(index);
    const p2 = at(index + 1);
    const p3 = at(index + 2);
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    path += `C${round(c1x)} ${round(c1y)} ${round(c2x)} ${round(c2y)} ${round(p2[0])} ${round(p2[1])}`;
  }
  return closed ? `${path}Z` : path;
}

/** Flags in the layout grid. */
export const ART_SOLID = 1;
export const ART_ROAD = 2;
export const ART_FIELD = 4;
export const ART_NO_TALL = 8;
export const ART_WATER = 16;
export const ART_ANY = ART_SOLID | ART_ROAD | ART_FIELD | ART_NO_TALL | ART_WATER;

/** What the layout has already placed, in square cells. */
export class ArtOccupancyGrid {
  readonly cell: number;
  readonly columns: number;
  readonly rows: number;
  private readonly cells: Uint8Array;
  private readonly origin: ArtPoint;

  constructor(bounds: RpgMapBounds, cell: number) {
    this.cell = cell;
    this.columns = Math.max(1, Math.ceil(bounds.width / cell));
    this.rows = Math.max(1, Math.ceil(bounds.height / cell));
    this.cells = new Uint8Array(this.columns * this.rows);
    this.origin = [bounds.x, bounds.y];
  }

  flagsAt(x: number, y: number): number {
    const column = Math.floor((x - this.origin[0]) / this.cell);
    const row = Math.floor((y - this.origin[1]) / this.cell);
    if (column < 0 || row < 0 || column >= this.columns || row >= this.rows) return 0;
    return this.cells[row * this.columns + column]!;
  }

  markRect(rect: ArtRect, flag: number): void {
    this.visit(rect, (index) => {
      this.cells[index] = this.cells[index]! | flag;
      return true;
    });
  }

  markDisc(x: number, y: number, radius: number, flag: number): void {
    this.visit(rectAround(x, y, radius, radius), (index, cx, cy) => {
      if (Math.hypot(cx - x, cy - y) <= radius + this.cell * 0.5) this.cells[index] = this.cells[index]! | flag;
      return true;
    });
  }

  markPolyline(points: readonly ArtPoint[], halfWidth: number, flag: number): void {
    for (let index = 1; index < points.length; index += 1) {
      const a = points[index - 1]!;
      const b = points[index]!;
      const rect = expandRect(
        { x0: Math.min(a[0], b[0]), x1: Math.max(a[0], b[0]), y0: Math.min(a[1], b[1]), y1: Math.max(a[1], b[1]) },
        halfWidth,
      );
      this.visit(rect, (cellIndex, cx, cy) => {
        if (nearestOnPolyline(cx, cy, [a, b]).distance <= halfWidth + this.cell * 0.5) {
          this.cells[cellIndex] = this.cells[cellIndex]! | flag;
        }
        return true;
      });
    }
  }

  isFreeRect(rect: ArtRect, mask: number): boolean {
    let free = true;
    this.visit(rect, (index) => {
      if (this.cells[index]! & mask) free = false;
      return free;
    });
    return free && this.inside(rect);
  }

  isFreeDisc(x: number, y: number, radius: number, mask: number): boolean {
    let free = true;
    this.visit(rectAround(x, y, radius, radius), (index, cx, cy) => {
      if (Math.hypot(cx - x, cy - y) <= radius && this.cells[index]! & mask) free = false;
      return free;
    });
    return free;
  }

  private inside(rect: ArtRect): boolean {
    return rect.x0 >= this.origin[0]
      && rect.y0 >= this.origin[1]
      && rect.x1 <= this.origin[0] + this.columns * this.cell
      && rect.y1 <= this.origin[1] + this.rows * this.cell;
  }

  private visit(rect: ArtRect, visitor: (index: number, cx: number, cy: number) => boolean): void {
    const c0 = Math.max(0, Math.floor((rect.x0 - this.origin[0]) / this.cell));
    const c1 = Math.min(this.columns - 1, Math.floor((rect.x1 - this.origin[0]) / this.cell));
    const r0 = Math.max(0, Math.floor((rect.y0 - this.origin[1]) / this.cell));
    const r1 = Math.min(this.rows - 1, Math.floor((rect.y1 - this.origin[1]) / this.cell));
    for (let row = r0; row <= r1; row += 1) {
      for (let column = c0; column <= c1; column += 1) {
        const cx = this.origin[0] + (column + 0.5) * this.cell;
        const cy = this.origin[1] + (row + 0.5) * this.cell;
        if (!visitor(row * this.columns + column, cx, cy)) return;
      }
    }
  }
}
