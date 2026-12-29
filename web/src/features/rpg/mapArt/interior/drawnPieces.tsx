/**
 * A piece of furniture a place's design drew for itself (docs/rpg/design/maps.md, Q-16): its shapes, in cells within
 * the piece's box, painted by name in the art style's materials, so a designed piece takes the world's look. The
 * server checked the design; the drawing still takes only finite numbers inside the box and the paints it knows, and
 * never puts a design's text in the picture.
 */

import type { ReactNode } from 'react';
import type { RpgMapPieceDrawing, RpgMapPieceShape } from '../../api/rpgMapClient';
import type { InteriorPiece } from '../interiorScene';
import type { InteriorLook } from './InteriorArtLayer';

const MATERIALS = ['wood', 'metal', 'stone', 'straw', 'wall'] as const;
const SHADES = ['light', 'base', 'dark', 'line'] as const;
const LISTS = { cloth: 5, glass: 3, goods: 4 } as const;
const SINGLES = ['glow', 'flame', 'water', 'drink', 'shadow'] as const;

/** A paint's colour in this look, or `undefined` for a name it does not know. */
export function paintOf(look: InteriorLook, name: string | undefined): string | undefined {
  if (!name) return undefined;
  const [head = '', tail = '', ...rest] = name.split('.');
  if (rest.length) return undefined;
  if ((MATERIALS as readonly string[]).includes(head) && (SHADES as readonly string[]).includes(tail)) {
    return look[head as (typeof MATERIALS)[number]][tail as (typeof SHADES)[number]];
  }
  if (head in LISTS && /^\d$/.test(tail) && Number(tail) < LISTS[head as keyof typeof LISTS]) {
    const list = look[head as keyof typeof LISTS];
    return list[Number(tail) % list.length];
  }
  if (!tail && (SINGLES as readonly string[]).includes(head)) return look[head as (typeof SINGLES)[number]];
  return undefined;
}

/** The light a designed piece casts: its reach in cells and its colour, or `null`. */
export function drawnLight(look: InteriorLook, drawing: RpgMapPieceDrawing | undefined): { color: string; reach: number } | null {
  const color = drawing ? paintOf(look, drawing.light_paint) : undefined;
  const reach = drawing?.light_reach ?? 0;
  return color && Number.isFinite(reach) && reach > 0 ? { color, reach: Math.min(reach, 4) } : null;
}

export function DrawnPieceArt({ look, piece }: { look: InteriorLook; piece: InteriorPiece & { drawing: RpgMapPieceDrawing } }) {
  const { drawing } = piece;
  const cell = drawing.width > 0 ? piece.width / drawing.width : 0;
  if (!(cell > 0)) return null;
  return <g>{drawing.shapes.slice(0, 40).map((shape, index) => drawShape(look, shape, piece, cell, index))}</g>;
}

function drawShape(look: InteriorLook, shape: RpgMapPieceShape, piece: InteriorPiece, cell: number, key: number): ReactNode {
  const box = { h: piece.height / cell, w: piece.width / cell };
  const values = Array.isArray(shape.values) ? shape.values : [];
  if (!values.every((value) => typeof value === 'number' && Number.isFinite(value))) return null;
  const x = (value: number) => piece.x + clamp(value, 0, box.w) * cell;
  const y = (value: number) => piece.y + clamp(value, 0, box.h) * cell;
  // How far a shape centred at (a, b) may reach before it leaves the piece's box, in cells.
  const room = (a: number, b: number) => {
    const [ca, cb] = [clamp(a, 0, box.w), clamp(b, 0, box.h)];
    return Math.min(ca, box.w - ca, cb, box.h - cb);
  };
  const fill = paintOf(look, shape.fill);
  const stroke = paintOf(look, shape.stroke);
  if (!fill && !stroke) return null;
  const paint = {
    fill: fill ?? 'none',
    opacity: Number.isFinite(shape.opacity) ? clamp(shape.opacity, 0, 1) : 1,
    stroke,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    strokeWidth: stroke && Number.isFinite(shape.width) ? clamp(shape.width, 0.005, 0.25) * cell : undefined,
  };
  const [a = 0, b = 0, c = 0, d = 0, e = 0] = values;
  switch (shape.type) {
    case 'rect':
      return values.length === 5
        ? <rect {...paint} height={clamp(d, 0, box.h - clamp(b, 0, box.h)) * cell} key={key} rx={clamp(e, 0, 3) * cell} width={clamp(c, 0, box.w - clamp(a, 0, box.w)) * cell} x={x(a)} y={y(b)} />
        : null;
    case 'circle':
      return values.length === 3 ? <circle {...paint} cx={x(a)} cy={y(b)} key={key} r={clamp(c, 0, room(a, b)) * cell} /> : null;
    case 'ellipse':
      // Turned any way, an ellipse stays within its longer radius of its centre.
      return values.length === 5
        ? <ellipse {...paint} cx={x(a)} cy={y(b)} key={key} rx={clamp(c, 0, room(a, b)) * cell} ry={clamp(d, 0, room(a, b)) * cell} transform={`rotate(${clamp(e, -360, 360)} ${x(a)} ${y(b)})`} />
        : null;
    case 'line':
      return values.length === 4 && stroke ? <line {...paint} key={key} x1={x(a)} x2={x(c)} y1={y(b)} y2={y(d)} /> : null;
    case 'poly': {
      const points = (Array.isArray(shape.points) ? shape.points : []).slice(0, 24)
        .filter((point) => Array.isArray(point) && point.length === 2 && point.every((value) => typeof value === 'number' && Number.isFinite(value)));
      if (points.length < 2) return null;
      const text = points.map(([px, py]) => `${x(px)},${y(py)}`).join(' ');
      return shape.closed === false ? <polyline {...paint} fill="none" key={key} points={text} /> : <polygon {...paint} key={key} points={text} />;
    }
    default:
      return null;
  }
}

function clamp(value: number, low: number, high: number): number {
  return Math.min(high, Math.max(low, value));
}
