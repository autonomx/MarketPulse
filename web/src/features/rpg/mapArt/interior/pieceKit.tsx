/**
 * The kit every drawn piece of furniture is made with: the piece's box in cells, its seeded detail, and the surfaces
 * and small things (a lit slab, boards, a neon strip, a cup, a plate) the pieces share. Light falls from the upper left.
 */

import type { ReactNode } from 'react';
import { INTERIOR_EXTRAS } from '../artPalette';
import { createMapArtRng, hashMapArtText, type MapArtRng } from '../mapArtRandom';
import type { InteriorPiece } from '../interiorScene';
import type { ArtMaterial } from '../village/villagePalette';
import type { InteriorLook } from './InteriorArtLayer';

export interface Box { h: number; w: number; x: number; y: number }

export interface PieceKit {
  across: boolean;
  /** One grid cell: the unit of every line and detail, so a big piece is not drawn coarser. */
  c: number;
  cloth: string;
  cx: number;
  cy: number;
  h: number;
  line: number;
  look: InteriorLook;
  pad: number;
  rng: MapArtRng;
  w: number;
  x: number;
  y: number;
}

/** The colour a piece's cloth (an awning, a blanket, a neon strip) is drawn in: the same every time. */
export function pieceCloth(look: InteriorLook, piece: InteriorPiece): string {
  return look.cloth[hashMapArtText(piece.id) % look.cloth.length]!;
}

export function pieceKit(look: InteriorLook, piece: InteriorPiece, cell: number): PieceKit {
  const { height: h, width: w, x, y } = piece;
  return {
    across: w >= h, c: cell, cloth: pieceCloth(look, piece), cx: x + w / 2, cy: y + h / 2, h, line: cell * 0.03, look,
    pad: cell * 0.08, rng: createMapArtRng(hashMapArtText(piece.id), 'interior-piece'), w, x, y,
  };
}

export const inner = (k: PieceKit, inset: number): Box => ({ h: k.h - inset * 2, w: k.w - inset * 2, x: k.x + inset, y: k.y + inset });

/** A lit, shaded and outlined surface: a table top, a counter, a chest lid. */
export function slab(k: PieceKit, material: ArtMaterial, box: Box = inner(k, k.pad), radius = k.c * 0.05): ReactNode {
  const { h, w, x, y } = box;
  const band = Math.min(h, w) * 0.14;
  return (
    <g>
      <rect fill={material.base} height={h} rx={radius} width={w} x={x} y={y} />
      <rect fill={material.light} height={band} opacity={0.6} rx={radius * 0.6} width={w - k.line * 2} x={x + k.line} y={y + k.line} />
      <rect fill={material.dark} height={band * 0.7} opacity={0.6} rx={radius * 0.6} width={w - k.line * 2} x={x + k.line} y={y + h - k.line - band * 0.7} />
      <rect fill="none" height={h} rx={radius} stroke={material.line} strokeWidth={k.line} width={w} x={x} y={y} />
    </g>
  );
}

/** The boards of a wooden surface, along its long side. */
export function boards(k: PieceKit, box: Box, material: ArtMaterial, width = k.c * 0.22): ReactNode {
  const across = box.w >= box.h;
  const count = Math.max(2, Math.round((across ? box.h : box.w) / width));
  return Array.from({ length: count - 1 }, (_, index) => {
    const t = (index + 1) / count;
    return across
      ? <path d={`M${box.x + k.line} ${box.y + box.h * t}H${box.x + box.w - k.line}`} key={index} opacity={0.55} stroke={material.dark} strokeWidth={k.line * 0.7} />
      : <path d={`M${box.x + box.w * t} ${box.y + k.line}V${box.y + box.h - k.line}`} key={index} opacity={0.55} stroke={material.dark} strokeWidth={k.line * 0.7} />;
  });
}

/**
 * The grain of a wooden surface: broken, gently wavy lines along its long side and now and then a knot, seeded by
 * the piece. The city's surfaces are metal and have none.
 */
export function grain(k: PieceKit, box: Box, material: ArtMaterial): ReactNode {
  if (k.look.neon) return null;
  const across = box.w >= box.h;
  const length = across ? box.w : box.h;
  const depth = across ? box.h : box.w;
  const at = (u: number, v: number) => (across ? `${(box.x + u).toFixed(1)} ${(box.y + v).toFixed(1)}` : `${(box.x + v).toFixed(1)} ${(box.y + u).toFixed(1)}`);
  const count = Math.max(2, Math.round(depth / (k.c * 0.06)));
  const lines: ReactNode[] = [];
  for (let index = 0; index < count; index += 1) {
    if (!k.rng.chance(0.7)) continue;
    const v = depth * ((index + k.rng.between(0.25, 0.75)) / count);
    const start = length * k.rng.between(0.02, 0.4);
    const end = length * k.rng.between(0.55, 0.98);
    const wave = k.c * k.rng.between(-0.03, 0.03);
    lines.push(<path d={`M${at(start, v)}Q${at((start + end) / 2, v + wave)} ${at(end, v)}`} fill="none" key={index} opacity={0.3} stroke={material.dark} strokeLinecap="round" strokeWidth={k.line * 0.45} />);
  }
  if (k.rng.chance(0.5)) {
    const u = length * k.rng.between(0.15, 0.85);
    const v = depth * k.rng.between(0.2, 0.8);
    const [kx, ky] = at(u, v).split(' ').map(Number) as [number, number];
    lines.push(
      <ellipse cx={kx} cy={ky} fill={material.dark} key="knot" opacity={0.45} rx={across ? k.c * 0.045 : k.c * 0.022} ry={across ? k.c * 0.022 : k.c * 0.045} stroke={material.line} strokeOpacity={0.4} strokeWidth={k.line * 0.3} />,
    );
  }
  return <g>{lines}</g>;
}

/** The faint rings cups have left on a tabletop or a counter. */
export function rings(k: PieceKit, box: Box, count: number): ReactNode {
  if (k.look.neon) return null;
  return Array.from({ length: count }, (_, index) => {
    if (!k.rng.chance(0.6)) return null;
    const r = k.c * k.rng.between(0.05, 0.07);
    return <circle cx={box.x + k.rng.between(r * 2, box.w - r * 2)} cy={box.y + k.rng.between(r * 2, box.h - r * 2)} fill="none" key={index} opacity={0.22} r={r} stroke={k.look.wood.line} strokeWidth={k.line * 0.4} />;
  });
}

/** A glow under a narrow bright line, the city's neon (cyber pack only). */
export function neon(k: PieceKit, d: string, color = k.cloth): ReactNode {
  if (!k.look.neon) return null;
  return (
    <g>
      <path d={d} fill="none" opacity={0.35} stroke={color} strokeLinecap="round" strokeWidth={k.c * 0.12} />
      <path d={d} fill="none" stroke={color} strokeLinecap="round" strokeWidth={k.c * 0.03} />
    </g>
  );
}

export function cup(k: PieceKit, x: number, y: number, key: number): ReactNode {
  const r = k.c * 0.075;
  return (
    <g key={key}>
      <circle cx={x + r * 0.15} cy={y + r * 0.2} fill={k.look.shadow} r={r} />
      <circle cx={x} cy={y} fill={k.look.metal.light} r={r} stroke={k.look.metal.line} strokeWidth={k.line * 0.6} />
      <circle cx={x} cy={y} fill={k.look.neon ? k.rng.pick(k.look.cloth) : k.look.drink} r={r * 0.62} />
      <path d={`M${x - r * 0.75} ${y - r * 0.1}a${r * 0.78} ${r * 0.78} 0 0 1 ${r * 0.6} ${-r * 0.6}`} fill="none" opacity={0.75} stroke={INTERIOR_EXTRAS.cream} strokeLinecap="round" strokeWidth={k.line * 0.35} />
    </g>
  );
}

export function plate(k: PieceKit, x: number, y: number, key: number): ReactNode {
  const r = k.c * 0.11;
  return (
    <g key={key}>
      <circle cx={x + r * 0.12} cy={y + r * 0.16} fill={k.look.shadow} r={r} />
      <circle cx={x} cy={y} fill={INTERIOR_EXTRAS.cream} r={r} stroke={k.look.stone.line} strokeWidth={k.line * 0.5} />
      <circle cx={x} cy={y} fill="none" opacity={0.35} r={r * 0.72} stroke={k.look.stone.base} strokeWidth={k.line * 0.4} />
      <circle cx={x + r * 0.15} cy={y - r * 0.1} fill={k.rng.pick(k.look.goods)} r={r * 0.42} />
    </g>
  );
}
