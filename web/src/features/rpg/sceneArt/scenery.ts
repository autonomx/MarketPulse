import { type Kit, type Point } from './kit';
import { knoll, landBelow, mesa, peak, rolling, ROCK, SNOW } from './landPieces';
import { farCity, obelisk, pylon, signpost, standingStone, turbine, watchtower, windmill } from './landmarks';
import { mix } from './light';
import { leaves, limb, oldTree, palm, pine } from './plants';
import { growthOf } from './season';
import type { SceneView } from './sceneView';
import { castle, spire } from './skyPieces';

/**
 * The pieces a world's scenery picks (`rules/places/scenery_pieces.py`), drawn. `plain` is the ground's own drawing: it
 * stands for no choice, and for a word this version can't draw.
 */
type Plain = () => string;
type Draw = () => string;
const pieceOr = (view: SceneView, part: string, drawings: Readonly<Record<string, Draw>>, plain: Plain) => {
  const word = view.scenery?.[part] ?? '';
  return (Object.hasOwn(drawings, word) ? drawings[word] : plain)();
};
const nothing: Draw = () => '';

/** What stands far off against the sky: towers at `at`, and a wide range around `wide`. */
export function skyline(kit: Kit, view: SceneView, at: Point, plain: Plain, wide: Point = at) {
  const [x, y] = wide;
  const foot = y + 150;
  const snow = growthOf(view).isSnowy;
  return pieceOr(view, 'skyline', {
    none: nothing,
    hills: () => landBelow(rolling(kit, y - 60, 56), foot, snow ? '#7f93c4' : '#2c4a86') + landBelow(rolling(kit, y - 10, 40), foot, snow ? '#7488b8' : '#264078'),
    peaks: () => peak(kit, x + 330, y - 150, 330, foot, ROCK[0], SNOW) + peak(kit, x - 340, y - 130, 320, foot, ROCK[0], SNOW) + peak(kit, x, y - 240, 400, foot, ROCK[0], SNOW),
    mesas: () => ([[x, y - 90, 200], [x + 360, y - 50, 150], [x - 400, y - 60, 180]] as const).map(([middle, top, half]) => mesa(kit, middle, top, half, foot)).join(''),
    keep: () => knoll(at[0], at[1], 210, '#26407c') + castle(kit, at[0], at[1], .9),
    spires: () => ([[-120, 96, 60], [-62, 150, 90], [0, 210, 120], [54, 130, 84], [112, 172, 96], [168, 84, 56]] as const).map(([out, high, cone]) => spire(kit, at[0] + out, at[1] + 60, 26, high, cone, 3)).join(''),
    city: () => farCity(kit, x, y + 60, 620, 230),
  }, plain);
}

export interface TreeLook {
  greens?: readonly string[];
  rim?: readonly string[];
}

/** One tree of the kind that grows there. Far, small ones are drawn with a few strokes. */
export function treeOf(kit: Kit, view: SceneView, [x, y, high]: readonly [number, number, number], plain: Plain, look: TreeLook = {}) {
  const growth = growthOf(view);
  const greens = look.greens ?? growth.leaves;
  const rim = growth.isSnowy ? growth.rim : look.rim ?? ['#8fb0c8'];
  const isFar = high < 170;
  const small = (isBare: boolean) => limb([[x, y], [x + high * .02, y - high * .5], [x - high * .04, y - high * .85]], high * .06)
    + (isBare ? limb([[x, y - high * .4], [x + high * .22, y - high * .8]], high * .035) + limb([[x, y - high * .5], [x - high * .2, y - high * .72]], high * .03)
      : leaves(kit, [[x, y - high * .68, high * .3, high * .3, 26]], greens, [high * .06, high * .12], rim));
  return pieceOr(view, 'trees', {
    none: nothing,
    broadleaf: () => isFar ? small(growth.isBare) : oldTree(kit, x, y, high, { greens, rim, bare: growth.isBare }),
    pine: () => pine(kit, x, y, high * 1.1, ...(growth.isSnowy ? ['#1c2f5c', '#c4d2f2'] as const : [mix(greens[1], '#0c1a38', .5), mix(greens[3], '#48689f', .5)] as const)),
    palm: () => palm(kit, x, y, high, kit.between(-.2, .2)),
    dead: () => isFar ? small(true) : oldTree(kit, x, y, high, { greens, bare: true, bark: '#3a3440' }),
  }, plain);
}

const DENSITY: Readonly<Record<string, number>> = { sparse: 2, dense: .6 };

/** Where the trees of a row of `count` stand, by the world's density: 0, 1, 2 … when it is plain. */
export function row(view: SceneView, count: number): number[] {
  const word = view.scenery?.density ?? '';
  const step = Object.hasOwn(DENSITY, word) ? DENSITY[word] : 1;
  return Array.from({ length: Math.ceil(count / step) }, (_, index) => index * step);
}

/** The trees that stand out singly: every other one (a lone one is a young one), or each with a lower one behind it. */
export function stand<At extends readonly [x: number, y: number, high: number, ...rest: number[]]>(view: SceneView, trees: readonly At[], draw: (tree: At) => string) {
  const word = view.scenery?.density;
  const behind = word === 'dense' ? trees.map((tree) => [tree[0] - tree[2] * .34, tree[1] - 10, tree[2] * .62, ...tree.slice(3)] as unknown as At) : [];
  const few = trees.length > 1 ? trees.filter((_, index) => index % 2 === 0) : trees.map((tree) => [tree[0], tree[1], tree[2] * .6, ...tree.slice(3)] as unknown as At);
  return [...behind, ...(word === 'sparse' ? few : trees)].map(draw).join('');
}

/** The one thing standing in the middle distance, on the ground at `x`, `y`. */
export function landmark(kit: Kit, view: SceneView, [x, y]: Point, high: number, plain: Plain) {
  return pieceOr(view, 'landmark', {
    none: nothing,
    stones: () => kit.repeat(6, (index) => standingStone(kit, x + (index - 2.5) * high * .19, y - Math.sin((index / 5) * Math.PI) * high * .06, high * .085, high * kit.between(.26, .4))),
    signpost: () => signpost(kit, x, y, high * .5),
    obelisk: () => obelisk(x, y, high * .9),
    windmill: () => windmill(kit, x, y, high),
    watchtower: () => watchtower(kit, x, y, high * .95),
    pylon: () => pylon(kit, x, y, high * 1.1),
    turbine: () => turbine(kit, x, y, high * 1.3),
  }, plain);
}

/** Whether the place keeps a landmark of its own that is `word`. */
export const keepsOwn = (view: SceneView, word: string) => {
  const chosen = view.scenery?.landmark ?? '';
  return chosen === word || !LANDMARKS.has(chosen);
};
const LANDMARKS = new Set(['none', 'stones', 'signpost', 'obelisk', 'windmill', 'watchtower', 'pylon', 'turbine']);

const ROOFS: Readonly<Record<string, string>> = { thatch: '#8a7040', tile: '#8a4632', slate: '#3c4a5e', turf: '#4a6a38', copper: '#4a8a78' };

/** A house under the world's roofs. Snow lies on any of them. */
export function roofed<Plan extends { roof?: string }>(view: SceneView, plan: Plan): Plan {
  if (growthOf(view).isSnowy) return { ...plan, roof: '#a9b9dc' };
  const word = view.scenery?.roofs ?? '';
  return Object.hasOwn(ROOFS, word) ? { ...plan, roof: ROOFS[word] } : plan;
}

