import { glow, line, num, oval, shape, WIDTH, type Kit, type Point } from './kit';
import { mix } from './light';

/** Pieces of open land: its lines against the sky, rock, water and the ways through it. */
export type LineOfLand = (x: number) => number;

/** A line of land across the picture: slow waves, and small ones over them. `rough` makes it broken, as rock is. */
export function rolling(kit: Kit, y: number, swell: number, rough = 0): LineOfLand {
  const [one, two, three] = [kit.between(0, 6.3), kit.between(0, 6.3), kit.between(0, 6.3)];
  return (x) => y + swell * (.62 * Math.sin(x / 330 + one) + .28 * Math.sin(x / 137 + two)) + rough * Math.abs(Math.sin(x / 43 + three));
}

const STEP = 24;
/** Everything below a line of land. */
export function landBelow(topAt: LineOfLand, foot: number, fill: string, more = '') {
  const points: Point[] = [];
  for (let x = -60; x <= WIDTH + 60; x += STEP) points.push([x, topAt(x)]);
  return shape([...points, [WIDTH + 60, foot], [-60, foot]], fill, more);
}

/** Its lit upper edge. */
export function edgeOf(topAt: LineOfLand, colour: string, width: number, opacity: number) {
  const points: Point[] = [];
  for (let x = -60; x <= WIDTH + 60; x += STEP) points.push([x, topAt(x) + width / 2]);
  return line(points, colour, width, `opacity="${opacity}"`);
}

/** Rock from far to near, dark and lit, and the snow on it. */
export const ROCK = [['#22386e', '#7f9ad2'], ['#1c2f5e', '#6580ba'], ['#182850', '#4f689e']] as const;
export const SNOW = ['#dce6fb', '#a9bce6'] as const;

/** A mountain: a dark side, a side in the light broken by ledges, and snow on its head. */
export function peak(kit: Kit, x: number, top: number, half: number, foot: number, [dark, lit]: readonly [string, string], cap: readonly [string, string] | null) {
  const high = foot - top;
  const at = (across: number, down: number): Point => [x + half * across, top + high * down];
  let body = shape([at(-1, 1), at(-.52, .55), at(-.3, .38), at(0, 0), at(.24, .3), at(.4, .42), at(1, 1)], dark)
    + shape([at(0, 0), at(.24, .3), at(.4, .42), at(1, 1), at(.2, 1), at(.08, .5)], lit, 'opacity=".34"');
  body += kit.repeat(44, () => {
    const down = kit.chance() ** 1.4;
    const [left, y] = at(down * kit.between(-.15, .8), down);
    return shape([[left, y], [left + half * kit.between(.04, .12), y + high * kit.between(.08, .2)], [left - half * kit.between(.02, .05), y + high * kit.between(.08, .16)]], lit, `opacity="${num(kit.between(.2, .7) * (1 - down * .8))}"`);
  });
  if (!cap) return body;
  return body + shape([at(0, 0), at(.24, .3), at(.12, .26), at(.06, .36), at(-.04, .24), at(-.16, .3), at(-.24, .3)], cap[0])
    + shape([at(0, 0), at(-.04, .24), at(-.16, .3), at(-.24, .3)], cap[1]);
}

/** A height for a hall to stand on. */
export const knoll = (x: number, y: number, half: number, colour: string) =>
  `<path d="M${num(x - half * 2)} ${num(y + half * 1.1)}Q${num(x - half * 1.1)} ${num(y + half * .3)} ${num(x - half * .7)} ${num(y - 2)}Q${num(x)} ${num(y - 12)} ${num(x + half * .7)} ${num(y - 2)}Q${num(x + half * 1.1)} ${num(y + half * .3)} ${num(x + half * 2)} ${num(y + half * 1.1)}Z" fill="${colour}"/>`;

/** A line without corners through the points: a stream's. */
export function flowing(points: readonly Point[]) {
  const middle = ([x0, y0]: Point, [x1, y1]: Point) => `${num((x0 + x1) / 2)} ${num((y0 + y1) / 2)}`;
  return `M${num(points[0][0])} ${num(points[0][1])}L${middle(points[0], points[1])}`
    + points.slice(1, -1).map((point, index) => `Q${num(point[0])} ${num(point[1])} ${middle(point, points[index + 2])}`).join('') + `L${num(points[points.length - 1][0])} ${num(points[points.length - 1][1])}`;
}

/** A rock with a face in the light. */
export function boulder(kit: Kit, x: number, y: number, wide: number, high: number, colour: string) {
  const [lean, dent] = [kit.between(-.12, .12), kit.between(.55, .8)];
  const at = (across: number, up: number): Point => [x + wide * across, y - high * up];
  const crown = at(lean, 1);
  return oval(x, y, wide * .62, high * .12, '#04050b', 'opacity=".5" filter="url(#soft4)"')
    + shape([at(-.5, 0), at(-.46, .5), at(-.26, dent + .16), crown, at(.28, dent), at(.48, .4), at(.5, 0)], colour)
    + shape([crown, at(.28, dent), at(.48, .4), at(.5, 0), at(.16, 0), at(.06, .5)], mix(colour, '#000000', .34))
    + shape([at(-.46, .5), at(-.26, dent + .16), crown, at(.06, .5), at(-.2, .46)], mix(colour, '#c4d2f4', .26))
    + kit.repeat(3, () => { const [across, up] = [kit.between(-.3, .3), kit.between(.1, .6)]; return line([at(across, up), at(across + kit.between(-.1, .1), up - .14)], mix(colour, '#000000', .5), 1.6, 'opacity=".7"'); });
}

/** Light broken on water, from its far edge to the eye. */
export function ripples(kit: Kit, top: number, count: number, colours: readonly string[], [left, right]: readonly [number, number] = [-60, WIDTH + 60], opacity = .55) {
  return kit.repeat(count, () => {
    const near = kit.chance() ** 1.5;
    const y = top + 4 + near * (1090 - top);
    return `<path d="M${num(kit.between(left, right))} ${num(y)}q${num(8 + near * 40)} ${num(-1 - near * 4)} ${num(16 + near * kit.between(40, 130))} 0" stroke="${kit.pick(colours)}" stroke-width="${num(1 + near * 3.4)}" stroke-linecap="round" fill="none" opacity="${num(kit.between(.12, opacity))}"/>`;
  });
}

/** A dirt way winding from the horizon to the eye, with ruts and stones. `at` says where its middle is, 0 far to 1 near. */
export function track(kit: Kit, colour: string, [farX, bendX, nearX]: readonly [number, number, number], [top, wide]: readonly [number, number] = [706, 520]) {
  const at = (near: number): Point => [(1 - near) ** 2 * farX + 2 * near * (1 - near) * bendX + near ** 2 * nearX, top + near ** 1.7 * (1140 - top)];
  const half = (near: number) => 5 + near ** 1.6 * wide / 2;
  const edges = Array.from({ length: 21 }, (_, index) => index / 20);
  const side = (share: number) => edges.map((near): Point => [at(near)[0] + half(near) * share, at(near)[1]]);
  const body = shape([...side(-1), ...side(1).reverse()], colour) + shape([...side(.5), ...side(1).reverse()], mix(colour, '#000000', .4), 'opacity=".5"')
    + [-.45, .42].map((share) => line(side(share), mix(colour, '#000000', .55), 9, 'opacity=".45" filter="url(#soft4)"')).join('')
    + kit.repeat(170, () => {
      const near = kit.chance() ** .8;
      const [x, y] = at(near);
      return oval(x + kit.between(-1, 1) * half(near), y, 1.5 + near * 15, .8 + near * 5.4, kit.vary(colour, .3), `opacity="${num(kit.between(.3, .85))}"`);
    });
  return { body, at, half };
}

/** Rows that run together at the horizon: furrows, planks or tiles. */
export function converging(kit: Kit, count: number, vanishing: Point, colours: readonly string[], spread = 230, foot = 1140) {
  return kit.repeat(count, (index) => {
    const x = vanishing[0] + (index - count / 2) * spread;
    return shape([[vanishing[0] + (index - count / 2) * 5, vanishing[1]], [vanishing[0] + (index + 1 - count / 2) * 5, vanishing[1]], [x + spread, foot], [x, foot]], colours[index % colours.length]);
  });
}

/** A fire in the open air or on a hearth. It burns at any hour. */
export function fire(kit: Kit, x: number, y: number, size: number) {
  const tongue = (across: number, high: number, wide: number, colour: string) =>
    `<path d="M${num(x + (across - wide) * size)} ${num(y)}Q${num(x + (across - wide * .9) * size)} ${num(y - high * .5 * size)} ${num(x + (across + kit.between(-8, 8)) * size)} ${num(y - high * size)}Q${num(x + (across + wide) * size)} ${num(y - high * .5 * size)} ${num(x + (across + wide) * size)} ${num(y)}Z" fill="${colour}"/>`;
  const [ember, flame, heart] = ['rgb(214,72,22)', 'rgb(255,146,38)', 'rgb(255,226,130)'];
  return glow(x, y - 40 * size, 420 * size, 300 * size, 'glow', .9)
    + `<path d="M${num(x - 70 * size)} ${num(y + 8 * size)}l${num(140 * size)} ${num(-14 * size)}M${num(x - 66 * size)} ${num(y - 8 * size)}l${num(134 * size)} ${num(18 * size)}" stroke="#20120e" stroke-width="${num(20 * size)}" stroke-linecap="round"/>`
    + tongue(-26, 74, 24, ember) + tongue(24, 88, 26, ember) + tongue(-4, 128, 34, ember) + tongue(-14, 74, 20, flame) + tongue(14, 86, 20, flame) + tongue(0, 54, 16, heart);
}

/** A table of rock. */
export function mesa(kit: Kit, x: number, top: number, half: number, foot: number) {
  return shape([[x - half * 1.4, foot], [x - half, top + 40], [x - half * .94, top], [x + half * .9, top - 6], [x + half, top + 50], [x + half * 1.3, foot]], '#4a4478')
    + shape([[x + half * .2, top], [x + half * .9, top - 6], [x + half, top + 50], [x + half * 1.3, foot], [x + half * .4, foot]], '#33305e')
    + kit.repeat(4, (index) => line([[x - half * (1 + index * .08), top + 30 + index * 34], [x + half * (.98 + index * .07), top + 26 + index * 34]], '#7f78a8', 3, 'opacity=".35"'));
}
