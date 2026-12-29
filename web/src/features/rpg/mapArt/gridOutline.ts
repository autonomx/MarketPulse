/**
 * Outlines of a region of a coarse grid (a map's terrain rows): the closed loops around the cells a test accepts.
 *
 * Loops run along cell corners with the region on their right (clockwise on screen), so a hole runs the other way
 * and an SVG path of all of a region's loops fills it correctly with the default nonzero rule. Where two accepted
 * cells touch only at a corner the loops stay apart.
 */

import { hashMapArtText } from './mapArtRandom';
import type { ArtPoint } from './mapArtGeometry';

// Directions: east, south, west, north (screen coordinates, y down).
const STEP: readonly ArtPoint[] = [[1, 0], [0, 1], [-1, 0], [0, -1]];

interface Edge {
  direction: number;
  x: number;
  y: number;
}

/**
 * The loops around the accepted cells, as corner points in cell units ((0, 0) is the grid's top-left corner).
 * With `extend`, the grid's border cells continue one cell past it, so a region that reaches the edge closes
 * outside the map instead of along its edge (the picture is clipped to the map).
 */
export function gridOutlines(rows: readonly string[], accept: (code: string) => boolean, extend = false): ArtPoint[][] {
  const height = rows.length;
  const width = rows[0]?.length ?? 0;
  const low = extend ? -1 : 0;
  const inside = (x: number, y: number): boolean => {
    if (x < low || y < low || x >= width - low || y >= height - low) return false;
    const row = rows[Math.min(height - 1, Math.max(0, y))]!;
    return accept(row[Math.min(width - 1, Math.max(0, x))]!);
  };
  const outgoing = new Map<string, Edge[]>();
  const add = (x: number, y: number, direction: number) => {
    const key = `${x},${y}`;
    const list = outgoing.get(key);
    const edge = { direction, x, y };
    if (list) list.push(edge);
    else outgoing.set(key, [edge]);
  };
  for (let y = low; y < height - low; y += 1) {
    for (let x = low; x < width - low; x += 1) {
      if (!inside(x, y)) continue;
      if (!inside(x, y - 1)) add(x, y, 0);
      if (!inside(x + 1, y)) add(x + 1, y, 1);
      if (!inside(x, y + 1)) add(x + 1, y + 1, 2);
      if (!inside(x - 1, y)) add(x, y + 1, 3);
    }
  }
  const used = new Set<Edge>();
  const loops: ArtPoint[][] = [];
  for (const edges of outgoing.values()) {
    for (const first of edges) {
      if (used.has(first)) continue;
      const loop: ArtPoint[] = [];
      let edge: Edge | undefined = first;
      while (edge && !used.has(edge)) {
        used.add(edge);
        loop.push([edge.x, edge.y]);
        const [dx, dy] = STEP[edge.direction]!;
        const choices: Edge[] = (outgoing.get(`${edge.x + dx},${edge.y + dy}`) ?? []).filter((item) => !used.has(item));
        const from: number = edge.direction;
        // At a corner where two regions touch, turn right: each cell keeps its own loop.
        edge = [1, 0, 3].map((turn) => choices.find((item) => item.direction === (from + turn) % 4)).find(Boolean);
      }
      if (loop.length >= 4) loops.push(loop);
    }
  }
  return loops;
}

/** A loop without the corners that lie on a straight run. */
export function straightened(loop: readonly ArtPoint[]): ArtPoint[] {
  return loop.filter((point, index) => {
    const before = loop[(index - 1 + loop.length) % loop.length]!;
    const after = loop[(index + 1) % loop.length]!;
    return (before[0] - point[0]) * (after[1] - point[1]) !== (before[1] - point[1]) * (after[0] - point[0]);
  });
}

/** Moves each corner by up to `amount` (in the loop's units), the same for a corner wherever it is used. */
export function roughened(loop: readonly ArtPoint[], amount: number, seed: number): ArtPoint[] {
  return loop.map(([x, y]) => {
    const hash = hashMapArtText(`${x},${y}`, seed >>> 0);
    const angle = ((hash & 0xffff) / 0x10000) * Math.PI * 2;
    const reach = ((hash >>> 16) / 0x10000) * amount;
    return [x + Math.cos(angle) * reach, y + Math.sin(angle) * reach] as const;
  });
}

/** Corner-cutting smoothing of a closed loop. */
export function smoothedLoop(loop: readonly ArtPoint[], iterations: number): ArtPoint[] {
  let current: ArtPoint[] = [...loop];
  for (let round = 0; round < iterations && current.length > 2; round += 1) {
    const next: ArtPoint[] = [];
    current.forEach(([ax, ay], index) => {
      const [bx, by] = current[(index + 1) % current.length]!;
      next.push([ax * 0.75 + bx * 0.25, ay * 0.75 + by * 0.25], [ax * 0.25 + bx * 0.75, ay * 0.25 + by * 0.75]);
    });
    current = next;
  }
  return current;
}

/** A loop with a point halfway along each side, so long straight runs bend once roughened. */
export function withMidpoints(loop: readonly ArtPoint[]): ArtPoint[] {
  return loop.flatMap((point, index) => {
    const next = loop[(index + 1) % loop.length]!;
    return [point, [(point[0] + next[0]) / 2, (point[1] + next[1]) / 2] as const];
  });
}

/** A polyline without the points that stray less than `tolerance` from it (Ramer-Douglas-Peucker). */
export function simplifiedLine(points: readonly ArtPoint[], tolerance: number): ArtPoint[] {
  if (points.length < 3) return [...points];
  const [ax, ay] = points[0]!;
  const [bx, by] = points[points.length - 1]!;
  const length = Math.hypot(bx - ax, by - ay) || 1;
  let far = 0;
  let farIndex = 0;
  for (let index = 1; index < points.length - 1; index += 1) {
    const [px, py] = points[index]!;
    const distance = Math.abs((bx - ax) * (ay - py) - (ax - px) * (by - ay)) / length;
    if (distance > far) {
      far = distance;
      farIndex = index;
    }
  }
  if (far <= tolerance) return [points[0]!, points[points.length - 1]!];
  return [...simplifiedLine(points.slice(0, farIndex + 1), tolerance).slice(0, -1), ...simplifiedLine(points.slice(farIndex), tolerance)];
}
