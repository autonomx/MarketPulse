/**
 * A drawn interior's furniture seen from above, in an art pack's materials. Every piece is the engine's object, drawn
 * in the cells the engine gave it; what lies on it (cups, books, fruit) is the picture's detail, seeded by the piece.
 * Light falls from the upper left: a slab is lit along its top and shaded along its bottom.
 */

import type { ReactNode } from 'react';
import { INTERIOR_EXTRAS } from '../artPalette';
import type { InteriorPiece } from '../interiorScene';
import type { InteriorLook } from './InteriorArtLayer';
import { DrawnPieceArt } from './drawnPieces';
import { OUTDOOR_DRAW } from './outdoorPieces';
import { boards, cup, grain, inner, neon, pieceKit, plate, rings, slab, type PieceKit } from './pieceKit';

type Facing = 'down' | 'left' | 'right' | 'up';

/** A chair with its back away from the table it faces. */
function chair(k: PieceKit, px: number, py: number, facing: Facing, key: number): ReactNode {
  const s = k.c * 0.26;
  const back = s * 0.3;
  const material = k.look.wood;
  const backBox = {
    down: { h: back, w: s, x: px - s / 2, y: py - s / 2 - back * 0.4 },
    left: { h: s, w: back, x: px + s / 2 - back * 0.6, y: py - s / 2 },
    right: { h: s, w: back, x: px - s / 2 - back * 0.4, y: py - s / 2 },
    up: { h: back, w: s, x: px - s / 2, y: py + s / 2 - back * 0.6 },
  }[facing];
  return (
    <g key={key}>
      <rect fill={material.base} height={s} rx={s * 0.18} stroke={material.line} strokeWidth={k.line * 0.7} width={s} x={px - s / 2} y={py - s / 2} />
      <path d={`M${px - s * 0.36} ${py + s * 0.2}V${py - s * 0.36}H${px + s * 0.2}`} fill="none" opacity={0.55} stroke={material.light} strokeLinecap="round" strokeWidth={k.line * 0.6} />
      <rect fill={material.dark} height={backBox.h} rx={back * 0.4} stroke={material.line} strokeWidth={k.line * 0.6} width={backBox.w} x={backBox.x} y={backBox.y} />
    </g>
  );
}

function table(k: PieceKit, kind: string): ReactNode {
  const { across, c, h, w, x, y } = k;
  const top = inner(k, c * 0.2);
  const seats: [number, number, Facing][] = [];
  if (kind === 'desk') {
    seats.push(across ? [k.cx, y + h - c * 0.12, 'up'] : [x + w - c * 0.12, k.cy, 'left']);
  } else {
    const count = Math.max(1, Math.round((across ? w : h) / (c * 0.75)));
    for (let index = 0; index < count; index += 1) {
      const t = (index + 0.5) / count;
      if (across) seats.push([x + w * t, y + c * 0.12, 'down'], [x + w * t, y + h - c * 0.12, 'up']);
      else seats.push([x + c * 0.12, y + h * t, 'right'], [x + w - c * 0.12, y + h * t, 'left']);
    }
  }
  const things = kind === 'desk' ? null : seats.map(([sx, sy], index) => {
    const tx = across ? sx : sx + (sx < k.cx ? c * 0.24 : -c * 0.24);
    const ty = across ? sy + (sy < k.cy ? c * 0.24 : -c * 0.24) : sy;
    if (!k.rng.chance(0.75)) return null;
    return k.rng.chance(0.5) ? cup(k, tx + k.rng.between(-c * 0.05, c * 0.05), ty, index) : plate(k, tx, ty, index);
  });
  return (
    <g>
      {seats.map(([sx, sy, facing], index) => chair(k, sx, sy, facing, index))}
      {slab(k, k.look.wood, top)}
      {k.look.neon
        ? <rect fill="none" height={top.h - c * 0.12} opacity={0.6} rx={c * 0.03} stroke={k.cloth} strokeWidth={k.line * 0.6} width={top.w - c * 0.12} x={top.x + c * 0.06} y={top.y + c * 0.06} />
        : boards(k, top, k.look.wood)}
      {grain(k, top, k.look.wood)}
      {rings(k, top, 3)}
      {things}
      {kind === 'long_table' ? <Candle k={k} x={k.cx} y={k.cy} /> : null}
      {kind === 'desk' ? (
        <g>
          <rect fill={INTERIOR_EXTRAS.paper} height={c * 0.24} stroke={k.look.stone.line} strokeWidth={k.line * 0.4} transform={`rotate(-8 ${k.cx} ${k.cy})`} width={c * 0.3} x={k.cx - c * 0.26} y={k.cy - c * 0.14} />
          <rect fill={k.cloth} height={c * 0.2} rx={c * 0.02} width={c * 0.26} x={k.cx + c * 0.12} y={k.cy - c * 0.12} />
          <circle cx={k.cx + c * 0.05} cy={k.cy + c * 0.12} fill={k.look.stone.line} r={c * 0.04} />
        </g>
      ) : null}
    </g>
  );
}

function Candle({ k, x, y }: { k: PieceKit; x: number; y: number }) {
  const r = k.c * 0.05;
  return (
    <g>
      <circle cx={x} cy={y} fill={k.look.glow} opacity={0.35} r={r * 3} />
      <circle cx={x} cy={y} fill={INTERIOR_EXTRAS.cream} r={r} stroke={k.look.wood.line} strokeWidth={k.line * 0.4} />
      <circle cx={x} cy={y} fill={k.look.glow} r={r * 0.45} />
    </g>
  );
}

function counter(k: PieceKit): ReactNode {
  const { across, c } = k;
  const top = inner(k, k.pad);
  const count = Math.max(2, Math.round((across ? top.w : top.h) / (c * 0.24)));
  const bottles = Array.from({ length: count }, (_, index) => {
    if (!k.rng.chance(0.6)) return null;
    const t = (index + 0.5) / count;
    const bx = across ? top.x + top.w * t : top.x + top.w * 0.3;
    const by = across ? top.y + top.h * 0.3 : top.y + top.h * t;
    const r = c * k.rng.between(0.05, 0.075);
    return (
      <g key={index}>
        <circle cx={bx} cy={by} fill={k.rng.pick(k.look.glass)} r={r} stroke={k.look.wood.line} strokeWidth={k.line * 0.4} />
        <circle cx={bx - r * 0.3} cy={by - r * 0.3} fill={INTERIOR_EXTRAS.cream} opacity={0.7} r={r * 0.3} />
      </g>
    );
  });
  const front = across ? `M${top.x} ${top.y + top.h}H${top.x + top.w}` : `M${top.x + top.w} ${top.y}V${top.y + top.h}`;
  return (
    <g>
      {slab(k, k.look.wood, top, c * 0.06)}
      {k.look.neon ? null : boards(k, top, k.look.wood)}
      {grain(k, top, k.look.wood)}
      {rings(k, top, 4)}
      {bottles}
      {k.rng.chance(0.8) ? cup(k, across ? top.x + top.w * 0.7 : top.x + top.w * 0.7, across ? top.y + top.h * 0.7 : top.y + top.h * 0.6, 99) : null}
      {neon(k, front)}
    </g>
  );
}

function bench(k: PieceKit, kind: string): ReactNode {
  const { across, c } = k;
  const seat = inner(k, k.pad);
  const back = kind === 'pew'
    ? (across ? { h: c * 0.14, w: seat.w, x: seat.x, y: seat.y + seat.h - c * 0.14 } : { h: seat.h, w: c * 0.14, x: seat.x + seat.w - c * 0.14, y: seat.y })
    : null;
  return (
    <g>
      {slab(k, k.look.wood, seat, c * 0.04)}
      {boards(k, seat, k.look.wood, c * 0.18)}
      {grain(k, seat, k.look.wood)}
      {back ? slab(k, { ...k.look.wood, base: k.look.wood.dark }, back, c * 0.03) : null}
    </g>
  );
}

/** A shelf or bookcase: its frame, and the books or jars along it, seeded. */
function shelf(k: PieceKit, kind: string): ReactNode {
  const { across, c } = k;
  const frame = inner(k, k.pad);
  const well = inner(k, k.pad + c * 0.06);
  const length = across ? well.w : well.h;
  const depth = across ? well.h : well.w;
  const items: ReactNode[] = [];
  let at = 0;
  while (at < length - c * 0.04) {
    const size = kind === 'bookcase' ? c * k.rng.between(0.04, 0.09) : c * k.rng.between(0.08, 0.16);
    const reach = depth * k.rng.between(0.55, 0.92);
    const color = kind === 'bookcase' ? k.rng.pick(k.look.cloth) : k.rng.pick([...k.look.glass, k.look.wood.light, k.look.straw.base]);
    const span = Math.min(size, length - at);
    if (kind !== 'bookcase' && k.rng.chance(0.5)) {
      const r = Math.min(span, depth) * 0.42;
      items.push(<circle cx={across ? well.x + at + span / 2 : well.x + depth / 2} cy={across ? well.y + depth / 2 : well.y + at + span / 2} fill={color} key={items.length} r={r} stroke={k.look.wood.line} strokeWidth={k.line * 0.4} />);
    } else if (k.rng.chance(0.92)) {
      items.push(across
        ? <rect fill={color} height={reach} key={items.length} stroke={k.look.wood.line} strokeWidth={k.line * 0.35} width={span} x={well.x + at} y={well.y} />
        : <rect fill={color} height={span} key={items.length} stroke={k.look.wood.line} strokeWidth={k.line * 0.35} width={reach} x={well.x} y={well.y + at} />);
    }
    at += span + c * 0.008;
  }
  return (
    <g>
      {slab(k, k.look.wood, frame, c * 0.03)}
      <rect fill={k.look.wood.dark} height={well.h} width={well.w} x={well.x} y={well.y} />
      {items}
    </g>
  );
}

function cabinet(k: PieceKit): ReactNode {
  const { across, c, cx, cy } = k;
  const body = inner(k, k.pad);
  const seam = across ? `M${cx} ${body.y + k.line}V${body.y + body.h - k.line}` : `M${body.x + k.line} ${cy}H${body.x + body.w - k.line}`;
  const knob = (dx: number, dy: number) => <circle cx={cx + dx} cy={cy + dy} fill={k.look.metal.light} r={c * 0.03} stroke={k.look.metal.line} strokeWidth={k.line * 0.4} />;
  return (
    <g>
      {slab(k, k.look.wood, body)}
      <path d={seam} stroke={k.look.wood.line} strokeWidth={k.line} />
      {across ? <>{knob(-c * 0.07, 0)}{knob(c * 0.07, 0)}</> : <>{knob(0, -c * 0.07)}{knob(0, c * 0.07)}</>}
      {k.look.neon ? null : <path d={`M${cx - c * 0.06} ${body.y + c * 0.12}h${c * 0.12}M${cx} ${body.y + c * 0.06}v${c * 0.12}`} stroke={INTERIOR_EXTRAS.cross} strokeWidth={c * 0.035} />}
    </g>
  );
}

/** Crates stacked in the piece's cells: one to a cell, each a little askew. */
function crates(k: PieceKit): ReactNode {
  const { c } = k;
  const columns = Math.max(1, Math.round(k.w / c));
  const rows = Math.max(1, Math.round(k.h / c));
  const out: ReactNode[] = [];
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const material = k.rng.pick(k.look.crates);
      const s = c * k.rng.between(0.7, 0.8);
      const ox = k.x + c * (column + 0.5) + k.rng.between(-c * 0.04, c * 0.04);
      const oy = k.y + c * (row + 0.5) + k.rng.between(-c * 0.04, c * 0.04);
      const box = { h: s, w: s, x: ox - s / 2, y: oy - s / 2 };
      const rim = s * 0.12;
      out.push(
        <g key={out.length} transform={`rotate(${k.rng.between(-7, 7)} ${ox} ${oy})`}>
          {slab(k, material, box, c * 0.015)}
          {grain(k, box, material)}
          <rect fill="none" height={s - rim} stroke={material.dark} strokeWidth={rim} width={s - rim} x={box.x + rim / 2} y={box.y + rim / 2} />
          <path d={`M${box.x + rim} ${box.y + s * 0.4}H${box.x + s - rim}M${box.x + rim} ${box.y + s * 0.62}H${box.x + s - rim}`} opacity={0.6} stroke={material.line} strokeWidth={k.line * 0.6} />
          <path d={`M${box.x + rim} ${box.y + s - rim}L${box.x + s - rim} ${box.y + rim}`} stroke={material.dark} strokeLinecap="round" strokeWidth={rim * 0.8} />
          {[[rim / 2, rim / 2], [s - rim / 2, rim / 2], [rim / 2, s - rim / 2], [s - rim / 2, s - rim / 2]].map(([dx, dy], index) => (
            <circle cx={box.x + dx!} cy={box.y + dy!} fill={k.look.metal.light} key={index} r={rim * 0.22} />
          ))}
        </g>,
      );
    }
  }
  return <g>{out}</g>;
}

function chest(k: PieceKit): ReactNode {
  const { across, c, cx, cy } = k;
  const body = inner(k, k.pad * 1.6);
  const band = (t: number, key: number) => across
    ? <rect fill={k.look.metal.base} height={body.h} key={key} stroke={k.look.metal.line} strokeWidth={k.line * 0.4} width={c * 0.06} x={body.x + body.w * t - c * 0.03} y={body.y} />
    : <rect fill={k.look.metal.base} height={c * 0.06} key={key} stroke={k.look.metal.line} strokeWidth={k.line * 0.4} width={body.w} x={body.x} y={body.y + body.h * t - c * 0.03} />;
  return (
    <g>
      {slab(k, k.look.wood, body, c * 0.04)}
      {grain(k, body, k.look.wood)}
      {band(0.22, 0)}
      {band(0.78, 1)}
      <rect fill={k.look.straw.light} height={c * 0.1} rx={c * 0.02} stroke={k.look.metal.line} strokeWidth={k.line * 0.5} width={c * 0.09} x={cx - c * 0.045} y={across ? body.y + body.h - c * 0.12 : cy - c * 0.05} />
    </g>
  );
}

/** A market stall: a counter of baskets under a striped awning with a scalloped edge. */
function stall(k: PieceKit): ReactNode {
  const { c } = k;
  const body = inner(k, k.pad);
  const awning = body.h * 0.42;
  const goodsTop = body.y + awning + c * 0.05;
  const goodsHeight = body.y + body.h - goodsTop - c * 0.05;
  const baskets = Math.max(2, Math.round(body.w / (c * 0.55)));
  const stripes = Math.max(4, Math.round(body.w / (c * 0.3)));
  const sw = body.w / stripes;
  const scallop = sw * 0.38;
  const edge = body.y + awning;
  const colors = [k.cloth, k.look.awningAlt];
  return (
    <g>
      {slab(k, k.look.wood, body, c * 0.04)}
      {Array.from({ length: baskets }, (_, index) => {
        const bx = body.x + body.w * (index + 0.5) / baskets;
        const by = goodsTop + goodsHeight / 2;
        const r = Math.min(body.w / baskets, goodsHeight) * 0.42;
        const fruit = k.rng.pick(k.look.goods);
        return (
          <g key={index}>
            <circle cx={bx} cy={by} fill={k.look.straw.dark} r={r} stroke={k.look.wood.line} strokeWidth={k.line * 0.6} />
            <circle cx={bx} cy={by} fill="none" r={r * 0.8} stroke={k.look.straw.base} strokeDasharray={`${r * 0.12} ${r * 0.08}`} strokeWidth={r * 0.12} />
            {Array.from({ length: 7 }, (__, item) => {
              const angle = item * 2.4 + k.rng.between(0, 0.6);
              const far = item === 0 ? 0 : r * k.rng.between(0.3, 0.55);
              const fx = bx + Math.cos(angle) * far;
              const fy = by + Math.sin(angle) * far;
              return (
                <g key={item}>
                  <circle cx={fx} cy={fy} fill={fruit} r={r * 0.26} stroke={k.look.wood.line} strokeOpacity={0.5} strokeWidth={k.line * 0.3} />
                  <circle cx={fx - r * 0.08} cy={fy - r * 0.08} fill={INTERIOR_EXTRAS.cream} opacity={0.55} r={r * 0.07} />
                </g>
              );
            })}
          </g>
        );
      })}
      <path d={`M${body.x - c * 0.04} ${body.y - c * 0.02}h${body.w + c * 0.08}V${edge + scallop * 1.6}H${body.x - c * 0.04}Z`} fill={k.look.shadow} opacity={0.35} transform={`translate(${c * 0.03} ${c * 0.05})`} />
      {Array.from({ length: stripes }, (_, index) => {
        const sx = body.x - c * 0.04 + index * (sw + c * 0.08 / stripes);
        const width = sw + c * 0.08 / stripes;
        return (
          <path
            d={`M${sx} ${body.y - c * 0.02}H${sx + width}V${edge}A${width / 2} ${scallop} 0 0 1 ${sx} ${edge}Z`}
            fill={colors[index % 2]}
            key={index}
            stroke={k.look.wood.line}
            strokeWidth={k.line * 0.5}
          />
        );
      })}
      <rect fill={INTERIOR_EXTRAS.cream} height={c * 0.03} opacity={0.35} width={body.w + c * 0.08} x={body.x - c * 0.04} y={body.y + c * 0.02} />
      {neon(k, `M${body.x} ${edge + scallop}H${body.x + body.w}`)}
    </g>
  );
}

/** A horse's stall: straw on the floor inside wooden partitions, and a bucket. */
function stallBox(k: PieceKit): ReactNode {
  const { c } = k;
  const floor = inner(k, k.pad);
  const strands = Array.from({ length: Math.round((floor.w * floor.h) / (c * c) * 14) }, (_, index) => {
    const sx = floor.x + k.rng.between(0, floor.w);
    const sy = floor.y + k.rng.between(0, floor.h);
    const angle = k.rng.between(0, Math.PI);
    const length = c * 0.08;
    return <path d={`M${sx} ${sy}l${Math.cos(angle) * length} ${Math.sin(angle) * length}`} key={index} stroke={k.rng.chance(0.5) ? k.look.straw.dark : k.look.straw.light} strokeLinecap="round" strokeWidth={k.line * 0.7} />;
  });
  return (
    <g>
      <rect fill={k.look.straw.base} height={floor.h} width={floor.w} x={floor.x} y={floor.y} />
      <rect fill={k.look.shadow} height={floor.h} opacity={0.25} width={floor.w} x={floor.x} y={floor.y} />
      {strands}
      <path d={`M${floor.x} ${floor.y + floor.h}V${floor.y}H${floor.x + floor.w}V${floor.y + floor.h}`} fill="none" stroke={k.look.wood.line} strokeLinejoin="round" strokeWidth={c * 0.2} />
      <path d={`M${floor.x} ${floor.y + floor.h}V${floor.y}H${floor.x + floor.w}V${floor.y + floor.h}`} fill="none" stroke={k.look.wood.base} strokeLinejoin="round" strokeWidth={c * 0.14} />
      <path d={`M${floor.x} ${floor.y + floor.h}V${floor.y}H${floor.x + floor.w}V${floor.y + floor.h}`} fill="none" stroke={k.look.wood.light} strokeLinejoin="round" strokeWidth={c * 0.03} transform={`translate(${-c * 0.03} ${-c * 0.03})`} />
      <rect fill={k.look.wood.dark} height={c * 0.24} rx={c * 0.04} stroke={k.look.wood.line} strokeWidth={k.line * 0.6} width={floor.w * 0.4} x={floor.x + floor.w * 0.3} y={floor.y + c * 0.06} />
      <circle cx={floor.x + floor.w - c * 0.25} cy={floor.y + c * 0.25} fill={k.look.wood.dark} r={c * 0.11} stroke={k.look.metal.dark} strokeWidth={k.line} />
      <circle cx={floor.x + floor.w - c * 0.25} cy={floor.y + c * 0.25} fill={k.look.water} r={c * 0.07} />
    </g>
  );
}

function bed(k: PieceKit): ReactNode {
  const { c } = k;
  const frame = inner(k, k.pad);
  const mattress = { h: frame.h - c * 0.1, w: frame.w - c * 0.1, x: frame.x + c * 0.05, y: frame.y + c * 0.05 };
  const pillow = Math.min(mattress.h * 0.2, c * 0.3);
  const blanketTop = mattress.y + pillow + c * 0.1;
  return (
    <g>
      {slab(k, k.look.wood, frame, c * 0.05)}
      <rect fill={INTERIOR_EXTRAS.linen} height={mattress.h} rx={c * 0.04} width={mattress.w} x={mattress.x} y={mattress.y} />
      <rect fill={INTERIOR_EXTRAS.cream} height={pillow} rx={pillow * 0.4} stroke={k.look.stone.line} strokeWidth={k.line * 0.4} width={mattress.w - c * 0.12} x={mattress.x + c * 0.06} y={mattress.y + c * 0.04} />
      <rect fill={k.cloth} height={mattress.y + mattress.h - blanketTop} rx={c * 0.04} width={mattress.w} x={mattress.x} y={blanketTop} />
      <rect fill={INTERIOR_EXTRAS.linen} height={c * 0.07} opacity={0.85} width={mattress.w} x={mattress.x} y={blanketTop} />
      <path d={`M${mattress.x + mattress.w * 0.3} ${blanketTop + c * 0.2}q${mattress.w * 0.2} ${c * 0.1} ${mattress.w * 0.4} 0`} fill="none" opacity={0.35} stroke={k.look.wood.line} strokeWidth={k.line * 0.6} />
    </g>
  );
}

function throne(k: PieceKit): ReactNode {
  const { c } = k;
  const seat = inner(k, k.pad);
  const back = { h: seat.h * 0.34, w: seat.w, x: seat.x, y: seat.y };
  return (
    <g>
      {slab(k, k.look.wood, seat, c * 0.06)}
      <rect fill={k.cloth} height={seat.h * 0.5} rx={c * 0.06} width={seat.w * 0.62} x={k.cx - seat.w * 0.31} y={seat.y + seat.h * 0.38} />
      {slab(k, { ...k.look.wood, base: k.look.wood.dark }, back, c * 0.05)}
      <path d={`M${back.x + c * 0.06} ${back.y + back.h * 0.5}H${back.x + back.w - c * 0.06}`} stroke={k.look.straw.light} strokeWidth={k.line * 1.2} />
      <circle cx={k.cx} cy={back.y + back.h * 0.5} fill={k.look.straw.light} r={c * 0.07} stroke={k.look.wood.line} strokeWidth={k.line * 0.5} />
    </g>
  );
}

/** A barrel from above: the staves' joints around its bulge, two iron hoops with their rivets, and a planked lid. */
function barrel(k: PieceKit): ReactNode {
  const r = Math.min(k.w, k.h) * 0.4;
  const lid = r * 0.72;
  const { cx, cy } = k;
  const around = (count: number, draw: (angle: number, index: number) => ReactNode) => Array.from({ length: count }, (_, index) => draw((index / count) * Math.PI * 2, index));
  const joints = around(14, (angle, index) => (
    <path d={`M${cx + Math.cos(angle) * lid} ${cy + Math.sin(angle) * lid}L${cx + Math.cos(angle) * r * 0.97} ${cy + Math.sin(angle) * r * 0.97}`} key={index} opacity={0.5} stroke={k.look.wood.line} strokeWidth={k.line * 0.45} />
  ));
  const rivets = around(6, (angle, index) => <circle cx={cx + Math.cos(angle + 0.3) * r * 0.86} cy={cy + Math.sin(angle + 0.3) * r * 0.86} fill={k.look.metal.light} key={index} r={k.line * 0.6} />);
  const planks = [-0.5, 0, 0.5].map((t, index) => {
    const dx = t * lid;
    const half = Math.sqrt(lid * lid - dx * dx);
    return <path d={`M${cx + dx} ${cy - half}V${cy + half}`} key={index} opacity={0.6} stroke={k.look.wood.dark} strokeWidth={k.line * 0.6} />;
  });
  return (
    <g>
      <circle cx={cx} cy={cy} fill={k.look.wood.base} r={r} stroke={k.look.wood.line} strokeWidth={k.line} />
      <circle cx={cx + r * 0.08} cy={cy + r * 0.1} fill="none" opacity={0.35} r={r * 0.82} stroke={k.look.wood.dark} strokeWidth={r * 0.2} />
      {joints}
      <circle cx={cx} cy={cy} fill="none" r={r * 0.86} stroke={k.look.metal.dark} strokeWidth={k.line * 1.5} />
      <path d={`M${cx - r * 0.86} ${cy}a${r * 0.86} ${r * 0.86} 0 0 1 ${r * 0.86} ${-r * 0.86}`} fill="none" opacity={0.7} stroke={k.look.metal.light} strokeWidth={k.line * 0.5} />
      {rivets}
      <circle cx={cx} cy={cy} fill={k.look.wood.light} r={lid} />
      {grain(k, { h: lid * 1.4, w: lid * 1.4, x: cx - lid * 0.7, y: cy - lid * 0.7 }, k.look.wood)}
      {planks}
      <circle cx={cx} cy={cy} fill="none" r={lid} stroke={k.look.metal.base} strokeWidth={k.line} />
      <circle cx={k.cx + lid * 0.4} cy={k.cy + lid * 0.1} fill={k.look.wood.dark} r={r * 0.07} />
      <path d={`M${k.cx - r * 0.7} ${k.cy - r * 0.3}a${r * 0.75} ${r * 0.75} 0 0 1 ${r * 0.45} ${-r * 0.4}`} fill="none" opacity={0.6} stroke={INTERIOR_EXTRAS.cream} strokeLinecap="round" strokeWidth={k.line} />
    </g>
  );
}

function candles(k: PieceKit): ReactNode {
  const r = Math.min(k.w, k.h) * 0.32;
  return (
    <g>
      <circle cx={k.cx} cy={k.cy} fill={k.look.metal.dark} r={r} stroke={k.look.metal.line} strokeWidth={k.line} />
      <circle cx={k.cx} cy={k.cy} fill="none" r={r * 0.6} stroke={k.look.metal.base} strokeWidth={k.line * 0.6} />
      {[[-0.45, -0.25], [0.42, -0.2], [0, 0.45]].map(([dx, dy], index) => <Candle k={k} key={index} x={k.cx + dx! * r} y={k.cy + dy! * r} />)}
    </g>
  );
}

/** A fire in its stone or iron hearth: logs, flames and embers. */
function fire(k: PieceKit, kind: string): ReactNode {
  const { c } = k;
  const body = inner(k, k.pad);
  const material = kind === 'stove' ? k.look.metal : k.look.stone;
  const pit = { h: body.h * 0.56, w: body.w * 0.62, x: k.cx - body.w * 0.31, y: k.cy - body.h * 0.28 };
  const ring = Math.round((body.w + body.h) / (c * 0.16)) * 2;
  const stones = kind === 'stove' ? null : Array.from({ length: ring }, (_, index) => {
    const t = index / ring;
    const perimeter = (body.w + body.h) * 2;
    let along = t * perimeter;
    let sx: number; let sy: number;
    if (along < body.w) { sx = body.x + along; sy = body.y + c * 0.05; }
    else if ((along -= body.w) < body.h) { sx = body.x + body.w - c * 0.05; sy = body.y + along; }
    else if ((along -= body.h) < body.w) { sx = body.x + body.w - along; sy = body.y + body.h - c * 0.05; }
    else { along -= body.w; sx = body.x + c * 0.05; sy = body.y + body.h - along; }
    const size = c * k.rng.between(0.09, 0.13);
    return <rect fill={k.rng.pick([material.base, material.light, material.dark])} height={size} key={index} rx={size * 0.3} stroke={material.line} strokeWidth={k.line * 0.4} width={size} x={sx - size / 2} y={sy - size / 2} />;
  });
  return (
    <g>
      {slab(k, material, body, c * 0.06)}
      {stones}
      {/* Soot blackens the stones nearest the fire. */}
      {[1, 0.85, 0.7].map((scale) => (
        <ellipse cx={k.cx} cy={k.cy} fill={k.look.wear.grime} key={scale} opacity={0.12} rx={pit.w * 0.7 * scale} ry={pit.h * 0.78 * scale} />
      ))}
      <rect fill={material.dark} height={pit.h} rx={c * 0.06} stroke={material.line} strokeWidth={k.line * 0.6} width={pit.w} x={pit.x} y={pit.y} />
      <rect fill={k.look.wear.grime} height={pit.h * 0.9} opacity={0.5} rx={c * 0.05} width={pit.w * 0.9} x={pit.x + pit.w * 0.05} y={pit.y + pit.h * 0.05} />
      {Array.from({ length: 7 }, (_, index) => (
        <circle cx={pit.x + k.rng.between(0.12, 0.88) * pit.w} cy={pit.y + k.rng.between(0.15, 0.85) * pit.h} fill={k.look.wear.dust} key={`ash${index}`} opacity={0.45} r={c * k.rng.between(0.012, 0.025)} />
      ))}
      <path d={`M${pit.x + pit.w * 0.15} ${pit.y + pit.h * 0.75}L${pit.x + pit.w * 0.85} ${pit.y + pit.h * 0.3}M${pit.x + pit.w * 0.15} ${pit.y + pit.h * 0.3}L${pit.x + pit.w * 0.85} ${pit.y + pit.h * 0.75}`} stroke={k.look.wood.dark} strokeLinecap="round" strokeWidth={c * 0.07} />
      <path d={`M${pit.x + pit.w * 0.17} ${pit.y + pit.h * 0.71}L${pit.x + pit.w * 0.83} ${pit.y + pit.h * 0.27}`} opacity={0.5} stroke={k.look.wood.base} strokeLinecap="round" strokeWidth={c * 0.018} />
      {Array.from({ length: 9 }, (_, index) => (
        <circle cx={pit.x + k.rng.between(0.1, 0.9) * pit.w} cy={pit.y + k.rng.between(0.12, 0.88) * pit.h} fill={k.look.wear.ember} key={`ember${index}`} opacity={k.rng.between(0.6, 1)} r={c * k.rng.between(0.01, 0.022)} />
      ))}
      <ellipse cx={k.cx} cy={k.cy} fill={k.look.flame} opacity={0.85} rx={pit.w * 0.36} ry={pit.h * 0.34} />
      <ellipse cx={k.cx} cy={k.cy} fill={k.look.glow} rx={pit.w * 0.22} ry={pit.h * 0.2} />
      <ellipse cx={k.cx} cy={k.cy} fill={INTERIOR_EXTRAS.cream} opacity={0.85} rx={pit.w * 0.08} ry={pit.h * 0.08} />
      {kind === 'stove' ? [-0.3, 0.3].map((t, index) => (
        <circle cx={k.cx + body.w * t} cy={body.y + body.h * 0.2} fill="none" key={index} r={c * 0.07} stroke={material.line} strokeWidth={k.line} />
      )) : null}
    </g>
  );
}

function anvil(k: PieceKit): ReactNode {
  const { c, cx, cy, h, w, x, y } = k;
  return (
    <g>
      <circle cx={cx} cy={cy + c * 0.04} fill={k.look.wood.dark} r={c * 0.34} stroke={k.look.wood.line} strokeWidth={k.line} />
      <path d={`M${x + w * 0.16} ${y + h * 0.36}h${w * 0.6}q${w * 0.14} 0 ${w * 0.1} ${h * 0.12}l${-w * 0.1} ${h * 0.06}v${h * 0.16}h${w * 0.08}v${h * 0.1}h${-w * 0.58}v${-h * 0.1}h${w * 0.08}v${-h * 0.16}z`} fill={k.look.metal.base} stroke={k.look.metal.line} strokeLinejoin="round" strokeWidth={k.line} />
      <path d={`M${x + w * 0.2} ${y + h * 0.4}h${w * 0.52}`} stroke={k.look.metal.light} strokeLinecap="round" strokeWidth={k.line} />
    </g>
  );
}

function stairs(k: PieceKit): ReactNode {
  const { c, h, w, x, y } = k;
  const body = inner(k, k.pad);
  const steps = 7;
  return (
    <g>
      {slab(k, k.look.stone, body, 0)}
      {Array.from({ length: steps }, (_, index) => {
        const sy = body.y + (body.h / steps) * index;
        return (
          <g key={index}>
            <rect fill={index === 0 ? k.look.stone.light : k.look.stone.base} height={body.h / steps} width={body.w} x={body.x} y={sy} />
            <rect fill={k.look.shadow} height={body.h / steps} opacity={0.12 * index} width={body.w} x={body.x} y={sy} />
            <rect fill={k.look.stone.dark} height={body.h / steps * 0.28} opacity={0.8} width={body.w} x={body.x} y={sy + body.h / steps * 0.72} />
            <path d={`M${body.x} ${sy}H${body.x + body.w}`} stroke={k.look.stone.light} strokeWidth={k.line}  />
          </g>
        );
      })}
      <path d={`M${x + k.pad} ${y + k.pad}V${y + h - k.pad}M${x + w - k.pad} ${y + k.pad}V${y + h - k.pad}`} stroke={k.look.wood.base} strokeWidth={c * 0.07} />
      <path d={`M${x + k.pad} ${y + k.pad}V${y + h - k.pad}M${x + w - k.pad} ${y + k.pad}V${y + h - k.pad}`} stroke={k.look.wood.line} strokeWidth={k.line * 0.5} />
    </g>
  );
}

function altar(k: PieceKit): ReactNode {
  const { c, cx, cy, h, w, x } = k;
  const body = inner(k, k.pad);
  return (
    <g>
      {slab(k, k.look.stone, body, c * 0.04)}
      <rect fill={k.cloth} height={body.h} width={w * 0.26} x={cx - w * 0.13} y={body.y} />
      <path d={`M${cx - w * 0.13} ${body.y + body.h}l${w * 0.065} ${-c * 0.08}l${w * 0.065} ${c * 0.08}l${w * 0.065} ${-c * 0.08}l${w * 0.065} ${c * 0.08}`} fill={k.look.straw.light} opacity={0.8} />
      <rect fill={INTERIOR_EXTRAS.paper} height={h * 0.3} rx={c * 0.02} stroke={k.look.stone.line} strokeWidth={k.line * 0.4} width={c * 0.26} x={cx - c * 0.13} y={cy - h * 0.15} />
      <path d={`M${cx} ${cy - h * 0.13}V${cy + h * 0.13}`} stroke={k.look.stone.line} strokeWidth={k.line * 0.4} />
      <Candle k={k} x={x + w * 0.16} y={cy} />
      <Candle k={k} x={x + w * 0.84} y={cy} />
    </g>
  );
}

function trough(k: PieceKit): ReactNode {
  const { c } = k;
  const body = inner(k, k.pad);
  const water = inner(k, k.pad + c * 0.08);
  return (
    <g>
      {slab(k, k.look.wood, body, c * 0.04)}
      <rect fill={k.look.water} height={water.h} rx={c * 0.03} width={water.w} x={water.x} y={water.y} />
      <path d={`M${water.x + water.w * 0.15} ${water.y + water.h * 0.4}q${water.w * 0.05} ${-c * 0.04} ${water.w * 0.1} 0M${water.x + water.w * 0.55} ${water.y + water.h * 0.6}q${water.w * 0.05} ${-c * 0.04} ${water.w * 0.1} 0`} fill="none" opacity={0.7} stroke={INTERIOR_EXTRAS.cream} strokeLinecap="round" strokeWidth={k.line * 0.6} />
    </g>
  );
}

function hay(k: PieceKit): ReactNode {
  const { c } = k;
  const bale = inner(k, k.pad);
  const strands = Array.from({ length: Math.round(bale.w / (c * 0.05)) }, (_, index) => {
    const sx = bale.x + k.rng.between(c * 0.04, bale.w - c * 0.04);
    const sy = bale.y + k.rng.between(c * 0.04, bale.h - c * 0.1);
    return <path d={`M${sx} ${sy}v${c * 0.07}`} key={index} stroke={k.rng.chance(0.5) ? k.look.straw.dark : k.look.straw.light} strokeLinecap="round" strokeWidth={k.line * 0.6} />;
  });
  return (
    <g>
      {slab(k, k.look.straw, bale, c * 0.08)}
      {strands}
      {[0.3, 0.7].map((t, index) => <path d={`M${bale.x + bale.w * t} ${bale.y}V${bale.y + bale.h}`} key={index} stroke={k.look.wood.dark} strokeWidth={k.line * 1.2} />)}
    </g>
  );
}

function banner(k: PieceKit): ReactNode {
  const { c, cx, h, line, w, x, y } = k;
  return (
    <g>
      <path d={`M${x + w * 0.2} ${y + k.pad * 1.6}h${w * 0.6}v${h * 0.66}l${-w * 0.3} ${-h * 0.14}l${-w * 0.3} ${h * 0.14}z`} fill={k.cloth} stroke={k.look.wood.line} strokeLinejoin="round" strokeWidth={line} />
      <path d={`M${x + w * 0.26} ${y + k.pad * 1.6}v${h * 0.6}M${x + w * 0.74} ${y + k.pad * 1.6}v${h * 0.6}`} opacity={0.5} stroke={k.look.straw.light} strokeWidth={line} />
      <circle cx={cx} cy={y + h * 0.4} fill={k.look.straw.light} r={c * 0.1} stroke={k.look.wood.line} strokeWidth={line * 0.5} />
      <rect fill={k.look.wood.dark} height={c * 0.06} rx={c * 0.03} stroke={k.look.wood.line} strokeWidth={line * 0.5} width={w * 0.76} x={x + w * 0.12} y={y + k.pad} />
    </g>
  );
}

function rack(k: PieceKit): ReactNode {
  const { across, c } = k;
  const body = inner(k, k.pad);
  const count = Math.max(3, Math.round((across ? body.w : body.h) / (c * 0.3)));
  return (
    <g>
      {slab(k, k.look.wood, body, c * 0.03)}
      {Array.from({ length: count }, (_, index) => {
        const t = (index + 0.5) / count;
        const sword = index % 2 === 0;
        const start = across ? [body.x + body.w * t, body.y + c * 0.06] : [body.x + c * 0.06, body.y + body.h * t];
        const end = across ? [start[0]!, body.y + body.h - c * 0.06] : [body.x + body.w - c * 0.06, start[1]!];
        const guard = across
          ? `M${start[0]! - c * 0.07} ${start[1]! + c * 0.12}h${c * 0.14}`
          : `M${start[0]! + c * 0.12} ${start[1]! - c * 0.07}v${c * 0.14}`;
        return (
          <g key={index}>
            <path d={`M${start[0]} ${start[1]}L${end[0]} ${end[1]}`} stroke={sword ? k.look.metal.light : k.look.wood.dark} strokeLinecap="round" strokeWidth={sword ? c * 0.045 : c * 0.03} />
            {sword ? <path d={guard} stroke={k.look.straw.light} strokeLinecap="round" strokeWidth={c * 0.035} /> : <circle cx={end[0]} cy={end[1]} fill={k.look.metal.light} r={c * 0.035} />}
          </g>
        );
      })}
    </g>
  );
}

const DRAW: Record<string, (k: PieceKit, kind: string) => ReactNode> = {
  altar, anvil, banner, barrel, bed, bench, bookcase: shelf, cabinet, candles, chest, counter, crate: crates,
  desk: table, forge: fire, hay, hearth: fire, long_table: table, pew: bench, rack, shelf, stairs, stall,
  stall_box: stallBox, stove: fire, table, throne, trough, ...OUTDOOR_DRAW,
};

export function InteriorPieceArt({ cell, look, piece }: { cell: number; look: InteriorLook; piece: InteriorPiece }) {
  if (piece.drawing) return <DrawnPieceArt look={look} piece={{ ...piece, drawing: piece.drawing }} />;
  const kit = pieceKit(look, piece, cell);
  // A kind is the world's tag (untrusted): only the table's own kinds, never an object's built-in names.
  const draw = Object.hasOwn(DRAW, piece.kind) ? DRAW[piece.kind] : undefined;
  return <>{draw ? draw(kit, piece.kind) : slab(kit, look.wood)}</>;
}

/** The pieces that light the floor around them, and how far (in cells). */
export const INTERIOR_LIGHTS: Record<string, number> = { altar: 2, campfire: 3.4, candles: 2.4, forge: 4, hearth: 3.6, long_table: 2.4, stove: 2.6 };
/** In a neon city, a stall's or counter's strip lights the floor in its own colour too. */
export const NEON_LIGHTS: Record<string, number> = { counter: 2.6, stall: 2.4 };
