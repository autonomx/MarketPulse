/**
 * A site's pieces seen from above (docs/rpg/design/maps.md, "Sites' own maps"; roadmap §7 Q-67): trees, boulders,
 * rubble, columns, tents, a campfire, boats, a crane, a cart, a well and a statue, in an art pack's materials. Every
 * piece is the engine's object, drawn in the cells the engine gave it; its detail is seeded by the piece. Light falls
 * from the upper left.
 */

import type { ReactNode } from 'react';
import { INTERIOR_EXTRAS } from '../artPalette';
import { boards, inner, neon, slab, type PieceKit } from './pieceKit';

/** A canopy of overlapping leafy lobes: shaded below, lit toward the upper left. */
function tree(k: PieceKit): ReactNode {
  const leaf = k.look.foliage;
  const r = Math.min(k.w, k.h) * 0.46;
  const lobes = Array.from({ length: 6 }, (_, index) => {
    const angle = (index / 6) * Math.PI * 2 + k.rng.between(-0.3, 0.3);
    const reach = r * k.rng.between(0.4, 0.52);
    return { r: r * k.rng.between(0.46, 0.58), x: k.cx + Math.cos(angle) * reach, y: k.cy + Math.sin(angle) * reach };
  });
  return (
    <g>
      {lobes.map((lobe, index) => <circle cx={lobe.x} cy={lobe.y} fill={leaf.dark} key={`d${index}`} r={lobe.r} stroke={leaf.line} strokeWidth={k.line} />)}
      {lobes.map((lobe, index) => <circle cx={lobe.x - lobe.r * 0.12} cy={lobe.y - lobe.r * 0.12} fill={leaf.base} key={`b${index}`} r={lobe.r * 0.84} />)}
      <circle cx={k.cx - r * 0.08} cy={k.cy - r * 0.08} fill={leaf.base} r={r * 0.56} />
      {lobes.slice(0, 4).map((lobe, index) => (
        <circle cx={lobe.x - lobe.r * 0.32} cy={lobe.y - lobe.r * 0.32} fill={leaf.light} key={`l${index}`} opacity={0.7} r={lobe.r * 0.36} />
      ))}
      {neon(k, `M${k.cx - r * 0.5} ${k.cy + r * 0.85}h${r}`)}
    </g>
  );
}

/** A stone's outline: a seeded ring of points around the centre, within ``rx`` by ``ry``. */
function stoneOutline(k: PieceKit, cx: number, cy: number, rx: number, ry: number, corners = 8): string {
  const points = Array.from({ length: corners }, (_, index) => {
    const angle = (index / corners) * Math.PI * 2;
    const reach = k.rng.between(0.78, 1);
    return `${cx + Math.cos(angle) * rx * reach} ${cy + Math.sin(angle) * ry * reach}`;
  });
  return `M${points.join('L')}Z`;
}

function stone(k: PieceKit, cx: number, cy: number, rx: number, ry: number, key: number): ReactNode {
  const material = k.look.stone;
  return (
    <g key={key}>
      <path d={stoneOutline(k, cx, cy, rx, ry)} fill={material.base} stroke={material.line} strokeLinejoin="round" strokeWidth={k.line} />
      <path d={stoneOutline(k, cx - rx * 0.18, cy - ry * 0.2, rx * 0.55, ry * 0.5, 6)} fill={material.light} opacity={0.75} />
      <path d={`M${cx + rx * 0.2} ${cy + ry * 0.62}q${rx * 0.4} ${-ry * 0.1} ${rx * 0.55} ${-ry * 0.5}`} fill="none" opacity={0.7} stroke={material.dark} strokeLinecap="round" strokeWidth={k.line * 1.2} />
    </g>
  );
}

function boulder(k: PieceKit): ReactNode {
  return stone(k, k.cx, k.cy, k.w * 0.42, k.h * 0.4, 0);
}

/** Broken stones lying about: a few big ones and chips between them. */
function rubble(k: PieceKit): ReactNode {
  const count = Math.max(3, Math.round((k.w * k.h) / (k.c * k.c)) * 3);
  return (
    <g>
      {Array.from({ length: count }, (_, index) => {
        const size = k.c * k.rng.between(index < 2 ? 0.22 : 0.1, index < 2 ? 0.32 : 0.18);
        const x = k.x + k.pad + size + k.rng.between(0, Math.max(0, k.w - 2 * (k.pad + size)));
        const y = k.y + k.pad + size + k.rng.between(0, Math.max(0, k.h - 2 * (k.pad + size)));
        return stone(k, x, y, size, size * k.rng.between(0.7, 1), index);
      })}
    </g>
  );
}

/** A column on its square plinth, seen from above: its round top, cracked across when broken. */
function column(k: PieceKit): ReactNode {
  const material = k.look.stone;
  const side = Math.min(k.w, k.h) * 0.8;
  const r = side * 0.36;
  return (
    <g>
      {slab(k, material, { h: side, w: side, x: k.cx - side / 2, y: k.cy - side / 2 }, k.c * 0.03)}
      <circle cx={k.cx} cy={k.cy} fill={material.base} r={r} stroke={material.line} strokeWidth={k.line} />
      <circle cx={k.cx - r * 0.2} cy={k.cy - r * 0.2} fill={material.light} opacity={0.7} r={r * 0.55} />
      {[0.35, 0.7].map((t) => <circle cx={k.cx} cy={k.cy} fill="none" key={t} opacity={0.5} r={r * t} stroke={material.dark} strokeWidth={k.line * 0.6} />)}
      {k.rng.chance(0.5) ? <path d={`M${k.cx - r * 0.8} ${k.cy - r * 0.1}l${r * 0.5} ${r * 0.25}l${r * 0.4} ${-r * 0.2}l${r * 0.7} ${r * 0.3}`} fill="none" stroke={material.line} strokeWidth={k.line * 0.9} /> : null}
    </g>
  );
}

/** A ridge tent from above: two sloping sides of cloth, its ridge along its long side, the flap at its front. */
function tent(k: PieceKit): ReactNode {
  const body = inner(k, k.pad);
  const { h, w, x, y } = body;
  const across = w >= h;
  const ridge = across ? `M${x} ${y + h / 2}H${x + w}` : `M${x + w / 2} ${y}V${y + h}`;
  const lit = across ? `M${x} ${y}H${x + w}V${y + h / 2}H${x}Z` : `M${x} ${y}H${x + w / 2}V${y + h}H${x}Z`;
  const shaded = across ? `M${x} ${y + h / 2}H${x + w}V${y + h}H${x}Z` : `M${x + w / 2} ${y}H${x + w}V${y + h}H${x + w / 2}Z`;
  const flap = across
    ? `M${x + w * 0.42} ${y + h}L${x + w / 2} ${y + h / 2}L${x + w * 0.58} ${y + h}Z`
    : `M${x + w / 2} ${y + h}L${x + w * 0.3} ${y + h * 0.86}L${x + w * 0.7} ${y + h * 0.86}Z`;
  return (
    <g>
      <path d={lit} fill={k.cloth} />
      <path d={lit} fill={INTERIOR_EXTRAS.cream} opacity={0.25} />
      <path d={shaded} fill={k.cloth} />
      <path d={shaded} fill={k.look.shadow} opacity={0.35} />
      <path d={flap} fill={k.look.shadow} opacity={0.6} />
      <rect fill="none" height={h} rx={k.c * 0.04} stroke={k.look.wood.line} strokeWidth={k.line} width={w} x={x} y={y} />
      <path d={ridge} stroke={k.look.wood.dark} strokeLinecap="round" strokeWidth={k.line * 1.6} />
      {[[x, y], [x + w, y], [x, y + h], [x + w, y + h]].map(([px, py], index) => (
        <circle cx={px} cy={py} fill={k.look.wood.dark} key={index} r={k.c * 0.04} />
      ))}
    </g>
  );
}

/** Logs burning in a ring of stones. */
function campfire(k: PieceKit): ReactNode {
  const r = Math.min(k.w, k.h) * 0.4;
  const ring = 9;
  return (
    <g>
      <circle cx={k.cx} cy={k.cy} fill={k.look.shadow} opacity={0.5} r={r * 0.85} />
      {Array.from({ length: ring }, (_, index) => {
        const angle = (index / ring) * Math.PI * 2;
        return stone(k, k.cx + Math.cos(angle) * r * 0.82, k.cy + Math.sin(angle) * r * 0.82, r * 0.2, r * 0.17, index);
      })}
      <path d={`M${k.cx - r * 0.5} ${k.cy + r * 0.3}L${k.cx + r * 0.5} ${k.cy - r * 0.3}M${k.cx - r * 0.5} ${k.cy - r * 0.3}L${k.cx + r * 0.5} ${k.cy + r * 0.3}`} stroke={k.look.wood.dark} strokeLinecap="round" strokeWidth={r * 0.2} />
      <circle cx={k.cx} cy={k.cy} fill={k.look.flame} opacity={0.85} r={r * 0.4} />
      <circle cx={k.cx} cy={k.cy} fill={k.look.glow} r={r * 0.24} />
      <circle cx={k.cx} cy={k.cy} fill={INTERIOR_EXTRAS.cream} opacity={0.85} r={r * 0.08} />
    </g>
  );
}

/** A boat moored along its long side: a pointed hull, its deck, thwarts across it. */
function boat(k: PieceKit): ReactNode {
  const material = k.look.neon ? k.look.metal : k.look.wood;
  const body = inner(k, k.pad);
  const { h, w, x, y } = body;
  const across = w >= h;
  const hull = across
    ? `M${x} ${y + h / 2}Q${x + w * 0.12} ${y} ${x + w * 0.3} ${y}H${x + w * 0.85}Q${x + w} ${y} ${x + w} ${y + h / 2}Q${x + w} ${y + h} ${x + w * 0.85} ${y + h}H${x + w * 0.3}Q${x + w * 0.12} ${y + h} ${x} ${y + h / 2}Z`
    : `M${x + w / 2} ${y}Q${x + w} ${y + h * 0.12} ${x + w} ${y + h * 0.3}V${y + h * 0.85}Q${x + w} ${y + h} ${x + w / 2} ${y + h}Q${x} ${y + h} ${x} ${y + h * 0.85}V${y + h * 0.3}Q${x} ${y + h * 0.12} ${x + w / 2} ${y}Z`;
  const deck = inner({ ...k, h, w, x, y }, Math.min(w, h) * 0.16);
  const thwarts = Math.max(2, Math.round((across ? w : h) / (k.c * 0.9)));
  return (
    <g>
      <path d={hull} fill={material.dark} stroke={material.line} strokeLinejoin="round" strokeWidth={k.line * 1.2} />
      <path d={hull} fill={material.base} transform={`translate(${-k.c * 0.03} ${-k.c * 0.03})`} />
      <rect fill={material.light} height={deck.h} opacity={0.55} rx={Math.min(deck.w, deck.h) * 0.4} width={deck.w} x={deck.x} y={deck.y} />
      {boards(k, deck, material, k.c * 0.16)}
      {Array.from({ length: thwarts }, (_, index) => {
        const t = (index + 1) / (thwarts + 1);
        return across
          ? <path d={`M${x + w * t} ${deck.y}V${deck.y + deck.h}`} key={index} stroke={material.dark} strokeWidth={k.c * 0.07} />
          : <path d={`M${deck.x} ${y + h * t}H${deck.x + deck.w}`} key={index} stroke={material.dark} strokeWidth={k.c * 0.07} />;
      })}
      {neon(k, across ? `M${x + w * 0.3} ${y + k.line * 2}H${x + w * 0.85}` : `M${x + k.line * 2} ${y + h * 0.3}V${y + h * 0.85}`)}
    </g>
  );
}

/** A dockside crane: its turntable on a braced base, the jib out over the water, a hook on its line. */
function crane(k: PieceKit): ReactNode {
  const metal = k.look.metal;
  const body = inner(k, k.pad);
  const base = { h: body.h * 0.5, w: body.w * 0.5, x: k.cx - body.w * 0.25, y: k.cy - body.h * 0.05 };
  const hub = { x: k.cx, y: base.y + base.h / 2 };
  const tip = { x: body.x + body.w * 0.92, y: body.y + body.h * 0.06 };
  return (
    <g>
      {slab(k, metal, base, k.c * 0.04)}
      <path d={`M${base.x} ${base.y}L${base.x + base.w} ${base.y + base.h}M${base.x + base.w} ${base.y}L${base.x} ${base.y + base.h}`} opacity={0.6} stroke={metal.dark} strokeWidth={k.line} />
      <rect fill={k.look.wood.dark} height={k.c * 0.3} rx={k.c * 0.04} stroke={metal.line} strokeWidth={k.line} transform={`rotate(-40 ${hub.x} ${hub.y})`} width={k.c * 0.42} x={hub.x - k.c * 0.62} y={hub.y - k.c * 0.15} />
      <path d={`M${hub.x} ${hub.y}L${tip.x} ${tip.y}`} stroke={metal.line} strokeLinecap="round" strokeWidth={k.c * 0.2} />
      <path d={`M${hub.x} ${hub.y}L${tip.x} ${tip.y}`} stroke={metal.base} strokeLinecap="round" strokeWidth={k.c * 0.13} />
      <path d={`M${hub.x} ${hub.y}L${tip.x} ${tip.y}`} stroke={metal.light} strokeDasharray={`${k.c * 0.08} ${k.c * 0.08}`} strokeWidth={k.c * 0.04} />
      <circle cx={hub.x} cy={hub.y} fill={metal.dark} r={k.c * 0.2} stroke={metal.line} strokeWidth={k.line} />
      <circle cx={hub.x - k.c * 0.05} cy={hub.y - k.c * 0.05} fill={metal.light} opacity={0.6} r={k.c * 0.08} />
      <circle cx={tip.x} cy={tip.y + k.c * 0.25} fill="none" r={k.c * 0.07} stroke={metal.line} strokeWidth={k.line * 1.2} />
      {neon(k, `M${base.x} ${base.y + base.h}h${base.w}`)}
    </g>
  );
}

/** A cart: its boarded bed, a wheel at each side, its shafts forward. */
function cart(k: PieceKit): ReactNode {
  const material = k.look.neon ? k.look.metal : k.look.wood;
  const body = inner(k, k.pad);
  const across = body.w >= body.h;
  const bed = across
    ? { h: body.h * 0.7, w: body.w * 0.78, x: body.x, y: body.y + body.h * 0.15 }
    : { h: body.h * 0.78, w: body.w * 0.7, x: body.x + body.w * 0.15, y: body.y };
  const wheel = k.c * 0.12;
  const wheels = across
    ? [[bed.x + bed.w * 0.5 - wheel * 1.5, bed.y - wheel * 0.6], [bed.x + bed.w * 0.5 - wheel * 1.5, bed.y + bed.h - wheel * 0.4]]
    : [[bed.x - wheel * 0.6, bed.y + bed.h * 0.5 - wheel * 1.5], [bed.x + bed.w - wheel * 0.4, bed.y + bed.h * 0.5 - wheel * 1.5]];
  const shafts = across
    ? `M${bed.x + bed.w} ${bed.y + bed.h * 0.2}H${body.x + body.w}M${bed.x + bed.w} ${bed.y + bed.h * 0.8}H${body.x + body.w}`
    : `M${bed.x + bed.w * 0.2} ${bed.y + bed.h}V${body.y + body.h}M${bed.x + bed.w * 0.8} ${bed.y + bed.h}V${body.y + body.h}`;
  return (
    <g>
      {wheels.map(([wx, wy], index) => (
        <rect fill={k.look.metal.dark} height={across ? wheel : wheel * 3} key={index} rx={wheel * 0.3} stroke={k.look.metal.line} strokeWidth={k.line} width={across ? wheel * 3 : wheel} x={wx} y={wy} />
      ))}
      <path d={shafts} stroke={material.dark} strokeLinecap="round" strokeWidth={k.c * 0.06} />
      {slab(k, material, bed, k.c * 0.04)}
      {boards(k, inner({ ...k, ...bed }, k.c * 0.05), material, k.c * 0.14)}
      {k.rng.chance(0.6) ? <rect fill={k.rng.pick(k.look.crates).base} height={bed.h * 0.5} rx={k.c * 0.03} stroke={k.look.wood.line} strokeWidth={k.line * 0.7} width={bed.w * 0.4} x={bed.x + bed.w * 0.12} y={bed.y + bed.h * 0.25} /> : null}
    </g>
  );
}

/** A well: its stone ring round dark water, a beam across it. */
function well(k: PieceKit): ReactNode {
  const r = Math.min(k.w, k.h) * 0.42;
  const material = k.look.stone;
  return (
    <g>
      <circle cx={k.cx} cy={k.cy} fill={material.base} r={r} stroke={material.line} strokeWidth={k.line} />
      <circle cx={k.cx - r * 0.06} cy={k.cy - r * 0.06} fill="none" opacity={0.7} r={r * 0.86} stroke={material.light} strokeWidth={k.line * 1.4} />
      <circle cx={k.cx} cy={k.cy} fill={k.look.water} r={r * 0.62} stroke={material.dark} strokeWidth={k.line} />
      <circle cx={k.cx + r * 0.1} cy={k.cy + r * 0.1} fill={k.look.shadow} opacity={0.4} r={r * 0.42} />
      <rect fill={k.look.wood.base} height={r * 0.22} rx={r * 0.05} stroke={k.look.wood.line} strokeWidth={k.line} width={r * 2.2} x={k.cx - r * 1.1} y={k.cy - r * 0.11} />
      <circle cx={k.cx} cy={k.cy} fill={k.look.wood.dark} r={r * 0.14} />
    </g>
  );
}

/** A statue on its plinth, seen from above: its head and shoulders over its pedestal. */
function statue(k: PieceKit): ReactNode {
  const material = k.look.stone;
  const side = Math.min(k.w, k.h) * 0.84;
  const s = side / 2;
  return (
    <g>
      {slab(k, material, { h: side, w: side, x: k.cx - s, y: k.cy - s }, k.c * 0.03)}
      <ellipse cx={k.cx} cy={k.cy + s * 0.12} fill={material.dark} rx={s * 0.62} ry={s * 0.34} stroke={material.line} strokeWidth={k.line} />
      <ellipse cx={k.cx - s * 0.05} cy={k.cy + s * 0.06} fill={material.base} rx={s * 0.55} ry={s * 0.28} />
      <circle cx={k.cx} cy={k.cy - s * 0.1} fill={material.base} r={s * 0.3} stroke={material.line} strokeWidth={k.line} />
      <circle cx={k.cx - s * 0.1} cy={k.cy - s * 0.2} fill={material.light} opacity={0.8} r={s * 0.14} />
      {neon(k, `M${k.cx - s} ${k.cy + s}h${side}`)}
    </g>
  );
}

/** The pieces that are round from above: their shadow is too. */
export const ROUND_PIECES: ReadonlySet<string> = new Set(['barrel', 'boulder', 'campfire', 'candles', 'column', 'statue', 'tree', 'well']);
/** Pieces whose drawing does not fill their cells (a crane's post, a hanging banner, an anvil on its stump, loose
 * rubble): no shadow is set at the foot of their whole box. */
export const OPEN_PIECES: ReadonlySet<string> = new Set(['anvil', 'banner', 'crane', 'rubble']);

export const OUTDOOR_DRAW: Record<string, (k: PieceKit) => ReactNode> = {
  boat, boulder, campfire, cart, column, crane, rubble, statue, tent, tree, well,
};
