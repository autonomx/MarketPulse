/**
 * The body plans (docs/rpg/design/looks.md): each draws a creature look of its plan from the shared parts, facing
 * right on a 160 by 120 card with the ground at y 104.
 */
import {
  backExtras, body, creatureEye, curve, f, g, GROUND, h, hornsAt, type Kit, type Node, oval, type Paint, type Point,
  shadow, shellOver, tube, wingsAt,
} from './creatureParts';
import { clumps, inside } from './shapes';
import { lighter, mix, paint } from './paint';

type Build = { body: [number, number, number, number]; near: Point[]; far: Point[]; leg: number; neck: [Point, Point, Point, Point]; nw: number; head: [number, number, number, number]; tail: [Point, Point, Point, Point] };

const QUADRUPEDS: Record<string, Build> = {
  lean: { body: [72, 70, 30, 12], near: [[54, 76], [90, 76]], far: [[60, 74], [96, 74]], leg: 3.8,
    neck: [[92, 66], [100, 60], [106, 56], [111, 52]], nw: 7, head: [118, 50, 12, 8],
    tail: [[44, 66], [34, 62], [26, 54], [22, 46]] },
  sturdy: { body: [72, 66, 30, 16], near: [[54, 74], [90, 74]], far: [[60, 72], [96, 72]], leg: 4.6,
    neck: [[90, 64], [98, 60], [103, 56], [107, 52]], nw: 8.5, head: [113, 48, 13, 9],
    tail: [[44, 60], [40, 62], [38, 66], [37, 70]] },
  squat: { body: [80, 82, 32, 13], near: [[60, 86], [100, 86]], far: [[67, 84], [107, 84]], leg: 6.5,
    neck: [[100, 82], [112, 80], [120, 78], [128, 76]], nw: 5.5, head: [133, 74, 10, 7.5],
    tail: [[52, 84], [44, 86], [40, 88], [36, 92]] },
  long_low: { body: [80, 88, 33, 9], near: [[64, 92], [102, 92]], far: [[70, 90], [107, 90]], leg: 3.4,
    neck: [[104, 86], [110, 85], [114, 84], [118, 83]], nw: 7, head: [126, 83, 13, 6.5],
    tail: [[54, 88], [30, 90], [20, 100], [6, 94]] },
  hulking: { body: [72, 64, 36, 20], near: [[50, 76], [94, 76]], far: [[57, 74], [100, 74]], leg: 7,
    neck: [[98, 58], [106, 54], [112, 52], [116, 50]], nw: 10, head: [123, 52, 14, 11],
    tail: [[38, 62], [26, 64], [16, 74], [10, 86]] },
};

function quadLeg(kit: Kit, top: Point, w: number, far: boolean): Node {
  const style = kit.look.legs;
  const [x, y] = top;
  const foot: Point = [x + (style === 'sprawled' ? 4 : 0), GROUND - (far ? 2 : 0)];
  const knee: Point = style === 'sprawled' ? [x + 7, y + 4] : [x + 2, (y + foot[1]) / 2];
  const leg = tube(curve(top, knee, knee, foot, 10), w, style === 'stubby' ? w * 1.15 : w * 0.85, kit.m, { far });
  const colour = far ? kit.m.far : kit.m.fill;
  let feet: Node = null;
  if (style === 'stubby') feet = h('path', { d: `M${f(foot[0] + 2)} ${f(foot[1] + 4)}l2 -2.4M${f(foot[0] + 5.4)} ${f(foot[1] + 3)}l2 -2.4`, stroke: '#efe2c2', strokeWidth: 1.6, strokeLinecap: 'round' });
  if (style === 'hoof') feet = h('path', { d: `M${f(foot[0] - w)} ${f(foot[1] - 1)}h${f(w * 2)}l1 ${f(w * 0.8)}h${f(-w * 2 - 2)}Z`, fill: '#2a2018', stroke: kit.line, strokeWidth: 1.4, strokeLinejoin: 'round' });
  if (style === 'sprawled') feet = h('path', { d: `M${f(foot[0])} ${f(foot[1])}l4 2M${f(foot[0])} ${f(foot[1])}l5 -1M${f(foot[0])} ${f(foot[1])}l-3 2.5`, stroke: colour, strokeWidth: 2.2, strokeLinecap: 'round' });
  if (style === 'paw') feet = h('ellipse', { cx: f(foot[0] + 2), cy: f(foot[1] + 1), rx: f(w * 1.1), ry: f(w * 0.6), fill: colour, stroke: kit.line, strokeWidth: 1.6 });
  return g(null, leg, feet);
}

function tail(kit: Kit, points: [Point, Point, Point, Point], width = 1): Node {
  switch (kit.look.tail) {
    case 'none': return null;
    case 'stub': return tube(curve(points[0], points[1], points[1], points[1], 6), 4.5 * width, 1.8 * width, kit.m);
    case 'plume': return tube(curve(...points, 14), 6 * width, 3 * width, { ...kit.m, fill: kit.m.light });
    case 'fin': return g(null, tube(curve(...points, 14), 5 * width, 1.2, kit.m),
      h('path', { d: `M${f(points[3][0])} ${f(points[3][1])}l-8 -8l2 8l-8 6Z`, fill: kit.m.far, stroke: kit.line, strokeWidth: 1.6, strokeLinejoin: 'round' }));
    case 'stinger': {
      const [a] = points;
      return g(null, tube(curve(a, [a[0] - 14, a[1] - 4], [a[0] - 18, a[1] - 26], [a[0] - 4, a[1] - 34], 16), 4.4 * width, 2, kit.m),
        h('path', { d: `M${f(a[0] - 4)} ${f(a[1] - 34)}l8 4l-6 2Z`, fill: '#2a2018', stroke: kit.line, strokeWidth: 1.4 }));
    }
    default: return tube(curve(...points, 14), 6 * width, 0.8, kit.m);
  }
}

function headAt(kit: Kit, box: { cx: number; cy: number; rx: number; ry: number }): Node {
  const { cx, cy, rx, ry } = box;
  const kind = kit.look.head;
  const snout = kind === 'snout' || kind === 'horned';
  const parts: Node[] = [];
  if (snout) parts.push(h('path', { d: `M${f(cx - 6)} ${f(cy - 6)}q-9 -8 -12 -2q4 6 12 6z`, fill: kit.m.fill, stroke: kit.line, strokeWidth: 1.8, strokeLinejoin: 'round' }));
  if (kit.has('frill')) parts.push(h('path', { d: `M${f(cx - 4)} ${f(cy - ry - 6)}L${f(cx - 14)} ${f(cy - ry - 2)}L${f(cx - 12)} ${f(cy)}L${f(cx - 16)} ${f(cy + ry)}L${f(cx - 2)} ${f(cy + ry)}Z`, fill: kit.accent, stroke: kit.line, strokeWidth: 1.6, strokeLinejoin: 'round' }));
  if (kit.has('mane')) parts.push(clumps([[cx - 10, cy - 6, 7], [cx - 12, cy + 2, 7], [cx - 8, cy + 9, 6], [cx - 3, cy - 10, 6]], mix(kit.m.fill, '#3a2a18', 0.35), lighter(kit.m.fill, 0.2), kit.line));
  parts.push(body(kit, oval(box, { front: snout ? 1.25 : 1 }), box, false));
  if (snout) parts.push(h('path', { d: `M${f(cx + rx * 0.8)} ${f(cy + ry * 0.45)}q4 -1 5 -3`, fill: 'none', stroke: kit.line, strokeWidth: 1.4 }),
    h('ellipse', { cx: f(cx + rx * 1.05), cy: f(cy - 1), rx: 1.4, ry: 1, fill: kit.line }));
  if (kind === 'flat') parts.push(h('path', { d: `M${f(cx - rx * 0.45)} ${f(cy + ry * 0.4)}q${f(rx * 0.8)} 3 ${f(rx * 1.45)} -1`, fill: 'none', stroke: kit.line, strokeWidth: 1.5, strokeLinecap: 'round' }));
  if (kind === 'blunt') parts.push(h('path', { d: `M${f(cx + 2)} ${f(cy + 3)}q4 1 8 -2`, fill: 'none', stroke: kit.line, strokeWidth: 1.4, strokeLinecap: 'round' }));
  if (kit.has('tusks')) parts.push(h('path', { d: `M${f(cx + rx * 0.7)} ${f(cy + ry * 0.4)}q4 2 3 -6`, fill: 'none', stroke: '#f4ecd2', strokeWidth: 2.4, strokeLinecap: 'round' }));
  if (kit.has('fangs')) parts.push(h('path', { d: `M${f(cx + rx * 0.5)} ${f(cy + ry * 0.55)}l1 3l1 -3M${f(cx + rx * 0.9)} ${f(cy + ry * 0.45)}l1 3l1 -3`, fill: '#f4ecd2', stroke: kit.line, strokeWidth: 0.8 }));
  if (kit.has('crest')) parts.push(tube(curve([cx - 2, cy - ry + 1], [cx - 6, cy - ry - 6], [cx - 12, cy - ry - 8], [cx - 18, cy - ry - 6], 10), 2, 0.5, { ...kit.m, fill: kit.accent }, { plain: true, strokeWidth: 1.3 }));
  if (kit.has('antennae')) parts.push(h('path', { d: `M${f(cx + 2)} ${f(cy - ry + 1)}q4 -10 12 -12M${f(cx - 2)} ${f(cy - ry + 1)}q2 -10 8 -14`, fill: 'none', stroke: kit.line, strokeWidth: 1.4 }));
  parts.push(creatureEye(kit, cx + rx * 0.25, cy - ry * 0.3, kind === 'flat' ? 2.6 : 2.2));
  parts.push(hornsAt(kit, cx, cy));
  return g(null, ...parts);
}

export function quadruped(kit: Kit): Node {
  const B = QUADRUPEDS[kit.look.build] ?? QUADRUPEDS.lean;
  const [cx, cy, rx, ry] = B.body;
  const box = { cx, cy, rx, ry };
  const treads = kit.look.legs === 'treads';
  const out: Node[] = [shadow(cx + 6, rx + 14)];
  if (!treads) out.push(...B.far.map((point) => quadLeg(kit, point, B.leg, true)));
  out.push(tail(kit, B.tail), tube(curve(...B.neck, 10), B.nw, B.nw * 0.85, kit.m));
  if (treads) {
    out.push(h('rect', { x: f(cx - rx), y: f(GROUND - 12), width: f(rx * 2), height: 12, rx: 6, fill: paint('gunmetal'), stroke: kit.line, strokeWidth: 2 }),
      ...[0.15, 0.4, 0.65, 0.9].map((t) => h('circle', { cx: f(cx - rx + rx * 2 * t - rx * 0.12), cy: f(GROUND - 6), r: 3.6, fill: paint('slate'), stroke: kit.line, strokeWidth: 1.2 })));
  } else {
    out.push(...B.near.map((point) => quadLeg(kit, point, B.leg, false)));
  }
  out.push(wingsAt(kit, cx + rx * 0.2, cy - ry * 0.7, 46, true));
  out.push(body(kit, oval(box, { belly: 0.9 }), box));
  out.push(kit.has('shell') ? shellOver(kit, box) : backExtras(kit, box));
  out.push(headAt(kit, { cx: B.head[0], cy: B.head[1], rx: B.head[2], ry: B.head[3] }));
  return g(null, ...out);
}

export function bird(kit: Kit): Node {
  const build = kit.look.build;
  const flying = build === 'small' && kit.look.wings === 'membrane';
  const raptor = build === 'raptor';
  const box = raptor ? { cx: 70, cy: 70, rx: 16, ry: 20 } : build === 'small' ? { cx: 74, cy: flying ? 58 : 84, rx: 14, ry: 10 } : { cx: 62, cy: 64, rx: 22, ry: 12 };
  const legPaint: Paint = { ...kit.m, fill: paint('ochre') };
  const out: Node[] = [shadow(box.cx + 2, box.rx * 0.9)];
  if (!flying) {
    const hip: Point = [box.cx + 2, box.cy + box.ry - 2];
    if (build === 'wader') {
      out.push(tube(curve([70, 72], [78, 82], [80, 88], [68, 89], 10), 1.9, 1.6, legPaint, { far: true, plain: true, strokeWidth: 1.6 }));
      out.push(tube(curve([64, 72], [62, 82], [60, 90], [63, GROUND], 12), 1.9, 1.6, legPaint, { plain: true, strokeWidth: 1.6 }));
    } else {
      for (const dx of [-3, 3]) out.push(tube(curve([hip[0] + dx, hip[1]], [hip[0] + dx, hip[1] + 6], [hip[0] + dx + 1, GROUND - 4], [hip[0] + dx + 2, GROUND], 8), 2.2, 1.8, legPaint, { plain: true, strokeWidth: 1.6 }));
    }
    out.push(h('path', { d: `M${f(hip[0])} ${GROUND}l8 1M${f(hip[0])} ${GROUND}l6 -1.5M${f(hip[0])} ${GROUND}l-5 0.6`, stroke: paint('ochre'), strokeWidth: 1.8, strokeLinecap: 'round' }));
  }
  if (kit.look.tail === 'plume') for (const [dx, dy] of [[-18, 10], [-20, 4], [-16, 15]]) {
    const rear: Point = [box.cx - box.rx + 2, box.cy + 4];
    out.push(tube(curve(rear, [rear[0] - 6, rear[1] + 2], [rear[0] + dx / 1.4, rear[1] + dy / 2], [rear[0] + dx, rear[1] + dy], 10), 2, 0.3, kit.m, { plain: true, strokeWidth: 1.3 }));
  }
  const head: Point = raptor ? [84, 40] : build === 'small' ? [box.cx + 14, box.cy - 8] : [96, 20];
  if (build === 'wader') out.push(tube(curve([80, 58], [94, 48], [78, 32], [92, 22], 18), 4.6, 3.2, kit.m));
  if (flying) {
    const wing = wingsAt(kit, box.cx - 4, box.cy - 2, 58, true);
    out.push(wing, g({ transform: `translate(${2 * box.cx} 0) scale(-1 1)` }, wingsAt(kit, box.cx - 4, box.cy - 2, 58, true)));
  }
  const tilt = raptor ? -60 : build === 'wader' ? -16 : -8;
  out.push(g({ transform: `rotate(${tilt} ${box.cx} ${box.cy})` }, body(kit, oval(box, { front: 1.1 }), box),
    h('path', { d: `M${f(box.cx + box.rx * 0.7)} ${f(box.cy - box.ry * 0.5)}C${f(box.cx + 4)} ${f(box.cy - box.ry * 1.1)} ${f(box.cx - box.rx * 0.5)} ${f(box.cy - box.ry * 0.9)} ${f(box.cx - box.rx * 0.95)} ${f(box.cy - 1)}L${f(box.cx - box.rx * 0.7)} ${f(box.cy + 1)}L${f(box.cx - box.rx * 0.4)} ${f(box.cy - 1)}L${f(box.cx - box.rx * 0.1)} ${f(box.cy + 3)}L${f(box.cx + box.rx * 0.2)} ${f(box.cy + 1)}L${f(box.cx + box.rx * 0.45)} ${f(box.cy + 3)}C${f(box.cx + box.rx * 0.8)} ${f(box.cy + 2)} ${f(box.cx + box.rx)} ${f(box.cy - box.ry * 0.2)} ${f(box.cx + box.rx * 0.7)} ${f(box.cy - box.ry * 0.5)}Z`, fill: kit.m.light, fillOpacity: kit.m.opacity, stroke: kit.line, strokeWidth: 1.8, strokeLinejoin: 'round' })));
  if (kit.has('crest')) for (const [x, y] of [[head[0] - 22, head[1] - 8], [head[0] - 24, head[1] - 2]]) out.push(tube(curve([head[0] - 4, head[1] - 2], [head[0] - 10, head[1] - 5], [x + 4, y - 2], [x, y], 10), 1.4, 0.3, kit.m, { plain: true, strokeWidth: 1.2 }));
  const r = build === 'small' ? 6 : 7;
  out.push(body(kit, oval({ cx: head[0], cy: head[1], rx: r, ry: r - 1 }), { cx: head[0], cy: head[1], rx: r, ry: r - 1 }, false));
  const beak = build === 'wader' ? `M${head[0] + 5} ${head[1] - 3.5}L${head[0] + 35} ${head[1] + 2}L${head[0] + 5} ${head[1] + 4.5}Z`
    : raptor ? `M${head[0] + 5} ${head[1] - 3}Q${head[0] + 16} ${head[1] - 3} ${head[0] + 15} ${head[1] + 7}Q${head[0] + 11} ${head[1] + 3} ${head[0] + 5} ${head[1] + 3}Z`
      : `M${head[0] + 4} ${head[1] - 2}L${head[0] + 12} ${head[1] + 1}L${head[0] + 4} ${head[1] + 3}Z`;
  out.push(h('path', { d: beak, fill: paint('gold'), stroke: kit.line, strokeWidth: 1.6, strokeLinejoin: 'round' }));
  out.push(creatureEye(kit, head[0] + 1, head[1] - 1.5, 1.9));
  return g(null, ...out);
}

export function fish(kit: Kit): Node {
  const long = kit.look.build === 'long';
  const box = long ? { cx: 78, cy: 60, rx: 50, ry: 14 } : { cx: 74, cy: 58, rx: 40, ry: 28 };
  const out: Node[] = [];
  if (kit.has('lure')) out.push(h('circle', { cx: 124, cy: 18, r: 26, fill: `url(#${kit.glowId})` }));
  if (kit.has('tentacles')) for (let index = 0; index < 4; index += 1) {
    const x = 56 + index * 11;
    const y = 80 - Math.abs(index - 1.5) * 2;
    const sway = (index % 2 ? 1 : -1) * (5 + kit.next() * 4);
    out.push(tube(curve([x, y - 6], [x - sway, y + 10], [x + sway, y + 20], [x - sway * 0.4, 117], 16), 3.2, 0.6, kit.m, { far: index % 2 === 1 }));
  }
  const tailX = box.cx - box.rx;
  out.push(h('path', { d: `M${f(tailX + 4)} ${box.cy}L${f(tailX - 20)} ${f(box.cy - 18)}L${f(tailX - 14)} ${box.cy}L${f(tailX - 22)} ${f(box.cy + 20)}L${f(tailX + 4)} ${f(box.cy + 6)}Z`, fill: kit.m.far, stroke: kit.line, strokeWidth: 2.2, strokeLinejoin: 'round' }));
  out.push(h('path', { d: `M${f(box.cx - 18)} ${f(box.cy - box.ry + 4)}L${f(box.cx - 16)} ${f(box.cy - box.ry - 14)}L${f(box.cx - 10)} ${f(box.cy - box.ry - 3)}L${f(box.cx - 5)} ${f(box.cy - box.ry - 16)}L${f(box.cx + 1)} ${f(box.cy - box.ry - 3)}L${f(box.cx + 8)} ${f(box.cy - box.ry - 13)}L${f(box.cx + 10)} ${f(box.cy - box.ry + 3)}Z`, fill: kit.m.far, stroke: kit.line, strokeWidth: 2.2, strokeLinejoin: 'round' }));
  const fanged = kit.has('fangs') || kit.has('lure');
  const front = box.cx + box.rx;
  const d = long
    ? `M${f(front + 4)} ${f(box.cy - 2)}C${f(front - 10)} ${f(box.cy - box.ry - 4)} ${f(tailX + 20)} ${f(box.cy - box.ry)} ${f(tailX + 2)} ${f(box.cy)}C${f(tailX + 20)} ${f(box.cy + box.ry)} ${f(front - 10)} ${f(box.cy + box.ry + 2)} ${f(front + 4)} ${f(box.cy + 2)}Z`
    : `M112 52C104 30 70 26 52 38C42 46 38 54 36 60C40 66 46 76 56 82C74 94 104 88 114 72L100 62Z`;
  if (fanged && !long) out.push(h('path', { d: 'M113 51Q123 62 115 73L99 62Z', fill: '#1a0a10', stroke: kit.line, strokeWidth: 1.6 }));
  out.push(body(kit, d, box));
  if (fanged && !long) {
    const teeth = (a: Point, c: Point, dir: number) => [1, 2, 3, 4].map((k) => {
      const u = k / 5;
      const x = a[0] + (c[0] - a[0]) * u;
      const y = a[1] + (c[1] - a[1]) * u;
      return h('path', { d: `M${f(x - 1.6)} ${f(y)}L${f(x + 1.6)} ${f(y + 0.6)}L${f(x + 0.4)} ${f(y + dir * 6)}Z`, fill: '#f2ecd8', stroke: kit.line, strokeWidth: 0.8, strokeLinejoin: 'round' });
    });
    out.push(...teeth([112, 52], [100, 62], 1), ...teeth([114, 72], [100, 62], -1));
  }
  out.push(h('path', { d: `M${f(box.cx - 2)} ${f(box.cy + box.ry * 0.3)}C${f(box.cx - 10)} ${f(box.cy + box.ry * 0.25)} ${f(box.cx - 18)} ${f(box.cy + box.ry * 0.5)} ${f(box.cx - 20)} ${f(box.cy + box.ry * 0.75)}C${f(box.cx - 14)} ${f(box.cy + box.ry * 0.68)} ${f(box.cx - 8)} ${f(box.cy + box.ry * 0.68)} ${f(box.cx)} ${f(box.cy + box.ry * 0.5)}Z`, fill: kit.m.far, stroke: kit.line, strokeWidth: 1.8, strokeLinejoin: 'round' }));
  out.push(h('path', { d: `M${f(front - box.rx * 0.35)} ${f(box.cy - box.ry * 0.6)}Q${f(front - box.rx * 0.42)} ${f(box.cy)} ${f(front - box.rx * 0.33)} ${f(box.cy + box.ry * 0.55)}`, fill: 'none', stroke: kit.m.dark, strokeWidth: 1.6, opacity: 0.8 }));
  if (kit.has('photophores')) for (let k = 0; k < 6; k += 1) {
    const x = box.cx - box.rx * 0.6 + k * box.rx * 0.22;
    const y = box.cy + box.ry * 0.65 - k * 0.6;
    out.push(h('circle', { cx: f(x), cy: f(y), r: 5, fill: `url(#${kit.glowId})` }), h('circle', { cx: f(x), cy: f(y), r: 1.4, fill: kit.accent }));
  }
  out.push(creatureEye(kit, front - box.rx * 0.3, box.cy - box.ry * 0.5, long ? 3 : 5.4));
  if (kit.has('lure')) out.push(tube(curve([90, 32], [92, 12], [112, 4], [123, 15], 16), 1.3, 1.1, kit.m, { plain: true, strokeWidth: 1.4 }),
    h('circle', { cx: 124, cy: 18, r: 4.2, fill: kit.accent, stroke: kit.line, strokeWidth: 1.4 }), h('circle', { cx: 122.8, cy: 16.6, r: 1.5, fill: '#ffffff' }));
  return g(null, ...out);
}

function jointedLeg(kit: Kit, ax: number, ay: number, dir: number, far: boolean, reach = 15): Node {
  const knee: Point = [ax + dir * reach * 0.6, ay - 3];
  const foot: Point = [ax + dir * reach, GROUND - (far ? 2 : 0)];
  return g(null,
    tube([[ax, ay], [(ax + knee[0]) / 2, (ay + knee[1]) / 2 - 1.5], knee], 2.8, 2.2, kit.m, { far, plain: true, strokeWidth: 1.6 }),
    tube([knee, [(knee[0] + foot[0]) / 2, (knee[1] + foot[1]) / 2], foot], 1.9, 1.2, kit.m, { far, plain: true, strokeWidth: 1.5 }));
}

export function insect(kit: Kit): Node {
  const build = kit.look.build;
  const out: Node[] = [shadow(82, 42)];
  if (build === 'spider') {
    const legs = [-1.1, -0.5, 0.5, 1.1];
    legs.forEach((dir, index) => out.push(jointedLeg(kit, 84 + index * 4, 80, dir, true, 26)));
    out.push(body(kit, oval({ cx: 64, cy: 66, rx: 24, ry: 19 }), { cx: 64, cy: 66, rx: 24, ry: 19 }));
    out.push(backExtras(kit, { cx: 64, cy: 66, rx: 24, ry: 19 }));
    legs.forEach((dir, index) => out.push(jointedLeg(kit, 88 + index * 4, 84, dir * 1.1, false, 30)));
    out.push(body(kit, oval({ cx: 96, cy: 78, rx: 14, ry: 11 }), { cx: 96, cy: 78, rx: 14, ry: 11 }, false));
    for (const [x, y, r] of [[104, 74, 2.2], [108, 76, 2.2], [101, 71, 1.4], [106, 71, 1.4]] as [number, number, number][]) out.push(creatureEye(kit, x, y, r));
    out.push(h('path', { d: 'M106 86q-2 6 2 8l1-6zM110 85q1 6 5 7l-2-7z', fill: '#d8d0c0', stroke: kit.line, strokeWidth: 1.2 }));
    if (kit.look.tail === 'stinger') out.push(h('path', { d: 'M42 64q-10 -14 2 -26l3 4', fill: 'none', stroke: kit.line, strokeWidth: 3.4, strokeLinecap: 'round' }));
    return g(null, ...out);
  }
  if (build === 'wasp') {
    const thorax = { cx: 96, cy: 52, rx: 12, ry: 10 };
    const abdomen = { cx: 68, cy: 62, rx: 22, ry: 12 };
    out.length = 0;
    out.push(shadow(84, 26));
    for (const [x, dir] of [[90, -0.6], [98, 0.2], [104, 0.8]] as [number, number][]) out.push(tube(curve([x, 58], [x + dir * 6, 70], [x + dir * 8, 78], [x + dir * 10, 84], 8), 1.6, 1, kit.m, { plain: true, strokeWidth: 1.3 }));
    out.push(wingsAt(kit, 92, 46, 60));
    out.push(g({ transform: 'rotate(12 68 62)' }, body(kit, oval(abdomen, { rear: 0.7 }), abdomen)));
    if (kit.look.tail === 'stinger') out.push(h('path', { d: 'M46 68l-9 4l9 -1z', fill: '#2a2018', stroke: kit.line, strokeWidth: 1.2 }));
    out.push(body(kit, oval(thorax), thorax, false));
    out.push(body(kit, oval({ cx: 112, cy: 50, rx: 7, ry: 7 }), { cx: 112, cy: 50, rx: 7, ry: 7 }, false));
    out.push(h('path', { d: 'M114 44q4 -10 12 -12M110 44q0 -10 6 -14', fill: 'none', stroke: kit.line, strokeWidth: 1.3 }));
    out.push(creatureEye(kit, 115, 49, 2.4));
    return g(null, ...out);
  }
  const box = { cx: 72, cy: 76, rx: 28, ry: 18 };
  [[-1, 80], [0.3, 94], [1, 106]].forEach(([dir, x]) => out.push(jointedLeg(kit, x + 4, 86, dir, true)));
  [[-1, 76], [0.3, 90], [1, 102]].forEach(([dir, x]) => out.push(jointedLeg(kit, x, 89, dir, false)));
  out.push(h('path', { d: 'M118 80Q128 82 132 92', fill: 'none', stroke: kit.line, strokeWidth: 1.6 }),
    h('ellipse', { cx: 132.5, cy: 93.5, rx: 2.2, ry: 3.2, fill: kit.m.far, stroke: kit.line, strokeWidth: 1.3 }));
  const pronotum = { cx: 101, cy: 76, rx: 11, ry: 12 };
  out.push(body(kit, oval(pronotum), pronotum, false));
  out.push(body(kit, oval({ cx: 113, cy: 82, rx: 8, ry: 7 }, { front: 1.2 }), { cx: 113, cy: 82, rx: 8, ry: 7 }, false));
  out.push(body(kit, oval(box, { belly: 0.75 }), box));
  out.push(h('path', { d: 'M46 84C60 88 86 88 99 80', fill: 'none', stroke: kit.m.dark, strokeWidth: 1.6 }));
  out.push(backExtras(kit, box));
  const hornPaint: Paint = { ...kit.m, fill: mix(kit.m.fill, '#2a1a10', 0.5), opacity: 1 };
  if (kit.look.horns !== 'none') {
    out.push(tube(curve([110, 78], [116, 64], [126, 56], [138, 50], 14), 3.2, 1.1, hornPaint));
    if (kit.look.horns === 'forked' || kit.look.horns === 'antlers') out.push(tube(curve([126, 58], [130, 58], [134, 60], [138, 62], 8), 1.6, 0.7, hornPaint, { plain: true, strokeWidth: 1.4 }));
  }
  out.push(creatureEye(kit, 116, 79, 1.8));
  return g(null, ...out);
}

export function serpent(kit: Kit): Node {
  const points = [...curve([14, 98], [40, 112], [62, 86], [84, 98], 14), ...curve([84, 98], [104, 108], [118, 86], [112, 62], 14).slice(1)];
  const out: Node[] = [shadow(68, 54)];
  out.push(tail(kit, [[16, 98], [8, 96], [4, 92], [2, 88]], 0.5));
  out.push(tube(points, 3, 8.5, kit.m));
  const head = { cx: 118, cy: 56, rx: 11, ry: 7 };
  out.push(g({ transform: 'rotate(-18 118 56)' }, body(kit, oval(head, { front: 1.2 }), head, false)));
  out.push(h('path', { d: 'M128 60l7 1l2 -2M135 61l2 2', fill: 'none', stroke: paint('brick'), strokeWidth: 1.4, strokeLinecap: 'round' }));
  out.push(hornsAt(kit, 116, 52));
  if (kit.has('fangs')) out.push(h('path', { d: 'M124 61l1 4l1 -4', fill: '#f4ecd2', stroke: kit.line, strokeWidth: 0.8 }));
  out.push(creatureEye(kit, 120, 52, 2));
  return g(null, ...out);
}

export function upright(kit: Kit): Node {
  const build = kit.look.build;
  const broad = build === 'broad';
  const hunched = build === 'hunched';
  const torso = broad ? { cx: 80, cy: 58, rx: 20, ry: 22 } : hunched ? { cx: 76, cy: 64, rx: 17, ry: 17 } : { cx: 80, cy: 58, rx: 13, ry: 20 };
  const shoulderY = torso.cy - torso.ry * 0.7;
  const hip = torso.cy + torso.ry * 0.75;
  const legW = broad ? 6 : 4;
  const armW = broad ? 5.4 : 3.4;
  const out: Node[] = [shadow(80, broad ? 30 : 22)];
  out.push(tube(curve([torso.cx - torso.rx * 0.8, shoulderY], [torso.cx - torso.rx - 6, shoulderY + 14], [torso.cx - torso.rx - 6, shoulderY + 26], [torso.cx - torso.rx - 2, shoulderY + (hunched ? 40 : 34)], 12), armW, armW * 0.8, kit.m, { far: true }));
  for (const side of [-1, 1]) {
    out.push(tube(curve([torso.cx + side * torso.rx * 0.45, hip - 4], [torso.cx + side * torso.rx * 0.5, hip + 10], [torso.cx + side * torso.rx * 0.55, GROUND - 12], [torso.cx + side * torso.rx * 0.6, GROUND - 2], 10), legW, legW * 0.85, kit.m, { far: side < 0 }));
    out.push(h('ellipse', { cx: f(torso.cx + side * torso.rx * 0.6 + 3), cy: GROUND, rx: f(legW * 1.2), ry: f(legW * 0.55), fill: side < 0 ? kit.m.far : kit.m.fill, stroke: kit.line, strokeWidth: 1.6 }));
  }
  out.push(body(kit, oval(torso), torso));
  if (kit.look.covering === 'bone') out.push(h('path', { d: `M${f(torso.cx - torso.rx * 0.6)} ${f(torso.cy - 6)}q${f(torso.rx * 0.6)} 4 ${f(torso.rx * 1.2)} 0M${f(torso.cx - torso.rx * 0.6)} ${f(torso.cy)}q${f(torso.rx * 0.6)} 4 ${f(torso.rx * 1.2)} 0M${f(torso.cx - torso.rx * 0.5)} ${f(torso.cy + 6)}q${f(torso.rx * 0.5)} 4 ${f(torso.rx)} 0M${f(torso.cx)} ${f(torso.cy - torso.ry * 0.7)}v${f(torso.ry * 1.3)}`, fill: 'none', stroke: kit.m.dark, strokeWidth: 1.4 }));
  out.push(backExtras(kit, torso));
  out.push(wingsAt(kit, torso.cx - 4, shoulderY + 4, 60, true));
  out.push(tube(curve([torso.cx + torso.rx * 0.8, shoulderY], [torso.cx + torso.rx + 6, shoulderY + 12], [torso.cx + torso.rx + 8, shoulderY + 24], [torso.cx + torso.rx + 4, shoulderY + (hunched ? 40 : 34)], 12), armW, armW * 0.8, kit.m));
  const head = { cx: hunched ? torso.cx + 14 : torso.cx + 2, cy: hunched ? torso.cy - torso.ry - 2 : torso.cy - torso.ry - 9, rx: broad ? 11 : 9, ry: broad ? 10 : 9.5 };
  out.push(body(kit, oval(head), head, false));
  if (kit.look.head === 'skull') {
    out.push(h('ellipse', { cx: f(head.cx - 2), cy: f(head.cy - 1), rx: 2.6, ry: 3, fill: '#140c08' }), h('ellipse', { cx: f(head.cx + 4), cy: f(head.cy - 1), rx: 2.6, ry: 3, fill: '#140c08' }),
      h('path', { d: `M${f(head.cx - 3)} ${f(head.cy + 5)}h8M${f(head.cx - 1)} ${f(head.cy + 4)}v3M${f(head.cx + 2)} ${f(head.cy + 4)}v3`, stroke: kit.line, strokeWidth: 1 }));
    if (kit.has('glow_eyes')) out.push(creatureEye(kit, head.cx - 2, head.cy - 1, 1.2), creatureEye(kit, head.cx + 4, head.cy - 1, 1.2));
  } else {
    out.push(creatureEye(kit, head.cx + 3, head.cy - 2, 1.9), h('path', { d: `M${f(head.cx + 1)} ${f(head.cy + 4)}q4 2 7 -1`, fill: 'none', stroke: kit.line, strokeWidth: 1.4, strokeLinecap: 'round' }));
    if (kit.has('tusks')) out.push(h('path', { d: `M${f(head.cx + 2)} ${f(head.cy + 5)}l1 -4M${f(head.cx + 7)} ${f(head.cy + 4)}l1 -4`, stroke: '#f4ecd2', strokeWidth: 2, strokeLinecap: 'round' }));
  }
  out.push(hornsAt(kit, head.cx + 4, head.cy - 2));
  return g(null, ...out);
}

export function blob(kit: Kit): Node {
  const tall = kit.look.build === 'tall';
  const flame = kit.look.covering === 'flame';
  const box = tall ? { cx: 80, cy: 66, rx: 28, ry: 36 } : { cx: 80, cy: 82, rx: 36, ry: 22 };
  const out: Node[] = [];
  if (flame || kit.look.glow) out.push(h('circle', { cx: box.cx, cy: box.cy, r: f(box.ry * 1.8), fill: `url(#${kit.glowId})` }));
  out.push(shadow(box.cx, box.rx + 6));
  if (kit.has('tentacles')) for (let index = 0; index < 4; index += 1) {
    const x = box.cx - box.rx * 0.6 + index * box.rx * 0.4;
    const sway = (index % 2 ? 1 : -1) * 9;
    out.push(tube(curve([x, box.cy + box.ry * 0.4], [x + sway, box.cy + box.ry + 4], [x - sway, GROUND - 6], [x + sway * 0.8, GROUND - 1], 14), 3.6, 1, kit.m, { far: index % 2 === 1 }));
  }
  const d = flame
    ? `M${f(box.cx - box.rx)} ${GROUND - 2}C${f(box.cx - box.rx - 6)} ${f(box.cy)} ${f(box.cx - box.rx * 0.4)} ${f(box.cy - box.ry * 0.4)} ${f(box.cx - box.rx * 0.35)} ${f(box.cy - box.ry * 1.05)}C${f(box.cx - box.rx * 0.1)} ${f(box.cy - box.ry * 0.5)} ${f(box.cx)} ${f(box.cy - box.ry * 0.7)} ${f(box.cx + box.rx * 0.15)} ${f(box.cy - box.ry * 1.2)}C${f(box.cx + box.rx * 0.4)} ${f(box.cy - box.ry * 0.6)} ${f(box.cx + box.rx * 0.6)} ${f(box.cy - box.ry * 0.8)} ${f(box.cx + box.rx * 0.7)} ${f(box.cy - box.ry * 0.95)}C${f(box.cx + box.rx * 1.3)} ${f(box.cy - box.ry * 0.2)} ${f(box.cx + box.rx * 1.1)} ${f(box.cy + box.ry * 0.6)} ${f(box.cx + box.rx)} ${GROUND - 2}Z`
    : `M${f(box.cx - box.rx)} ${GROUND - 2}C${f(box.cx - box.rx - 2)} ${f(box.cy - box.ry * 0.2)} ${f(box.cx - box.rx * 0.6)} ${f(box.cy - box.ry)} ${f(box.cx)} ${f(box.cy - box.ry)}C${f(box.cx + box.rx * 0.6)} ${f(box.cy - box.ry)} ${f(box.cx + box.rx + 2)} ${f(box.cy - box.ry * 0.2)} ${f(box.cx + box.rx)} ${GROUND - 2}C${f(box.cx + box.rx * 0.5)} ${GROUND + 2} ${f(box.cx - box.rx * 0.5)} ${GROUND + 2} ${f(box.cx - box.rx)} ${GROUND - 2}Z`;
  out.push(body(kit, d, box));
  out.push(backExtras(kit, { ...box, cy: box.cy + 4 }));
  out.push(h('ellipse', { cx: f(box.cx - 8), cy: f(box.cy - 2), rx: 5, ry: 6.5, fill: '#ffffff', stroke: kit.line, strokeWidth: 1.8 }),
    h('ellipse', { cx: f(box.cx + 9), cy: f(box.cy - 2), rx: 5, ry: 6.5, fill: '#ffffff', stroke: kit.line, strokeWidth: 1.8 }),
    h('circle', { cx: f(box.cx - 6.6), cy: f(box.cy), r: 3, fill: kit.look.glow ? kit.eyeColour : '#140c08' }),
    h('circle', { cx: f(box.cx + 10.4), cy: f(box.cy), r: 3, fill: kit.look.glow ? kit.eyeColour : '#140c08' }),
    h('path', { d: `M${f(box.cx - 6)} ${f(box.cy + 12)}Q${f(box.cx + 1)} ${f(box.cy + 18)} ${f(box.cx + 8)} ${f(box.cy + 12)}`, fill: 'none', stroke: kit.line, strokeWidth: 2, strokeLinecap: 'round' }));
  return g(null, ...out);
}

export function plant(kit: Kit): Node {
  const out: Node[] = [shadow(80, 40)];
  const leaf = paint('moss');
  const leafLight = lighter(leaf, 0.35);
  if (kit.look.build === 'tree') {
    out.push(tube(curve([70, 48], [56, 40], [48, 50], [40, 60], 12), 4.4, 2, kit.m, { far: true }));
    const trunk = { cx: 80, cy: 66, rx: 14, ry: 38 };
    out.push(body(kit, `M66 ${GROUND}C64 80 68 46 70 30L90 30C92 46 96 80 94 ${GROUND}Z`, trunk));
    out.push(h('path', { d: `M64 ${GROUND}l-8 2M94 ${GROUND}l8 2M72 ${GROUND}l-2 3`, stroke: kit.line, strokeWidth: 3, strokeLinecap: 'round' }));
    out.push(tube(curve([90, 48], [104, 40], [112, 52], [120, 60], 12), 4.4, 2, kit.m));
    const crown: [number, number, number][] = [];
    for (let index = 0; index < 11; index += 1) crown.push([62 + kit.next() * 36, 14 + kit.next() * 20, 7 + kit.next() * 6]);
    out.push(clumps(crown, leaf, leafLight, kit.line));
    out.push(h('path', { d: 'M74 54q3 -3 6 0M84 54q3 -3 6 0M76 66q6 4 12 0', fill: 'none', stroke: '#1a1008', strokeWidth: 2.2, strokeLinecap: 'round' }));
    if (kit.has('glow_eyes')) out.push(creatureEye(kit, 77, 55, 1.4), creatureEye(kit, 87, 55, 1.4));
  } else {
    const mound: [number, number, number][] = [];
    for (let index = 0; index < 14; index += 1) {
      const [x, y] = inside({ cx: 80, cy: 82, rx: 34, ry: 16 }, kit.next);
      mound.push([x, y, 7 + kit.next() * 6]);
    }
    out.push(clumps(mound, kit.look.covering === 'bark' ? leaf : kit.m.fill, leafLight, kit.line));
    for (const [x, dx] of [[58, -10], [104, 12]] as [number, number][]) out.push(tube(curve([x, 86], [x + dx, 78], [x + dx * 1.5, 66], [x + dx * 0.8, 58], 12), 2.4, 1, { ...kit.m, fill: mix(leaf, '#2a3a18', 0.3) }, { plain: true, strokeWidth: 1.6 }));
    out.push(h('path', { d: 'M70 84q10 10 20 0q-10 4 -20 0z', fill: '#3a0a10', stroke: kit.line, strokeWidth: 1.6 }));
    out.push(creatureEye(kit, 74, 76, 2.2), creatureEye(kit, 87, 76, 2.2));
  }
  out.push(backExtras(kit, { cx: 80, cy: 70, rx: 30, ry: 20 }));
  return g(null, ...out);
}

export function hover(kit: Kit): Node {
  const build = kit.look.build;
  const out: Node[] = [h('ellipse', { cx: 80, cy: GROUND + 1, rx: 18, ry: 3, fill: 'rgba(10,6,2,0.25)' })];
  if (build === 'drone') {
    const box = { cx: 80, cy: 56, rx: 26, ry: 10 };
    out.push(wingsAt(kit, 80, 48, 60));
    out.push(body(kit, oval(box), box));
    out.push(backExtras(kit, box));
    out.push(h('path', { d: 'M64 66l-6 10M96 66l6 10', stroke: kit.line, strokeWidth: 2, strokeLinecap: 'round' }));
    out.push(h('circle', { cx: 80, cy: 62, r: 6, fill: paint('ink'), stroke: kit.line, strokeWidth: 1.6 }), creatureEye({ ...kit, has: (extra) => extra === 'sensor_eye' || kit.has(extra) }, 80, 62, 3));
    return g(null, ...out);
  }
  if (build === 'orb') {
    const box = { cx: 80, cy: 54, rx: 22, ry: 22 };
    out.push(h('circle', { cx: 80, cy: 54, r: 40, fill: `url(#${kit.glowId})` }));
    if (kit.has('tentacles')) for (let index = 0; index < 4; index += 1) out.push(tube(curve([70 + index * 7, 70], [66 + index * 8, 84], [74 + index * 6, 92], [68 + index * 8, 100], 12), 2.6, 0.6, kit.m, { far: index % 2 === 0 }));
    out.push(body(kit, oval(box), box));
    out.push(h('circle', { cx: 84, cy: 52, r: 11, fill: '#f4f1ea', stroke: kit.line, strokeWidth: 1.8 }), creatureEye(kit, 86, 52, 6));
    return g(null, ...out);
  }
  const ghost = `M64 34C64 18 96 18 96 34C98 54 100 70 110 86C102 84 98 88 92 94C88 88 82 88 78 96C74 88 66 86 58 90C66 74 62 54 64 34Z`;
  out.push(h('circle', { cx: 80, cy: 50, r: 42, fill: `url(#${kit.glowId})` }));
  out.push(body(kit, ghost, { cx: 80, cy: 56, rx: 18, ry: 34 }));
  out.push(h('ellipse', { cx: 74, cy: 38, rx: 3, ry: 4.4, fill: '#140c08' }), h('ellipse', { cx: 86, cy: 38, rx: 3, ry: 4.4, fill: '#140c08' }),
    h('ellipse', { cx: 80, cy: 50, rx: 3, ry: 4, fill: '#140c08', opacity: 0.8 }));
  if (kit.has('glow_eyes')) out.push(creatureEye(kit, 74, 38, 1.4), creatureEye(kit, 86, 38, 1.4));
  return g(null, ...out);
}

export const PLANS: Record<string, (kit: Kit) => Node> = { quadruped, bird, fish, insect, serpent, upright, blob, plant, hover };
