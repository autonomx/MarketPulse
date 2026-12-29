import { EYE, glow, line, num, project, scaleAt, shape, slanted, type Kit, type Point } from './kit';
import { mix } from './light';

/**
 * A timber house seen from its near corner, as a small model put through the camera. `u` runs along the front, `w` back
 * along the gable, `y` up, all in metres. `isNear` draws what only shows close by: grain, cracks, single stones.
 */
export interface HousePlan {
  x: number;
  z: number;
  angle?: number;
  length: number;
  width: number;
  eave: number;
  top: number;
  floor: number;
  posts?: readonly number[];
  /** Windows along the front, upstairs and down. */
  upstairs?: readonly number[];
  downstairs?: readonly number[];
  /** Windows in the gable: across, up, half width, half height. */
  gable?: readonly (readonly [number, number, number, number])[];
  door?: number;
  dormers?: readonly number[];
  /** Along, back, top. */
  chimney?: readonly [number, number, number];
  flowerBox?: readonly number[];
  /** The share of windows with a light behind them. */
  lit?: number;
  isNear?: boolean;
  wall?: string;
  side?: string;
  roof?: string;
}

const INK = '#170f14';
const TIMBER = ['#4d3226', '#32211f', '#1a1014'] as const;
const FOOT = .75;
const OVERHANG = .55;
const EAVE_OUT = .62;

type Faces = readonly [front: string, side: string, under: string];
type Place = (along: number, up: number, out: number) => Point;

interface Frame {
  at: (u: number, y: number, w: number) => Point;
  pixels: (u: number, w?: number) => number;
  /** A block, from its near corner: front, side, and the top or the underside, whichever is seen. */
  block: (u: readonly [number, number], y: readonly [number, number], w: readonly [number, number], faces: Faces, more?: string) => string;
  half: number;
  slope: number;
  edge: string;
}

function frameOf(plan: HousePlan): Frame {
  const angle = ((plan.angle ?? 36.6) * Math.PI) / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const at = (u: number, y: number, w: number) => project(plan.x + u * cos - w * sin, y, plan.z + u * sin + w * cos);
  const half = plan.width / 2;
  return {
    at,
    half,
    slope: (plan.top - plan.eave) / half,
    pixels: (u, w = 0) => scaleAt(plan.z + u * sin + w * cos),
    edge: `stroke="${INK}" stroke-width="${plan.isNear ? 1 : .5}"`,
    block: ([u0, u1], [y0, y1], [w0, w1], [front, side, under], more = '') => {
      const lid = (y: number, colour: string) => shape([at(u0, y, w0), at(u1, y, w0), at(u1, y, w1), at(u0, y, w1)], colour, more);
      return (y0 > EYE ? lid(y0, under) : '') + (y1 < EYE ? lid(y1, mix(front, '#ffffff', .2)) : '')
        + shape([at(u0, y0, w0), at(u0, y0, w1), at(u0, y1, w1), at(u0, y1, w0)], side, more)
        + shape([at(u0, y0, w0), at(u1, y0, w0), at(u1, y1, w0), at(u0, y1, w0)], front, more);
    },
  };
}

function boxAround(points: readonly Point[]): string {
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  const left = Math.min(...xs);
  const top = Math.min(...ys);
  return `x="${num(left)}" y="${num(top)}" width="${num(Math.max(...xs) - left)}" height="${num(Math.max(...ys) - top)}"`;
}

/** The filters a near house's walls and roof wear. */
export const houseDefs = (kit: Kit) =>
  kit.noise('grime', { colour: '#3a2420', across: .03, down: .05, octaves: 5, gain: 3.2, bias: -1.5 })
  + kit.noise('grain', { colour: '#1c1220', across: .09, down: .22, octaves: 3, gain: 2.4, bias: -1.1, seed: 8 })
  + kit.noise('worn', { colour: '#ffe3b8', across: .02, down: .05, octaves: 4, gain: 2.6, bias: -1.25, seed: 12 })
  + kit.noise('stains', { colour: '#0a0a14', across: .05, down: .03, octaves: 4, gain: 2.6, bias: -1.2, seed: 9 });

export function timberHouse(kit: Kit, plan: HousePlan) {
  const frame = frameOf(plan);
  const id = kit.nextId('house');
  const walls = drawWalls(kit, plan, frame, id);
  const windows = drawWindows(kit, plan, frame);
  const door = plan.door === undefined ? { body: '', shine: '' } : drawDoor(kit, plan, frame, plan.door);
  const roof = drawRoof(kit, plan, frame, id);
  const dormers = (plan.dormers ?? []).map((along) => drawDormer(kit, plan, frame, along));
  return {
    at: frame.at,
    defs: walls.defs + roof.defs,
    body: walls.body + drawTimbers(kit, plan, frame) + windows.body + door.body + roof.body
      + dormers.map((dormer) => dormer.body).join('') + (plan.chimney ? drawChimney(kit, plan, frame, plan.chimney) : ''),
    /** The light its windows and door throw, over everything else. */
    shine: windows.shine + door.shine + dormers.map((dormer) => dormer.shine).join(''),
  };
}

function drawWalls(kit: Kit, plan: HousePlan, { at, half, block }: Frame, id: string) {
  const { length, width, eave, top, floor, isNear, wall = '#c79d78', side = '#a98264' } = plan;
  const gable = [at(0, 0, 0), at(0, eave, 0), at(0, top, half), at(0, eave, width), at(0, 0, width)];
  const front = [at(0, 0, 0), at(length, 0, 0), at(length, eave, 0), at(0, eave, 0)];
  const defs = `<clipPath id="${id}-gable">${shape(gable, '#000')}</clipPath><clipPath id="${id}-front">${shape(front, '#000')}</clipPath>`
    + slanted(`${id}-wall`, [0, 0], [1, .25], [0, mix(wall, '#ffd9a0', .12)], [.5, wall], [1, mix(wall, '#2a2438', .42)])
    + slanted(`${id}-side`, [0, 1], [.3, 0], [0, side], [.55, mix(side, '#241c2c', .28)], [1, mix(side, '#1a1626', .55)]);
  let body = shape(gable, `url(#${id}-side)`) + shape(front, `url(#${id}-wall)`);
  if (isNear) {
    for (const [name, points] of [['gable', gable], ['front', front]] as const) {
      const box = boxAround(points);
      body += `<g clip-path="url(#${id}-${name})"><rect ${box} fill="#fff" filter="url(#grime)" opacity=".42"/><rect ${box} fill="#fff" filter="url(#worn)" opacity=".2"/><rect ${box} fill="#fff" filter="url(#grain)" opacity=".34"/></g>`;
    }
  }
  const shadow = (y: number, deep: number, more: string) =>
    shape([at(0, y, 0), at(length, y, 0), at(length, y - deep, 0), at(0, y - deep, 0)], '#0c0812', more);
  body += `<g clip-path="url(#${id}-front)">${shadow(eave, 1.05, 'opacity=".55" filter="url(#soft8)"')}${shadow(floor, .55, 'opacity=".5" filter="url(#soft4)"')}</g>`;

  const stones = (place: (along: number, y: number) => Point, end: number, base: string) => {
    const rows = isNear ? 2 : 1;
    let drawn = '';
    for (let row = 0; row < rows; row += 1) {
      const low = (FOOT * row) / rows;
      const high = (FOOT * (row + 1)) / rows;
      for (let along = -.12 - (row % 2) * .35; along < end;) {
        const next = along + kit.between(.55, 1.05);
        const left = Math.max(-.12, along);
        const right = Math.min(end, next);
        if (right - left > .08) {
          const colour = kit.vary(base, .2);
          drawn += shape([place(left + .03, low + .02), place(right - .03, low + .02), place(right - .03, high - .02), place(left + .03, high - .02)],
            colour, `stroke="${INK}" stroke-width=".8"`);
          if (isNear) drawn += line([place(left + .06, high - .05), place(right - .06, high - .05)], mix(colour, '#ffdcae', .45), 1.5, 'opacity=".7"');
        }
        along = next;
      }
    }
    return drawn;
  };
  body += block([-.12, length + .05], [0, FOOT], [-.12, width + .1], ['#2c2428', '#1f1a22', '#000000'])
    + stones((along, y) => at(along, y, -.12), length, '#7a6a62') + stones((along, y) => at(-.12, y, along), width, '#5a4d4c')
    + shape([at(-.18, FOOT, -.18), at(length, FOOT, -.18), at(length, FOOT + .09, -.12), at(-.18, FOOT + .09, -.12)], '#a58a72')
    + shape([at(-.18, FOOT, -.18), at(-.18, FOOT, width), at(-.18, FOOT + .09, width), at(-.18, FOOT + .09, -.12)], '#6b5850');
  return { body, defs };
}

function drawTimbers(kit: Kit, plan: HousePlan, { at, half, block, edge }: Frame) {
  const { length, width, eave, top, floor, isNear, posts = [] } = plan;
  const beam = (u: readonly [number, number], y: readonly [number, number], out: number) => {
    let drawn = block(u, y, [-out, 0], [kit.vary(TIMBER[0], .08), TIMBER[1], TIMBER[2]], edge);
    if (!isNear) return drawn;
    const isLying = u[1] - u[0] > y[1] - y[0];
    const lines = isLying ? 3 : 2;
    for (let index = 1; index <= lines; index += 1) {
      const share = index / (lines + 1);
      const bent = share + kit.between(-.13, .13);
      const on = (along: number, across: number) => (isLying
        ? at(u[0] + (u[1] - u[0]) * along, y[0] + (y[1] - y[0]) * across, -out)
        : at(u[0] + (u[1] - u[0]) * across, y[0] + (y[1] - y[0]) * along, -out));
      drawn += line([on(0, share), on(.5, bent), on(1, share)], '#24161a', .9, 'opacity=".7"');
    }
    return drawn + (isLying
      ? line([at(u[0], y[1] - .03, -out), at(u[1], y[1] - .03, -out)], '#a8703f', 1.4, 'opacity=".75"')
      : line([at(u[0] + .03, y[0], -out), at(u[0] + .03, y[1], -out)], '#b87a42', 1.5, 'opacity=".7"'));
  };
  const onGable = (w: readonly [number, number], y: readonly [number, number]) =>
    block([-.09, 0], y, w, [TIMBER[0], '#3e2a26', TIMBER[2]], edge)
    + (isNear ? line([at(-.09, y[0], w[0] + .04), at(-.09, y[1], w[0] + .04)], '#9a6638', 1.2, 'opacity=".6"') : '');

  let drawn = onGable([width - .32, width - .02], [FOOT, eave]) + onGable([half - .14, half + .16], [FOOT, top - .6])
    + onGable([0, width], [floor, floor + .36]) + onGable([0, width], [eave - .1, eave + .22]);
  if (isNear) {
    for (const [from, to] of [[.35, 1.4], [width - .35, width - 1.4]]) {
      const brace = [at(-.09, eave + .2, from), at(-.09, eave + 2, to)];
      drawn += line(brace, INK, 13) + line(brace, '#3e2a26', 10);
    }
  }
  for (const along of posts) drawn += beam([along - .14, along + .14], [FOOT, eave], .1);
  return drawn + beam([0, length], [floor, floor + .38], .16) + beam([0, length], [eave - .32, eave], .12)
    + beam([length - .3, length], [FOOT, eave], .1) + beam([-.1, .34], [FOOT, eave], .12);
}

/** One window: its frame stands out from the wall and its panes sit back in it. */
function drawWindow(kit: Kit, place: Place, pixels: number, [along, up, halfWide, halfHigh]: readonly number[], isLit: boolean, look: { isNear?: boolean; isSide?: boolean; edge: string }) {
  const { isNear, isSide, edge } = look;
  const pane = (left: number, right: number, low: number, high: number, out = .1) =>
    [place(left, low, out), place(right, low, out), place(right, high, out), place(left, high, out)];
  const [left, right, low, high] = [along - halfWide, along + halfWide, up - halfHigh, up + halfHigh];
  const middle = place(along, up, 0);
  const radius = halfWide * pixels;
  let body = shape(pane(left - .17, right + .17, low - .16, high + .18), isSide ? '#3a2621' : '#573827', edge)
    + shape(pane(left, right, low, high), isLit ? 'url(#window)' : '#10182e');
  if (isLit && isNear && kit.light.lamps > .3) {
    const [a, b] = pane(left, right, low, high);
    body += shape([a, b, [b[0], b[1] - halfHigh * pixels * .5], [a[0], a[1] - halfHigh * pixels * .35]], '#c8541a', 'opacity=".3" filter="url(#soft2)"');
  }
  const bar = isNear ? .055 : .09;
  body += shape(pane(left, right, high - .1, high), '#7a3410', 'opacity=".6"') + shape(pane(left, left + .07, low, high), '#7a3410', 'opacity=".5"')
    + shape(pane(along - bar / 2, along + bar / 2, low, high, .12), '#4a2614');
  for (const at of isNear ? [-.3, .36] : [0]) body += shape(pane(left, right, up + halfHigh * at - bar / 2, up + halfHigh * at + bar / 2, .12), '#4a2614');
  body += shape(pane(left - .3, right + .3, high + .12, high + .3, .2), isSide ? '#4a3028' : '#6b4530', edge)
    + shape(pane(left - .32, right + .32, low - .34, low - .13, .24), isSide ? '#573a2e' : '#8a5c3a', edge);
  if (isNear) {
    body += line([place(left - .3, high + .28, .2), place(right + .3, high + .28, .2)], '#c08850', 1.4, 'opacity=".7"')
      + line([place(left - .32, low - .15, .24), place(right + .32, low - .15, .24)], '#ffc070', 1.8, 'opacity=".8"')
      + line([place(left - .02, low, .1), place(left - .02, high, .1)], '#ffb050', 1.6, 'opacity=".7"');
  }
  return { body, shine: isLit && isNear ? glow(middle[0], middle[1], radius * 3.1, radius * 3.3, 'glow', .5) : '' };
}

function drawWindows(kit: Kit, plan: HousePlan, { at, pixels, block, edge }: Frame) {
  const { eave, floor, isNear, lit = 1, gable = [], upstairs = [], downstairs = [], flowerBox = [] } = plan;
  const onFront: Place = (along, up, out) => at(along, up, -out);
  const onSide: Place = (along, up, out) => at(-out, up, along);
  const high = (floor + eave) / 2 - .12;
  const low = (FOOT + floor) / 2 + .05;
  const drawn = [
    ...gable.map((spot) => drawWindow(kit, onSide, pixels(0, spot[0]), spot, kit.chance() < lit, { isNear, isSide: true, edge })),
    ...upstairs.map((along) => drawWindow(kit, onFront, pixels(along), [along, high, .52, .7], kit.chance() < lit, { isNear, edge })),
    ...downstairs.map((along) => drawWindow(kit, onFront, pixels(along), [along, low, .52, .74], kit.chance() < lit, { isNear, edge })),
  ];
  const boxes = flowerBox.map((along) => {
    const y = high - 1;
    return block([along - .8, along + .8], [y - .32, y], [-.5, -.1], ['#6b4028', '#40251c', '#20120f'], edge) + kit.repeat(90, () => {
      const [x, down] = at(along + kit.between(-.85, .85), y + kit.between(-.02, .34), -.3);
      const colour = kit.pick(['#2c4a26', '#3f6330', '#54803a', '#54803a', '#e8503a', '#ff7a5a', '#ffb050', '#f0e0a0']);
      return `<circle cx="${num(x)}" cy="${num(down)}" r="${num(kit.between(1.6, 3.6))}" fill="${colour}"/>`;
    });
  });
  return { body: drawn.map((window) => window.body).join('') + boxes.join(''), shine: drawn.map((window) => window.shine).join('') };
}

/** Rows of shingles over a roof given as a plane: `on(along, down)`, each 0 to 1. */
function shingles(on: (along: number, down: number) => Point, rows: number, columns: number, colourOf: (along: number, down: number) => string, more: string) {
  let drawn = '';
  for (let row = 0; row < rows; row += 1) {
    for (let column = -1; column < columns; column += 1) {
      const left = Math.max(0, (column + (row % 2) * .5) / columns);
      const right = Math.min(1, (column + 1 + (row % 2) * .5) / columns);
      if (right <= left) continue;
      const top = row / rows;
      const bottom = Math.min(1, (row + 1.1) / rows);
      drawn += shape([on(left, top), on(right, top), on(right, bottom), on(left, bottom)], colourOf(left, top), more);
    }
  }
  return drawn;
}

function drawDoor(kit: Kit, plan: HousePlan, { at, block, edge }: Frame, along: number) {
  const { floor } = plan;
  const wide = .62;
  const top = 2.75;
  const leaf = (left: number, right: number, low: number, high: number) => [at(left, low, -.14), at(right, low, -.14), at(right, high, -.14), at(left, high, -.14)];
  const middle = at(along, 1.5, 0);
  let body = shape(leaf(along - wide - .34, along + wide + .34, .08, top + .3), '#40281f', edge)
    + shape(leaf(along - wide, along + wide, .1, top), 'url(#doorway)') + shape(leaf(along - wide, along - wide + .13, .1, top), '#8a4a1c', 'opacity=".7"');
  for (const seam of [-.15, .2]) body += line([at(along + seam, .1, -.14), at(along + seam, top, -.14)], '#e08a30', 2, 'opacity=".6"');
  body += block([along - wide - .6, along + wide + .6], [0, .13], [-.95, -.1], ['#8a7466', '#4a3f42', '#000000'], edge);

  // Its little roof, on two brackets.
  const [high, low, out, left, right] = [floor - .12, floor - 1, -1.5, along - 1.45, along + 1.45];
  for (const bracket of [left + .2, right - .3]) {
    const brace = [at(bracket, low - .05, out + .15), at(bracket, low - 1.1, -.1)];
    body += line(brace, INK, 11) + line(brace, '#7a4a28', 7.5);
  }
  const on = (share: number, down: number) => at(left - .1 + (right - left + .2) * share, high + (low - high) * down, -.05 + (out + .05) * down);
  const [lipLeft, lipRight] = [on(0, 1), on(1, 1)];
  body += shape([at(left, low, out), at(right, low, out), at(right, low + .1, -.05), at(left, low + .1, -.05)], '#6b3a1c', edge)
    + shape([at(left, low, out), at(left, high, -.05), at(left, low + .1, -.05)], '#5a3422', edge)
    + shape([on(0, 0), on(1, 0), lipRight, lipLeft], '#33262c', edge)
    + shingles(on, 6, 11, () => kit.vary('#6a4c48', .2), 'stroke="#1c1218" stroke-width="1.1"')
    + shape([lipLeft, lipRight, [lipRight[0], lipRight[1] + 6], [lipLeft[0], lipLeft[1] + 7]], '#8a5530', edge);
  return { body, shine: glow(middle[0], middle[1], 150, 170, 'glow', .95) + glow(middle[0], middle[1] + 20, 60, 90, 'hot', .35) };
}

function drawRoof(kit: Kit, plan: HousePlan, { at, half, slope, edge }: Frame, id: string) {
  const { length, width, eave, top, isNear, roof = '#594649' } = plan;
  const lip = eave - EAVE_OUT * slope;
  const on = (along: number, down: number) => {
    const back = -EAVE_OUT + (half + EAVE_OUT) * (1 - down);
    return at(-OVERHANG + (length + 2 * OVERHANG) * along, eave + back * slope, back);
  };
  const plane = [on(0, 0), on(1, 0), on(1, 1), on(0, 1)];
  let body = shape([at(-OVERHANG, lip - .05, -EAVE_OUT), at(length + OVERHANG, lip - .05, -EAVE_OUT), at(length + OVERHANG, eave, 0), at(-OVERHANG, eave, 0)], '#1a1118')
    + shape([at(-OVERHANG, top, half), at(-OVERHANG, lip, width + EAVE_OUT), at(0, lip, width + EAVE_OUT), at(0, top, half)], '#120c14')
    + shape([at(-OVERHANG, top, half), at(-OVERHANG, lip, -EAVE_OUT), at(0, lip, -EAVE_OUT), at(0, top, half)], '#1c1218')
    + shape(plane, mix(roof, '#000000', .35));
  const moonlit = isNear ? 1 : .7;
  body += shingles(on, isNear ? 20 : 11, length * (isNear ? 2.4 : 2), (along, down) =>
    kit.vary(mix(roof, '#8fa0cc', moonlit * (.12 + .42 * along ** 1.3 * (1 - down * .55) + .1 * (1 - down))), .13),
  isNear ? 'stroke="#1a1420" stroke-width=".9"' : '');
  body += shape(plane, `url(#${id}-roof)`);
  if (isNear) body += `<g clip-path="url(#${id}-plane)"><rect ${boxAround(plane)} fill="#fff" filter="url(#stains)" opacity=".26"/></g>`;
  const caps = isNear ? 26 : 8;
  body += kit.repeat(caps, (index) => {
    const [left, right] = [index / caps, (index + .94) / caps];
    return shape([on(left, -.012), on(right, -.012), on(right, .028), on(left, .028)], kit.vary('#8a86a0', .14), 'stroke="#1a1420" stroke-width="1"');
  });
  const [lipLeft, lipRight] = [on(0, 1), on(1, 1)];
  body += shape([lipLeft, lipRight, [lipRight[0], lipRight[1] + (isNear ? 6 : 2)], [lipLeft[0], lipLeft[1] + (isNear ? 9 : 3)]], '#5a3a2a', edge);

  // The boards along the gable's edges.
  for (const isFar of [true, false]) {
    const foot = isFar ? width + EAVE_OUT : -EAVE_OUT;
    const out = -OVERHANG - .05;
    body += shape([at(out, lip - .6, foot), at(out, lip + .1, foot), at(out, top + .12, half), at(out, top - .73, half)], isFar ? '#33232a' : '#5a3a2b', edge);
    if (isNear) body += line([at(out, lip + .05, foot), at(out, top + .06, half)], isFar ? '#8e9cc8' : '#c9875a', 2.2, 'opacity=".7"');
  }
  return {
    body,
    defs: slanted(`${id}-roof`, [0, 0], [0, 1], [0, '#0a0c1c', 0], [1, '#0a0c1c', .42]) + (isNear ? `<clipPath id="${id}-plane">${shape(plane, '#000')}</clipPath>` : ''),
  };
}

function drawDormer(kit: Kit, plan: HousePlan, { at, slope, pixels, edge }: Frame, along: number) {
  const { eave, roof = '#594649' } = plan;
  const front = .95;
  const wide = .92;
  const wallTop = eave + 2.55;
  const peak = eave + 4.25;
  const foot = eave + front * slope - .1;
  const [left, right] = [along - wide, along + wide];
  const middle = at(along, eave + 1.85, front);
  let body = shape([at(left, foot, front), at(left, wallTop, front), at(left, wallTop, (wallTop - eave) / slope)], '#3b2b2e', edge)
    + shape([at(left, foot, front), at(right, foot, front), at(right, wallTop, front), at(along, peak - .1, front), at(left, wallTop, front)], '#8f6d55', edge)
    + shape([at(left, wallTop, front), at(along, peak - .1, front), at(right, wallTop, front), at(right, wallTop - .35, front), at(left, wallTop - .35, front)], '#1a1014', 'opacity=".5"');
  for (const post of [left, right - .18]) {
    body += shape([at(post, foot, front - .05), at(post + .18, foot, front - .05), at(post + .18, wallTop, front - .05), at(post, wallTop, front - .05)], '#4d3226', edge);
  }
  const window = drawWindow(kit, (x, y, out) => at(x, y, front - out), pixels(along), [along, eave + 1.82, .42, .58], true, { isNear: true, edge });
  // The slope of its roof that faces the eye, from its front edge back into the big roof.
  const on = (back: number, down: number) => {
    const y = peak + (wallTop - .35 - peak) * down;
    return at(along - (wide + .3) * down, y, front - .32 + ((y - eave) / slope - (front - .32)) * back);
  };
  body += window.body + shape([on(0, 0), on(1, 0), on(1, 1), on(0, 1)], '#241c26', edge)
    + shingles(on, 6, 6, () => kit.vary(mix(roof, '#8fa0cc', .3), .15), 'stroke="#1a1420" stroke-width=".9"');
  const gutter = (to: number) => [at(along, peak + .08, front - .32), at(along + to * (wide + .34), wallTop - .42, front - .32), at(along + to * (wide + .34), wallTop - .72, front - .32), at(along, peak - .3, front - .32)];
  const [ridge, fallLeft] = gutter(-1);
  body += shape(gutter(-1), '#6b4430', edge) + shape(gutter(1), '#5a3828', edge) + line([fallLeft, ridge, gutter(1)[1]], '#b9bfe0', 2, 'opacity=".65"');
  return { body, shine: glow(middle[0], middle[1], 85, 85, 'glow', .5) };
}

function drawChimney(kit: Kit, plan: HousePlan, { at, half, slope, block, edge }: Frame, [along, back, high]: readonly [number, number, number]) {
  const wide = 1.25;
  const deep = 1.1;
  const foot = plan.top - Math.abs(back - half) * slope - .2;
  const rows = plan.isNear ? 11 : 4;
  const bricks = (place: (across: number, y: number) => Point, size: number, base: string) => {
    let drawn = '';
    for (let row = 0; row < rows; row += 1) {
      const low = foot + ((high - foot) * row) / rows;
      const top = foot + ((high - foot) * (row + 1)) / rows;
      for (let column = 0; column < 4; column += 1) {
        const left = Math.max(0, (column - (row % 2) * .5) / 3) * size;
        const right = Math.min(1, (column + 1 - (row % 2) * .5) / 3) * size;
        if (right > left) drawn += shape([place(left + .02, low + .02), place(right - .02, low + .02), place(right - .02, top - .02), place(left + .02, top - .02)], kit.vary(base, .18), plan.isNear ? 'stroke="#1a1218" stroke-width=".9"' : '');
      }
    }
    return drawn;
  };
  return shape([at(along, foot, back), at(along, high, back), at(along, high, back + deep), at(along, foot, back + deep)], '#2c2630', edge)
    + shape([at(along, foot, back), at(along + wide, foot, back), at(along + wide, high, back), at(along, high, back)], '#4a3c40', edge)
    + bricks((across, y) => at(along, y, back + across), deep, '#4c424e') + bricks((across, y) => at(along + across, y, back), wide, '#7a6468')
    + block([along - .2, along + wide + .2], [high, high + .35], [back - .2, back + deep + .2], ['#8d7a7e', '#57505f', '#2a222a'], edge);
}
