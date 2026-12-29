import { downward, glow, line, num, type Kit } from '../kit';
import { fogOver, layer, leafFrame, plain, skyWith, type SceneDrawing } from '../layers';
import { boulder, converging, edgeOf, knoll, landBelow, rolling, track } from '../landPieces';
import { farCity, pylon, signpost, standingStone, turbine, windmill, wires } from '../landmarks';
import { mix } from '../light';
import { DISTANT_GREENS, flowers, grass, leaves, oldTree, type Clump } from '../plants';
import { keepsOwn, landmark, roofed, skyline, stand, treeOf } from '../scenery';
import { growthOf } from '../season';
import type { SceneView } from '../sceneView';
import { castle, haze, spire } from '../skyPieces';
import { houseDefs, timberHouse, type HousePlan } from '../timberHouse';
import { fencePost, lantern, rail } from '../townPieces';

type Growth = ReturnType<typeof growthOf>;
/** Open land in its season: far, middle and near. */
const turf = (growth: Growth, view: SceneView) => growth.isSnowy ? ['#8ea2d0', '#6d80b4', '#3e4c7c'] as const
  : view.season === 'late_autumn' || view.season === 'winter' ? ['#3f4252', '#2f3040', '#12131f'] as const
    : view.season === 'early_autumn' ? ['#454a48', '#33383a', '#12151c'] as const : ['#2f4c4c', '#213a38', '#0a1418'] as const;

const HOUSE: Omit<HousePlan, 'x' | 'z'> = {
  length: 9, width: 5.6, eave: 5, top: 9, floor: 2.7, posts: [3, 6], upstairs: [1.6, 4.4, 7.2], downstairs: [1.6, 7.2], door: 4.4,
  gable: [[2.8, 6, .4, .6], [1.6, 1.7, .45, .65], [4, 1.7, .45, .65]], chimney: [6.4, 1, 10.4], wall: '#8d7f8c', side: '#6d6880', roof: '#38406a', lit: .9,
};

/** Crests behind one another, each a little nearer. */
function crests(kit: Kit, growth: Growth, lines: readonly (readonly [y: number, swell: number, colour: string])[], between = '') {
  return lines.map(([y, swell, colour], index) => {
    const top = rolling(kit, y, swell);
    const shade = growth.isSnowy ? mix(colour, '#a4b6e0', .55) : colour;
    return landBelow(top, 880, shade) + edgeOf(top, mix(shade, '#b6caf4', .4), 3, .5)
      + (growth.isSnowy ? '' : leaves(kit, Array.from({ length: 9 }, (_, index): Clump => [index * 230 + kit.between(-90, 90), 0, 46, 13, 40]).map(([x, , rx, ry, count]) => [x, top(x) + 4, rx, ry, count]), DISTANT_GREENS, [3, 8]))
      + haze(kit, y, 120, .16) + (index === lines.length - 2 ? between : '');
  }).join('');
}

const isCyber = (view: SceneView) => view.style === 'cyber';

/** What shows on the horizon: a hall on a height, or the great city's towers. */
const horizon = (kit: Kit, view: SceneView, x: number, y: number) => skyline(kit, view, [x, y], () => (
  isCyber(view) ? farCity(kit, x, y + 90, 560, 210) : knoll(x, y, 100, '#26407c') + castle(kit, x, y, .8) + spire(kit, x - 190, y + 90, 22, 70, 44, 1)));

/** A mast line across the land in a world of machines. */
const masts = (kit: Kit) => {
  const feet = [[1010, 664, 120], [1240, 676, 170], [1560, 700, 260]] as const;
  return wires([[860, 560], ...feet.map(([x, y, high]) => [x, y - high * .72] as const), [1990, 420]], 26) + feet.map(([x, y, high]) => pylon(kit, x, y, high)).join('');
};

/** An open road between the places: country on both sides, a sign, and a lit house a good way on. */
export function drawRoad(view: SceneView): SceneDrawing {
  const growth = growthOf(view);
  const land = turf(growth, view);
  return {
    sky: skyWith(view, 700, (kit) => crests(kit, growth, [[540, 40, '#26407c'], [606, 30, '#1f3568']], horizon(kit, view, 1440, 530))),
    far: layer(view, 2, (kit) => {
      const top = rolling(kit, 664, 20);
      const house = timberHouse(kit, roofed<HousePlan>(view, { ...HOUSE, x: 12.5, z: 66, angle: 24 }));
      return {
        defs: houseDefs(kit) + house.defs,
        body: landBelow(top, 780, land[0]) + edgeOf(top, mix(land[0], '#b6caf4', .3), 3, .5)
          + leaves(kit, [[1360, 640, 70, 40, 160], [1500, 650, 60, 34, 120], [260, 650, 190, 40, 260], [560, 662, 120, 24, 140], [1800, 640, 140, 46, 240]], growth.isSnowy ? ['#5f74a8', '#8297c8', '#a8b9e0'] : DISTANT_GREENS, [5, 11], growth.rim)
          + (isCyber(view) ? masts(kit) : '') + (keepsOwn(view, 'signpost') ? '' : landmark(kit, view, [1070, 700], 190, () => '')) + house.body + house.shine + glow(1300, 690, 150, 40, 'glow', .6) + fogOver(kit, view.sky),
      };
    }),
    middle: layer(view, 3, (kit) => {
      const ground = plain('ground', land);
      const way = track(kit, growth.isSnowy ? '#a3b3d8' : '#6a5a5e', [1236, 1640, 900], [704, 620]);
      const look = { greens: growth.leaves, rim: growth.isSnowy ? growth.rim : ['#8fb0c8'], bare: growth.isBare };
      return {
        defs: ground.defs,
        body: ground.body + grass(kit, [-40, 1960], (x) => 716 + Math.abs(Math.sin(x * 3)) * 60, 260, 16, [land[0], land[1], mix(land[0], '#a8c0d8', .25)]) + way.body
          + stand(view, [[1660, 776, 560], [330, 760, 420]], (tree) => treeOf(kit, view, tree, () => oldTree(kit, ...tree, look)))
          + leaves(kit, [[1640, 776, 150, 24, 180], [470, 770, 160, 26, 190]], growth.leaves, [5, 11], look.rim)
          + rail([1440, 752], [1590, 792], 11) + rail([1440, 772], [1590, 818], 11) + rail([1590, 792], [1800, 852], 14) + rail([1590, 818], [1800, 886], 14)
          + fencePost(kit, 1440, 790, 58, 13) + fencePost(kit, 1590, 850, 84, 17) + fencePost(kit, 1800, 930, 114, 23)
          + (keepsOwn(view, 'signpost') ? signpost(kit, 930, 838, 250) + lantern(952, 640, .5) + glow(948, 846, 210, 50, 'glow', .7) : ''),
      };
    }),
    near: layer(view, 4, (kit) => ({ body: verge(kit, growth, view) + leafFrame(kit, growth, { top: true, side: true }) })),
  };
}

/** What grows before the eye sinks away towards the middle, where one looks through. */
const right = (kit: Kit, from: number, down = 110) => (x: number) => kit.between(1046, 1096) + down * (1 - Math.min(1, (x - from) / 460));
const left = (kit: Kit, to: number, down = 110) => (x: number) => kit.between(1046, 1096) + down * (1 - Math.min(1, (to - x) / 460));

/** The grass and stones at one's feet. */
function verge(kit: Kit, growth: Growth, view: SceneView) {
  const blades = growth.isSnowy ? ['#7084b6', '#93a6d2', '#b9c8ea'] : view.season === 'late_autumn' || view.season === 'winter' ? ['#1c1a20', '#2e2828', '#4a3c30'] : ['#0a1418', '#12241f', '#1e3a2c', '#2f5638'];
  return boulder(kit, 1600, 1080, 210, 120, '#39415e') + boulder(kit, 1760, 1096, 150, 80, '#333a56')
    + grass(kit, [1240, 1980], right(kit, 1240), 360, 90, blades) + grass(kit, [-60, 760], left(kit, 760), 320, 84, blades)
    + (growth.hasFlowers ? flowers(kit, [1660, 1010, 260, 46, 40], growth.flowers, [4, 9]) + flowers(kit, [300, 1020, 280, 36, 34], growth.flowers, [4, 8]) : '');
}

/** What stands on a field in its season. */
const crop = (view: SceneView, growth: Growth) => growth.isSnowy ? { rows: ['#7f93c4', '#9db0da'], ears: [] as string[] }
  : view.season === 'summer' || view.season === 'early_autumn' || view.season === 'none' ? { rows: ['#6b5638', '#7d6540'], ears: ['#8a6c38', '#b08a44', '#d2ab5a', '#ecca7c'] }
    : view.season === 'late_autumn' || view.season === 'winter' ? { rows: ['#3a2f34', '#4a3c3e'], ears: [] } : { rows: ['#3a3a34', '#2c4a38'], ears: ['#2a5238', '#3a6c42', '#579050'] };

/** Tilled land: rows to the horizon, a farm with a mill, and the crop before the eye. */
export function drawFields(view: SceneView): SceneDrawing {
  const growth = growthOf(view);
  const land = turf(growth, view);
  const { rows, ears } = crop(view, growth);
  return {
    sky: skyWith(view, 640, (kit) => crests(kit, growth, [[590, 34, '#284480'], [636, 24, '#20386c']])
      + skyline(kit, view, [1000, 580], () => (isCyber(view) ? farCity(kit, 1000, 660, 520, 170) : spire(kit, 940, 640, 26, 84, 50, 2)))),
    far: layer(view, 2, (kit) => {
      const farm = timberHouse(kit, roofed<HousePlan>(view, { ...HOUSE, x: 17, z: 58, angle: 18, length: 11 }));
      const barn = timberHouse(kit, roofed<HousePlan>(view, { ...HOUSE, x: 29, z: 56, angle: 30, upstairs: [], downstairs: [], gable: [], door: 3, chimney: undefined, wall: '#6d4a40', side: '#583a36' }));
      const top = rolling(kit, 676, 10);
      return {
        defs: houseDefs(kit) + farm.defs + barn.defs,
        body: landBelow(top, 780, land[0])
          + leaves(kit, Array.from({ length: 12 }, (_, index): Clump => [index * 170, 676, 90, 18, 80]), growth.isSnowy ? ['#5f74a8', '#8297c8', '#a8b9e0'] : DISTANT_GREENS, [4, 9], growth.rim)
          + landmark(kit, view, [1210, 690], 210, () => (isCyber(view) ? turbine(kit, 1150, 690, 300) + turbine(kit, 1330, 690, 210) + turbine(kit, 1010, 690, 180) : windmill(kit, 1210, 690, 210)))
          + barn.body + barn.shine + farm.body + farm.shine + glow(1480, 700, 200, 40, 'glow', .6) + fogOver(kit, view.sky),
      };
    }),
    middle: layer(view, 3, (kit) => {
      const ground = plain('ground', land);
      const field = converging(kit, 72, [1180, 706], rows);
      const standing = ears.length ? kit.repeat(1500, () => {
        const near = kit.chance() ** 1.3;
        const y = 712 + near * 400;
        return `<path d="M${num(kit.between(-40, 1960))} ${num(y)}q${num(kit.between(-3, 6) * (1 + near * 2))} ${num(-6 - near * 26)} ${num(kit.between(1, 9) * (1 + near * 2))} ${num(-10 - near * 46)}" stroke="${kit.pick(ears)}" stroke-width="${num(1.2 + near * 3.4)}" stroke-linecap="round" fill="none" opacity="${num(kit.between(.5, 1))}"/>`;
      }) : '';
      const way = track(kit, growth.isSnowy ? '#a3b3d8' : '#66575a', [1186, 1120, 900], [706, 380]);
      return {
        defs: ground.defs + downward('nearer', [0, '#070a16', 0], [1, '#070a16', .8]),
        body: ground.body + field + standing + way.body + `<path d="M-60 860H1980V1140H-60Z" fill="url(#nearer)"/>` + scarecrow(kit, 1560, 856, 1),
      };
    }),
    near: layer(view, 4, (kit) => ({
      body: (ears.length ? grass(kit, [1120, 1980], right(kit, 1120, 150), 480, 190, ears.map((colour) => mix(colour, '#0a0c1a', .3))) + grass(kit, [-60, 700], left(kit, 700, 150), 370, 170, ears.map((colour) => mix(colour, '#0a0c1a', .3))) : verge(kit, growth, view))
        + leafFrame(kit, growth, { top: true }),
    })),
  };
}

const scarecrow = (kit: Kit, x: number, y: number, size: number) => `<g transform="translate(${num(x)} ${num(y)}) scale(${size}) rotate(${num(kit.between(-5, 5))})">`
  + line([[0, 0], [0, -190]], '#3a261c', 9) + line([[-76, -132], [76, -140]], '#3a261c', 8)
  + '<path d="M-62 -146L62 -152L70 -118L34 -112L42 -40L10 -52L-12 -36L-38 -46L-30 -110L-66 -108Z" fill="#4a3a4e" stroke="#1a1220" stroke-width="2"/><circle cy="-176" r="19" fill="#a58a62" stroke="#3a2a1c" stroke-width="2"/><path d="M-36 -186Q0 -200 36 -186L20 -192Q14 -226 -4 -226Q-16 -222 -20 -192Z" fill="#2e2434"/></g>';

/** High open country: crest behind crest, old stones, and a way over the top. */
export function drawHills(view: SceneView): SceneDrawing {
  const growth = growthOf(view);
  const land = turf(growth, view);
  return {
    sky: skyWith(view, 860, (kit) => crests(kit, growth, [[450, 80, '#34549a'], [540, 70, '#294684']], horizon(kit, view, 1500, 440))),
    far: layer(view, 2, (kit) => ({
      body: crests(kit, growth, [[600, 74, '#223c72'], [660, 58, '#1b3260']])
        + landmark(kit, view, [1262, 650], 200, () => (isCyber(view) ? turbine(kit, 1180, 640, 260) + turbine(kit, 1390, 660, 330) + turbine(kit, 640, 650, 220) : kit.repeat(7, (index) => standingStone(kit, 1130 + index * 44, 640 - Math.sin(index / 6 * Math.PI) * 18, 17, kit.between(46, 74)))))
        + fogOver(kit, view.sky),
    })),
    middle: layer(view, 3, (kit) => {
      const brow = (x: number) => 790 - 96 * Math.exp(-(((x - 1450) / 480) ** 2)) + 14 * Math.sin(x / 160);
      const way = track(kit, growth.isSnowy ? '#a3b3d8' : '#5f5558', [1330, 1010, 1010], [708, 420]);
      const look = { greens: growth.leaves, rim: growth.isSnowy ? growth.rim : ['#8fb0c8'], bare: growth.isBare };
      return {
        defs: downward('ground', [0, land[0]], [.3, land[1]], [1, land[2]]),
        body: landBelow(brow, 1140, 'url(#ground)') + edgeOf(brow, mix(land[0], '#c4d4f6', .45), 4, .6) + way.body
          + grass(kit, [-40, 1960], (x) => brow(x) + 8 + Math.abs(Math.sin(x * 7)) * 90, 420, 22, [land[1], land[0], mix(land[0], '#a8c0d8', .3)])
          + stand(view, [[1590, 724, 400]], (tree) => treeOf(kit, view, tree, () => oldTree(kit, ...tree, look))) + boulder(kit, 1730, 790, 150, 90, '#4a5478') + boulder(kit, 1830, 826, 110, 60, '#434c70') + boulder(kit, 700, 850, 130, 70, '#434c70')
          + (keepsOwn(view, 'stones') ? standingStone(kit, 1420, 760, 62, 190) + standingStone(kit, 1300, 800, 50, 130) : ''),
      };
    }),
    near: layer(view, 4, (kit) => ({ body: verge(kit, growth, view) + leafFrame(kit, growth, { side: true }) })),
  };
}
