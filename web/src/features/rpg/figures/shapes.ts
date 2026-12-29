/**
 * The parts kit's shared shapes (docs/rpg/design/looks.md): tapered tubes for limbs, necks, tails and tentacles;
 * shaded masses for bodies and heads with their covering clipped inside; eyes; clumps with one outline. Built as React
 * elements from numbers and palette colours only. Light falls from the upper left; soft edges come from layering and
 * gradients, never filters, as the maps' art does.
 */
import { createElement, type ReactElement, type ReactNode } from 'react';

export type Node = ReactElement | null;
export type Point = [number, number];

/** An SVG element; children as separate arguments, so they need no keys. */
export const h = (tag: string, props: Record<string, unknown> | null, ...children: ReactNode[]): ReactElement =>
  createElement(tag, props, ...children);
export const g = (props: Record<string, unknown> | null, ...children: ReactNode[]) => h('g', props, ...children);

export const f = (value: number) => Math.round(value * 10) / 10;
export const P = (point: Point) => `${f(point[0])} ${f(point[1])}`;
const add = (a: Point, b: Point, k = 1): Point => [a[0] + b[0] * k, a[1] + b[1] * k];
function unit(a: Point, b: Point): Point {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const length = Math.hypot(dx, dy) || 1;
  return [dx / length, dy / length];
}

/** Ids unique within one drawing, the same on every draw of it. */
export class Ids {
  private count = 0;
  constructor(private readonly prefix: string) {}
  next(name: string): string {
    this.count += 1;
    return `${this.prefix}-${name}${this.count}`;
  }
}

export function curve(p0: Point, p1: Point, p2: Point, p3: Point, n = 18): Point[] {
  const out: Point[] = [];
  for (let index = 0; index <= n; index += 1) {
    const t = index / n;
    const u = 1 - t;
    out.push([0, 1].map((k) => u * u * u * p0[k] + 3 * u * u * t * p1[k] + 3 * u * t * t * p2[k] + t * t * t * p3[k]) as Point);
  }
  return out;
}

export function normals(points: Point[]): Point[] {
  return points.map((_, index) => {
    const d = unit(points[Math.max(0, index - 1)], points[Math.min(points.length - 1, index + 1)]);
    return [-d[1], d[0]] as Point;
  });
}

export interface Paint {
  fill: string;
  light: string;
  dark: string;
  far: string;
  line: string;
  opacity: number;
}

/** A tube's outline: along one side, round over its end, back along the other, round over its start. */
export function tubePath(points: Point[], w0: number, w1: number): string {
  const n = points.length;
  const ns = normals(points);
  const width = (index: number) => w0 + ((w1 - w0) * index) / (n - 1);
  const left = points.map((point, index) => add(point, ns[index], width(index)));
  const right = points.map((point, index) => add(point, ns[index], -width(index)));
  const end = unit(points[n - 2], points[n - 1]);
  const start = unit(points[1], points[0]);
  return `M${left.map(P).join('L')}C${P(add(left[n - 1], end, 1.33 * w1))} ${P(add(right[n - 1], end, 1.33 * w1))} ${P(right[n - 1])}`
    + `L${right.slice().reverse().map(P).join('L')}`
    + `C${P(add(right[0], start, 1.33 * w0))} ${P(add(left[0], start, 1.33 * w0))} ${P(left[0])}Z`;
}

interface TubeOptions { far?: boolean; plain?: boolean; fill?: string; strokeWidth?: number; opacity?: number }

/** A tapered limb, neck, tail or tentacle: outlined, shaded on the side away from the light, lit on the other. */
export function tube(points: Point[], w0: number, w1: number, paint: Paint, options: TubeOptions = {}): Node {
  const n = points.length;
  const ns = normals(points);
  const width = (index: number) => w0 + ((w1 - w0) * index) / (n - 1);
  const outline = h('path', {
    d: tubePath(points, w0, w1), fill: options.fill ?? (options.far ? paint.far : paint.fill),
    fillOpacity: options.opacity ?? paint.opacity, stroke: paint.line, strokeWidth: options.strokeWidth ?? 2.2,
    strokeLinejoin: 'round',
  });
  if (options.plain) return outline;
  const shade: Node[] = [];
  const lit: Node[] = [];
  for (let index = 0; index < n - 1; index += 1) {
    const w = width(index);
    if (w < 1.3) continue;
    const side = ns[index][0] * -0.6 + ns[index][1] * -0.8 >= 0 ? 1 : -1;
    shade.push(h('path', { d: `M${P(add(points[index], ns[index], -side * w * 0.45))}L${P(add(points[index + 1], ns[index + 1], -side * w * 0.45))}`, strokeWidth: f(w * 0.7) }));
    lit.push(h('path', { d: `M${P(add(points[index], ns[index], side * w * 0.5))}L${P(add(points[index + 1], ns[index + 1], side * w * 0.5))}`, strokeWidth: f(w * 0.3) }));
  }
  return g(null, outline,
    g({ stroke: paint.dark, strokeLinecap: 'round', opacity: 0.35 }, ...shade),
    g({ stroke: paint.light, strokeLinecap: 'round', opacity: options.far ? 0.25 : 0.7 }, ...lit));
}

export interface Box { cx: number; cy: number; rx: number; ry: number }

export function oval(box: Box, { belly = 1, front = 1, rear = 1 } = {}): string {
  const { cx, cy, rx, ry } = box;
  const k = 0.5523;
  const rb = ry * belly;
  const rf = rx * front;
  const rr = rx * rear;
  return `M${P([cx - rr, cy])}C${P([cx - rr, cy - ry * k])} ${P([cx - rr * k, cy - ry])} ${P([cx, cy - ry])}`
    + `C${P([cx + rf * k, cy - ry])} ${P([cx + rf, cy - ry * k])} ${P([cx + rf, cy])}`
    + `C${P([cx + rf, cy + rb * k])} ${P([cx + rf * k, cy + rb])} ${P([cx, cy + rb])}`
    + `C${P([cx - rr * k, cy + rb])} ${P([cx - rr, cy + rb * k])} ${P([cx - rr, cy])}Z`;
}

function highlightArc(box: Box): string {
  const points: Point[] = [];
  for (let degrees = 195; degrees <= 262; degrees += 6) {
    const r = (degrees * Math.PI) / 180;
    points.push([box.cx + box.rx * 0.74 * Math.cos(r), box.cy + box.ry * 0.74 * Math.sin(r)]);
  }
  return `M${points.map(P).join('L')}`;
}

/** A shaded body, head or shell: its fill, a shadow toward the lower right and a lit edge toward the upper left, with
 * `inner` (its covering and markings) clipped inside, then its outline. */
export function mass(ids: Ids, d: string, box: Box, paint: Paint, inner: ReactNode = null, rim: string | null = null): Node {
  const clip = ids.next('clip');
  return g(null,
    h('clipPath', { id: clip }, h('path', { d })),
    h('path', { d, fill: paint.fill, fillOpacity: paint.opacity }),
    g({ clipPath: `url(#${clip})` },
      h('ellipse', { cx: f(box.cx + box.rx * 0.35), cy: f(box.cy + box.ry * 0.8), rx: f(box.rx * 1.1), ry: f(box.ry * 0.8), fill: paint.dark, opacity: 0.4 }),
      inner,
      h('path', { d: highlightArc(box), fill: 'none', stroke: paint.light, strokeWidth: f(Math.max(2, box.ry * 0.16)), strokeLinecap: 'round', opacity: 0.75 }),
      rim ? h('ellipse', { cx: f(box.cx + box.rx * 0.18), cy: f(box.cy), rx: f(box.rx), ry: f(box.ry), fill: 'none', stroke: rim, strokeWidth: 1.6, opacity: 0.55 }) : null),
    h('path', { d, fill: 'none', stroke: paint.line, strokeWidth: 2.2, strokeLinejoin: 'round' }));
}

/** A round eye: its colour, a pupil and a glint; with `glow`, a soft halo in its colour behind it. */
export function eye(x: number, y: number, r: number, colour: string, line: string, glow: string | null = null): Node {
  return g(null,
    glow ? h('circle', { cx: f(x), cy: f(y), r: f(r * 3.2), fill: `url(#${glow})` }) : null,
    h('circle', { cx: f(x), cy: f(y), r: f(r), fill: colour, stroke: line, strokeWidth: 1.4 }),
    h('circle', { cx: f(x + r * 0.2), cy: f(y), r: f(r * 0.5), fill: '#140c08' }),
    h('circle', { cx: f(x - r * 0.15), cy: f(y - r * 0.35), r: f(r * 0.28), fill: '#ffffff' }));
}

/** Overlapping circles with one outline around them all (moss, wool, leaves, smoke). */
export function clumps(circles: [number, number, number][], fill: string, light: string, line: string): Node {
  return g(null,
    g({ stroke: line, strokeWidth: 4.4 }, ...circles.map(([x, y, r]) => h('circle', { cx: f(x), cy: f(y), r: f(r) }))),
    g({ fill }, ...circles.map(([x, y, r]) => h('circle', { cx: f(x), cy: f(y), r: f(r) }))),
    g({ fill: light, opacity: 0.8 }, ...circles.map(([x, y, r]) => h('circle', { cx: f(x - r * 0.3), cy: f(y - r * 0.35), r: f(r * 0.35) }))));
}

/** A point inside a box's ellipse (most of it), from a seeded stream. */
export function inside(box: Box, next: () => number): Point {
  for (let tries = 0; tries < 50; tries += 1) {
    const x = box.cx + (next() * 2 - 1) * box.rx;
    const y = box.cy + (next() * 2 - 1) * box.ry;
    if (((x - box.cx) / box.rx) ** 2 + ((y - box.cy) / box.ry) ** 2 < 0.85) return [x, y];
  }
  return [box.cx, box.cy];
}
