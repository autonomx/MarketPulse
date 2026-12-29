/**
 * A creature's look drawn by the parts kit (docs/rpg/design/looks.md, Q-285): one function per body plan, sharing
 * tubes, masses, coverings, markings and extras. Side view, facing right, feet on the ground at y 104 of a 160 by 120
 * card. Every number comes from the look's names and a stream seeded by the creature's id.
 */
import { INK, RIM, darker, lighter, mix, paint, seeded, type FigureStyle } from './paint';
import { clumps, curve, eye, f, g, h, Ids, inside, mass, normals, oval, P, tube, tubePath,
  type Box, type Node, type Paint, type Point } from './shapes';

export interface CreatureLook {
  style: FigureStyle;
  plan: string;
  build: string;
  size: string;
  covering: string;
  pattern: string;
  colours: { base: string; accent: string; eye: string };
  head: string;
  legs: string;
  tail: string;
  wings: string;
  horns: string;
  extras: string[];
  glow: boolean;
}

export const GROUND = 104;

interface Kit {
  look: CreatureLook;
  ids: Ids;
  m: Paint;
  accent: string;
  eyeColour: string;
  line: string;
  rim: string | null;
  glowId: string;
  next: () => number;
  has: (extra: string) => boolean;
}

export function kitFor(look: CreatureLook, prefix: string, seed: string): Kit {
  const base = paint(look.colours.base);
  const covering = look.covering;
  const line = covering === 'glass' ? '#1d4a58' : INK[look.style];
  const opacity = covering === 'glass' ? 0.5 : covering === 'mist' ? 0.62 : covering === 'slime' ? 0.86 : 1;
  const light = covering === 'chrome' ? '#ffffff' : lighter(base, covering === 'glass' ? 0.8 : 0.45);
  const dark = darker(base, covering === 'carbon' ? 0.3 : 0.5);
  const m: Paint = { fill: base, light, dark, far: mix(base, dark, 0.45), line, opacity };
  const extras = new Set(look.extras);
  return { look, ids: new Ids(prefix), m, accent: paint(look.colours.accent, '#d9a83a'),
    eyeColour: paint(look.colours.eye, '#d9a83a'), line, rim: RIM[look.style], glowId: `${prefix}-glow`,
    next: seeded(seed), has: (extra) => extras.has(extra) };
}

/* ------------------------------------------------------------------ coverings and markings */

function rows(box: Box, dx: number, dy: number, rise: number, colour: string, opacity: number): Node {
  let d = '';
  for (let y = box.cy - box.ry, row = 0; y < box.cy + box.ry; y += dy, row += 1) {
    for (let x = box.cx - box.rx + ((row % 2) * dx) / 2; x < box.cx + box.rx; x += dx) d += `M${f(x)} ${f(y)}q${f(dx / 2)} ${rise} ${dx} 0`;
  }
  return h('path', { d, fill: 'none', stroke: colour, strokeWidth: 0.9, opacity });
}

export function covering(kit: Kit, box: Box): Node {
  const { m, next } = kit;
  switch (kit.look.covering) {
    case 'scales': return rows(box, 5.5, 4.2, 3.2, m.dark, 0.45);
    case 'feathers': return rows(box, 8, 6, 5, m.dark, 0.35);
    case 'fur': {
      let d = '';
      for (let index = 0; index < (box.rx * box.ry) / 9; index += 1) {
        const [x, y] = inside(box, next);
        d += `M${f(x)} ${f(y)}q1.4 2.4 3.4 2.2`;
      }
      return h('path', { d, fill: 'none', stroke: m.dark, strokeWidth: 1, strokeLinecap: 'round', opacity: 0.5 });
    }
    case 'stone': case 'bone': {
      let d = '';
      for (let crack = 0; crack < (kit.look.covering === 'bone' ? 2 : 4); crack += 1) {
        let [x, y] = inside(box, next);
        d += `M${f(x)} ${f(y)}`;
        for (let step = 0; step < 3; step += 1) { x += (next() - 0.5) * 12; y += next() * 6 + 2; d += `L${f(x)} ${f(y)}`; }
      }
      const dots = [];
      for (let index = 0; index < (box.rx * box.ry) / 14; index += 1) {
        const [x, y] = inside(box, next);
        dots.push(h('circle', { cx: f(x), cy: f(y), r: f(0.5 + next() * 0.8), fill: next() < 0.5 ? m.dark : m.light, opacity: 0.5 }));
      }
      return g(null, h('path', { d, fill: 'none', stroke: m.dark, strokeWidth: 1.1, strokeLinejoin: 'round', opacity: 0.7 }), ...dots);
    }
    case 'glass': {
      const lines = [0, 1, 2].map((index) => {
        const x = box.cx - box.rx + (index + 0.6) * box.rx * 0.62;
        return h('path', { d: `M${f(x)} ${f(box.cy - box.ry)}L${f(x + box.rx * 0.3)} ${f(box.cy + box.ry * 0.1)}L${f(x + box.rx * 0.1)} ${f(box.cy + box.ry)}`, fill: 'none', stroke: '#ffffff', strokeWidth: 0.9, opacity: 0.6 });
      });
      return g(null, ...lines, h('path', { d: `M${f(box.cx - box.rx * 0.5)} ${f(box.cy - box.ry * 0.6)}L${f(box.cx - box.rx * 0.05)} ${f(box.cy - box.ry * 0.75)}L${f(box.cx - box.rx * 0.3)} ${f(box.cy)}Z`, fill: '#ffffff', opacity: 0.28 }));
    }
    case 'chitin': return h('path', { d: `M${f(box.cx - box.rx * 0.2)} ${f(box.cy - box.ry * 0.55)}q${f(box.rx * 0.35)} ${f(-box.ry * 0.2)} ${f(box.rx * 0.6)} ${f(box.ry * 0.1)}`, fill: 'none', stroke: '#ffffff', strokeWidth: 1.6, strokeLinecap: 'round', opacity: 0.55 });
    case 'bark': {
      let d = '';
      for (let x = box.cx - box.rx; x < box.cx + box.rx; x += 4 + next() * 3) d += `M${f(x)} ${f(box.cy - box.ry)}q${f((next() - 0.5) * 6)} ${f(box.ry)} 0 ${f(box.ry * 2)}`;
      return h('path', { d, fill: 'none', stroke: m.dark, strokeWidth: 1.2, opacity: 0.55 });
    }
    case 'slime': case 'mist': {
      const bubbles = [];
      for (let index = 0; index < 6; index += 1) {
        const [x, y] = inside(box, next);
        bubbles.push(h('circle', { cx: f(x), cy: f(y), r: f(1 + next() * 2.4), fill: '#ffffff', opacity: kit.look.covering === 'mist' ? 0.25 : 0.4 }));
      }
      return g(null, ...bubbles);
    }
    case 'flame': {
      const tongues = [0, 1, 2].map((index) => {
        const x = box.cx - box.rx * 0.5 + index * box.rx * 0.5;
        return h('path', { d: `M${f(x - 4)} ${f(box.cy + box.ry)}Q${f(x - 5)} ${f(box.cy)} ${f(x)} ${f(box.cy - box.ry * 0.6)}Q${f(x + 5)} ${f(box.cy)} ${f(x + 4)} ${f(box.cy + box.ry)}Z`, fill: '#ffd36a', opacity: 0.55 });
      });
      return g(null, ...tongues);
    }
    case 'metal': case 'chrome': case 'carbon': case 'synth': {
      const seams = `M${f(box.cx - box.rx * 0.3)} ${f(box.cy - box.ry)}v${f(box.ry * 2)}M${f(box.cx + box.rx * 0.3)} ${f(box.cy - box.ry)}v${f(box.ry * 2)}M${f(box.cx - box.rx)} ${f(box.cy + box.ry * 0.25)}h${f(box.rx * 2)}`;
      const rivets = kit.look.covering === 'synth' ? [] : [-0.45, 0.15, 0.6].map((t) => h('circle', { cx: f(box.cx + box.rx * t), cy: f(box.cy - box.ry * 0.35), r: 0.9, fill: m.light, opacity: 0.8 }));
      return g(null, h('path', { d: seams, fill: 'none', stroke: m.dark, strokeWidth: 1, opacity: 0.6 }), ...rivets);
    }
    default:
      return h('ellipse', { cx: f(box.cx + box.rx * 0.3), cy: f(box.cy - box.ry * 0.5), rx: f(box.rx * 0.12), ry: f(box.ry * 0.12), fill: '#ffffff', opacity: 0.35 });
  }
}

export function pattern(kit: Kit, box: Box): Node {
  const { m, next, accent } = kit;
  const spotsOf = (count: number, low: number, spread: number, colour: string, glow: boolean) => {
    const out = [];
    for (let index = 0; index < count; index += 1) {
      const [x, y] = inside(box, next);
      const r = low + next() * spread;
      if (glow) out.push(h('circle', { cx: f(x), cy: f(y), r: f(r * 2.6), fill: `url(#${kit.glowId})` }));
      out.push(h('circle', { cx: f(x), cy: f(y), r: f(r), fill: colour }));
    }
    return out;
  };
  switch (kit.look.pattern) {
    case 'spots': return g(null, ...spotsOf(9, 1.6, 2.4, accent, kit.look.glow));
    case 'lights': return g(null, ...spotsOf(6, 0.9, 0.6, accent, true));
    case 'speckle': return g({ opacity: 0.7 }, ...spotsOf(26, 0.5, 0.7, m.light, false));
    case 'patches': return g({ opacity: 0.45 }, ...spotsOf(4, 3, 4, m.dark, false));
    case 'stripes': case 'bands': {
      const out = [0, 1, 2, 3].map((index) => {
        const x = box.cx - box.rx * 0.6 + index * box.rx * 0.4;
        return h('path', { d: `M${f(x)} ${f(box.cy - box.ry)}q4 ${f(box.ry)} 0 ${f(box.ry * 2)}`, fill: 'none', stroke: kit.look.pattern === 'bands' ? accent : m.dark, strokeWidth: kit.look.pattern === 'bands' ? 4.5 : 2.6, opacity: kit.look.pattern === 'bands' ? 0.9 : 0.6 });
      });
      return g(null, ...out);
    }
    case 'veins': case 'circuit': {
      let d = '';
      for (let vein = 0; vein < 3; vein += 1) {
        let [x, y] = inside(box, next);
        d += `M${f(x)} ${f(y)}`;
        for (let step = 0; step < 4; step += 1) {
          if (kit.look.pattern === 'circuit') { x += (next() - 0.3) * 12; d += `H${f(x)}`; y += (next() - 0.5) * 8; d += `V${f(y)}`; } else { x += (next() - 0.3) * 10; y += (next() - 0.5) * 8; d += `L${f(x)} ${f(y)}`; }
        }
      }
      return g(null, h('path', { d, fill: 'none', stroke: accent, strokeWidth: 3, opacity: 0.35, strokeLinejoin: 'round' }),
        h('path', { d, fill: 'none', stroke: accent, strokeWidth: 1.1, strokeLinejoin: 'round' }));
    }
    case 'hazard': {
      const out = [];
      for (let x = box.cx - box.rx - box.ry; x < box.cx + box.rx; x += 9) out.push(h('path', { d: `M${f(x)} ${f(box.cy + box.ry)}l${f(box.ry * 2)} ${f(-box.ry * 2)}`, stroke: paint('hazard'), strokeWidth: 3.6, opacity: 0.85 }));
      return g(null, ...out);
    }
    default: return null;
  }
}

/** A body or head: its covering and markings inside, the cyber rim light on it. */
export function body(kit: Kit, d: string, box: Box, marked = true): Node {
  return mass(kit.ids, d, box, kit.m, g(null, covering(kit, box), marked ? pattern(kit, box) : null), kit.rim);
}

/* ------------------------------------------------------------------ parts */

export function shadow(cx: number, rx: number): Node {
  return h('ellipse', { cx: f(cx), cy: GROUND + 1, rx: f(rx), ry: 4, fill: 'rgba(10,6,2,0.35)' });
}

export function creatureEye(kit: Kit, x: number, y: number, r: number): Node {
  const glows = kit.has('glow_eyes') || kit.has('sensor_eye') || kit.look.glow && ['undead', 'flame'].includes(kit.look.covering);
  const colour = kit.has('sensor_eye') ? '#ff3a3a' : kit.eyeColour;
  return eye(x, y, kit.has('sensor_eye') ? r * 1.3 : r, colour, kit.line, glows ? kit.glowId : null);
}

export function hornsAt(kit: Kit, hx: number, hy: number): Node {
  const horn: Paint = { ...kit.m, fill: mix(paint('bone'), kit.m.fill, 0.25), light: '#fff4d8', dark: INK[kit.look.style], opacity: 1 };
  switch (kit.look.horns) {
    case 'curled': {
      const c: Point = [hx - 7, hy - 3];
      const points: Point[] = [[hx - 1, hy - 5]];
      for (let index = 0; index <= 20; index += 1) {
        const t = index / 20;
        const a = ((-80 - t * 300) * Math.PI) / 180;
        const r = 10 - t * 6.5;
        points.push([c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]);
      }
      const ns = normals(points);
      let ridges = '';
      for (let index = 3; index < points.length - 2; index += 2) {
        const w = 4.6 - (3.4 * index) / points.length;
        ridges += `M${P([points[index][0] + ns[index][0] * w * 0.8, points[index][1] + ns[index][1] * w * 0.8])}L${P([points[index][0] - ns[index][0] * w * 0.8, points[index][1] - ns[index][1] * w * 0.8])}`;
      }
      return g(null, tube(points, 4.6, 1.2, horn), h('path', { d: ridges, stroke: kit.line, strokeWidth: 0.8, opacity: 0.45 }));
    }
    case 'antlers': {
      const branch = (side: number) => g(null,
        tube(curve([hx - 2 + side * 3, hy - 6], [hx - 4 + side * 4, hy - 16], [hx - 10 + side * 4, hy - 22], [hx - 16 + side * 6, hy - 28], 10), 1.8, 1, horn, { plain: true, strokeWidth: 1.4 }),
        tube(curve([hx - 5 + side * 4, hy - 15], [hx - 2 + side * 4, hy - 20], [hx + side * 4, hy - 23], [hx + 2 + side * 4, hy - 26], 8), 1.4, 0.8, horn, { plain: true, strokeWidth: 1.2 }));
      return g(null, branch(-1), branch(1));
    }
    case 'single': return tube(curve([hx + 6, hy - 2], [hx + 9, hy - 8], [hx + 12, hy - 12], [hx + 14, hy - 18], 10), 3, 0.6, horn);
    case 'forked': case 'straight': {
      const one = (dx: number) => tube(curve([hx + dx, hy - 5], [hx + dx - 2, hy - 11], [hx + dx - 6, hy - 15], [hx + dx - 10, hy - 18], 10), 2.6, 0.6, horn);
      return g(null, one(-2), one(3), kit.look.horns === 'forked' ? tube(curve([hx - 5, hy - 13], [hx - 2, hy - 16], [hx, hy - 18], [hx + 1, hy - 21], 6), 1.2, 0.5, horn, { plain: true, strokeWidth: 1.2 }) : null);
    }
    default: return null;
  }
}

export function wingsAt(kit: Kit, x: number, y: number, span: number, spread = false): Node {
  const { m } = kit;
  switch (kit.look.wings) {
    case 'membrane': {
      const tip = spread ? -span * 0.75 : -span * 0.45;
      const d = `M${f(x)} ${f(y)}L${f(x - span * 0.2)} ${f(y + tip)}L${f(x - span * 0.55)} ${f(y + tip * 0.8)}Q${f(x - span * 0.55)} ${f(y + tip * 0.2)} ${f(x - span * 0.4)} ${f(y + 2)}Q${f(x - span * 0.3)} ${f(y + tip * 0.3)} ${f(x - span * 0.2)} ${f(y + 3)}Q${f(x - span * 0.1)} ${f(y + tip * 0.2)} ${f(x)} ${f(y + 4)}Z`;
      return g(null, h('path', { d, fill: m.far, fillOpacity: 0.92, stroke: kit.line, strokeWidth: 2, strokeLinejoin: 'round' }),
        h('path', { d: `M${f(x)} ${f(y)}L${f(x - span * 0.4)} ${f(y + 2)}M${f(x - span * 0.2)} ${f(y + tip)}L${f(x - span * 0.2)} ${f(y + 3)}`, stroke: m.dark, strokeWidth: 1.2, opacity: 0.6 }));
    }
    case 'feather': {
      const feathers = [0, 1, 2, 3, 4].map((index) => {
        const a = ((spread ? -150 : -170) + index * (spread ? 22 : 12)) * (Math.PI / 180);
        const end: Point = [x + Math.cos(a) * span * 0.6, y + Math.sin(a) * span * 0.6];
        return tube(curve([x, y], [x + (end[0] - x) * 0.3, y + (end[1] - y) * 0.3 - 2], [x + (end[0] - x) * 0.7, y + (end[1] - y) * 0.7 - 2], end, 8), 3.6, 1.2, { ...m, fill: m.light }, { strokeWidth: 1.4 });
      });
      return g(null, ...feathers.reverse());
    }
    case 'insect': {
      const pair = [0, 1].map((index) => h('ellipse', { cx: f(x - 6 - index * 4), cy: f(y - 10 + index * 3), rx: f(span * 0.28), ry: f(span * 0.11), transform: `rotate(${-25 + index * 20} ${f(x)} ${f(y)})`, fill: '#e8f4ff', fillOpacity: 0.45, stroke: kit.line, strokeWidth: 1.2 }));
      return g(null, ...pair);
    }
    case 'rotors': {
      const rotor = (rx: number) => g(null,
        h('path', { d: `M${f(rx)} ${f(y)}v-6`, stroke: kit.line, strokeWidth: 2 }),
        h('ellipse', { cx: f(rx), cy: f(y - 7), rx: 13, ry: 2.4, fill: paint('chrome'), fillOpacity: 0.55, stroke: kit.line, strokeWidth: 1.2 }));
      return g(null, rotor(x - span * 0.35), rotor(x + span * 0.35));
    }
    default: return null;
  }
}

function spikes(kit: Kit, box: Box, from: number, to: number, size: number, colour: string): Node {
  const out = [];
  for (let degrees = from; degrees <= to; degrees += 18) {
    const q = (degrees * Math.PI) / 180;
    const x = box.cx + box.rx * 0.97 * Math.cos(q);
    const y = box.cy + box.ry * 0.97 * Math.sin(q);
    const nx = Math.cos(q);
    const ny = Math.sin(q);
    out.push(h('path', { d: `M${f(x - ny * 2.6)} ${f(y + nx * 2.6)}L${f(x + nx * size)} ${f(y + ny * size)}L${f(x + ny * 2.6)} ${f(y - nx * 2.6)}Z` }));
  }
  return g({ fill: colour, stroke: kit.line, strokeWidth: 1.3, strokeLinejoin: 'round' }, ...out);
}

/** The extras that sit on a body's back: spines, thorns, plating, moss, a shell, a mane at its front. */
export function backExtras(kit: Kit, box: Box): Node {
  const out: Node[] = [];
  if (kit.has('spines')) out.push(spikes(kit, box, 205, 320, 7, kit.m.light));
  if (kit.has('thorns')) out.push(spikes(kit, box, 205, 320, 6, kit.accent));
  if (kit.has('plating')) {
    out.push(g({ fill: paint('gunmetal'), stroke: kit.line, strokeWidth: 1.4 },
      ...[-0.5, -0.1, 0.3].map((t) => h('rect', { x: f(box.cx + box.rx * t), y: f(box.cy - box.ry * 0.95), width: f(box.rx * 0.36), height: f(box.ry * 0.5), rx: 1.5 }))));
  }
  if (kit.has('cables')) {
    out.push(g({ fill: 'none', stroke: kit.line, strokeWidth: 2.2, strokeLinecap: 'round' },
      ...[-0.3, 0.1].map((t) => h('path', { d: `M${f(box.cx + box.rx * t)} ${f(box.cy + box.ry * 0.6)}q4 10 10 6` }))));
  }
  if (kit.has('moss')) {
    const circles: [number, number, number][] = [];
    for (let degrees = 205; degrees <= 335; degrees += 12 * (0.7 + kit.next() * 0.6)) {
      const t = (degrees * Math.PI) / 180;
      circles.push([box.cx + box.rx * 0.9 * Math.cos(t), box.cy + box.ry * 0.95 * Math.sin(t), 2.6 + kit.next() * 3.4]);
    }
    out.push(clumps(circles, paint('moss'), lighter(paint('moss'), 0.35), kit.line));
  }
  return g(null, ...out);
}

/** A shell over a body (a tortoise's, a crab's): a dome with plates. */
export function shellOver(kit: Kit, box: Box): Node {
  const { cx, cy, rx } = box;
  const top = cy - 36 * (rx / 32);
  const d = `M${f(cx - rx - 2)} ${f(cy + 1)}C${f(cx - rx - 2)} ${f(cy - 24)} ${f(cx - 16)} ${f(top)} ${f(cx)} ${f(top)}C${f(cx + 16)} ${f(top)} ${f(cx + rx + 2)} ${f(cy - 24)} ${f(cx + rx + 2)} ${f(cy + 1)}Z`;
  const plates = h('path', { d: `M${f(cx - 12)} ${f(top)}l-4 14l8 10l12 0l6 -10l-4 -14M${f(cx - 16)} ${f(top + 14)}l-14 2M${f(cx + 18)} ${f(top + 14)}l14 2M${f(cx - rx)} ${f(cy - 4)}q${f(rx)} 8 ${f(rx * 2)} 0`, fill: 'none', stroke: kit.m.dark, strokeWidth: 1.6, strokeLinejoin: 'round', opacity: 0.8 });
  const shellPaint: Paint = { ...kit.m, fill: mix(kit.m.fill, '#3a2a18', 0.35) };
  const dome: Box = { cx, cy: (cy + top) / 2, rx: rx + 1, ry: (cy - top) / 2 + 4 };
  return g(null, mass(kit.ids, d, dome, shellPaint, plates, kit.rim), kit.has('moss') ? backExtras({ ...kit, has: (extra) => extra === 'moss' }, { cx, cy: top + 14, rx: rx * 0.85, ry: 16 }) : null);
}

export { curve, eye, f, g, h, oval, P, tube, tubePath, type Box, type Kit, type Node, type Paint, type Point };
