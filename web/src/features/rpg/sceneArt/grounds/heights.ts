import { downward, glow, line, num, outward, shape, type Kit, type Point } from '../kit';
import { fogOver, layer, skyWith, type SceneDrawing } from '../layers';
import { boulder, edgeOf, flowing, knoll, landBelow, peak, rolling, ROCK, SNOW, track } from '../landPieces';
import { farCity, pylon, wires } from '../landmarks';
import { mix } from '../light';
import { grass, pine } from '../plants';
import { keepsOwn, landmark, row, skyline, stand, treeOf } from '../scenery';
import { growthOf } from '../season';
import type { SceneView } from '../sceneView';
import { castle, haze } from '../skyPieces';
import { houseDefs, timberHouse } from '../timberHouse';
import { lantern } from '../townPieces';

/** A pine, with snow on it where it lies. */
const tree = (kit: Kit, view: SceneView, isSnowy: boolean, x: number, y: number, high: number, near = 0) => treeOf(kit, view, [x, y, high], () =>
  pine(kit, x, y, high, isSnowy ? mix('#1c2f5c', '#0c1730', near) : mix('#17294f', '#0a1428', near), isSnowy ? '#c4d2f2' : mix('#48689f', '#23405c', near)));

/** A narrow way under great peaks, a gorge beside it and a tower on the shoulder. */
export function drawMountain(view: SceneView): SceneDrawing {
  const isSnowy = growthOf(view).isSnowy;
  const isCyber = view.style === 'cyber';
  return {
    sky: skyWith(view, 560, (kit) => skyline(kit, view, [1010, 500], () => peak(kit, 1180, 170, 560, 760, ROCK[0], SNOW) + peak(kit, 1680, 250, 480, 760, ROCK[0], SNOW) + peak(kit, 520, 330, 520, 760, ROCK[0], SNOW), [1180, 400]) + haze(kit, 520, 220, .4)),
    far: layer(view, 2, (kit) => ({
      body: peak(kit, 1460, 350, 420, 800, ROCK[1], isSnowy ? SNOW : null) + peak(kit, 860, 450, 420, 800, ROCK[1], isSnowy ? SNOW : null) + peak(kit, 120, 420, 420, 800, ROCK[1], isSnowy ? SNOW : null)
        + (isCyber && keepsOwn(view, '') ? '' : knoll(1236, 560, 84, '#1c2f5e'))
        + landmark(kit, view, [1236, 566], 170, () => (isCyber ? pylon(kit, 1240, 540, 130) + pylon(kit, 1640, 510, 150) + wires([[1240, 446], [1640, 402], [1990, 330]], 40) : castle(kit, 1236, 560, .7)))
        + haze(kit, 600, 160, .34) + row(view, 46).map((index) => tree(kit, view, isSnowy, index * 44 - 20, 760 + kit.between(-22, 20), kit.between(60, 120))).join('') + fogOver(kit, view.sky),
    })),
    middle: layer(view, 3, (kit) => {
      const brow = (x: number) => 800 - 100 * Math.exp(-(((x - 1700) / 420) ** 2)) - 60 * Math.exp(-(((x - 60) / 360) ** 2)) + 9 * Math.sin(x / 70);
      const ground = isSnowy ? ['#8ea2d0', '#4a5a8c'] : ['#3b4a68', '#141a30'];
      const way = track(kit, isSnowy ? '#a9b9dc' : '#626278', [1200, 1330, 960], [744, 480]);
      return {
        defs: downward('ground', [0, ground[0]], [1, ground[1]]),
        body: landBelow(brow, 1140, 'url(#ground)') + edgeOf(brow, mix(ground[0], '#dce6fb', .5), 4, .6) + way.body
          + kit.repeat(90, () => { const x = kit.between(-40, 1960); const y = kit.between(brow(x) + 14, 1090); const size = 8 + (y - 700) / 11; return shape([[x - size, y], [x - size * .4, y - size * .5], [x + size * .4, y - size * .42], [x + size, y]], kit.vary(isSnowy ? '#7488b8' : '#4a5676', .24), 'opacity=".8"'); })
          + stand(view, [[1780, 742, 380, .3], [1640, 752, 280, .3], [1890, 770, 330, .4], [260, 790, 300, .3], [110, 800, 380, .4], [420, 812, 210, .3]], (at) => tree(kit, view, isSnowy, ...at))
          + cairn(kit, 1490, 820) + lantern(1492, 716, .42) + glow(1490, 824, 190, 44, 'glow', .7),
      };
    }),
    near: layer(view, 4, (kit) => ({ body: crag(kit, isSnowy) + (isSnowy ? '' : grass(kit, [1380, 1960], () => kit.between(1040, 1100), 120, 54, ['#101c30', '#1c3040', '#2e4a50'])) })),
  };
}

/** Stones laid on one another to mark the way. */
const cairn = (kit: Kit, x: number, y: number) => boulder(kit, x, y, 120, 40, '#4a5678') + boulder(kit, x + 4, y - 34, 90, 34, '#525e82') + boulder(kit, x - 4, y - 62, 64, 28, '#5a678c') + boulder(kit, x + 2, y - 84, 40, 22, '#64719a');

/** Rock close to the eye on both sides. */
function crag(kit: Kit, isSnowy: boolean) {
  const top = '#26304f';
  const wall = (points: readonly Point[], lit: readonly Point[]) => shape(points, '#0c1226') + shape(lit, top, 'opacity=".8"')
    + (isSnowy ? line(lit.slice(0, Math.ceil(lit.length / 2)), '#c4d2f2', 12, 'stroke-linecap="round" stroke-linejoin="round" opacity=".9"') : '');
  return wall([[1980, 430], [1890, 470], [1850, 600], [1790, 690], [1780, 850], [1700, 960], [1660, 1140], [1980, 1140]], [[1980, 440], [1892, 480], [1856, 604], [1798, 696], [1860, 700], [1900, 620], [1980, 560]])
    + wall([[-60, 760], [40, 800], [90, 900], [190, 960], [230, 1140], [-60, 1140]], [[-60, 770], [38, 808], [86, 906], [180, 966], [90, 980], [20, 900], [-60, 860]])
    + boulder(kit, 1580, 1100, 170, 100, '#2f3a5c') + boulder(kit, 330, 1100, 190, 84, '#2c3656');
}

/** Snowfields without an end: drifts, a cabin with smoke, sledge tracks. */
export function drawSnow(view: SceneView): SceneDrawing {
  const isCyber = view.style === 'cyber';
  return {
    sky: skyWith(view, 700, (kit) => skyline(kit, view, [1420, 560], () => peak(kit, 1500, 400, 460, 760, ROCK[0], SNOW) + peak(kit, 1100, 470, 420, 760, ROCK[0], SNOW) + peak(kit, 300, 450, 520, 760, ROCK[0], SNOW)) + haze(kit, 600, 160, .5)),
    far: layer(view, 2, (kit) => {
      const top = rolling(kit, 660, 22);
      const cabin = timberHouse(kit, { x: 14, z: 60, angle: 20, length: 9, width: 5.6, eave: 3.6, top: 7.4, floor: 0, upstairs: [], downstairs: [1.6, 7], door: 4.4, gable: [[2.8, 4.6, .4, .6]], chimney: [6.4, 1, 9], wall: '#6d5a58', side: '#5a4e58', roof: '#c4d2f2', lit: 1 });
      return {
        defs: houseDefs(kit) + cabin.defs,
        body: landBelow(top, 800, '#8297cc') + edgeOf(top, '#dce6fb', 4, .7) + row(view, 26).map((index) => { const x = index < 13 ? index * 52 - 30 : 1500 + (index - 13) * 38; return tree(kit, view, true, x, top(x) + 14, kit.between(60, 130)); }).join('')
          + landmark(kit, view, [1090, 694], 170, () => (isCyber ? farCity(kit, 1060, 690, 300, 90) + pylon(kit, 1180, 690, 190) + pylon(kit, 1660, 700, 240) + wires([[1180, 554], [1660, 528], [1990, 470]], 34) : ''))
          + cabin.body + cabin.shine + glow(1330, 706, 190, 44, 'glow', .8) + smoke(kit, 1410, 460) + fogOver(kit, view.sky),
      };
    }),
    middle: layer(view, 3, (kit) => {
      const [first, second] = [rolling(kit, 716, 12), rolling(kit, 820, 34)];
      const way = track(kit, '#93a7d8', [1330, 1140, 1040], [712, 330]);
      return {
        defs: downward('drift', [0, '#a3b5e2'], [.5, '#6f84ba'], [1, '#3c4c80']) + downward('nearer', [0, '#b4c4ea'], [.35, '#7f94c8'], [1, '#44558a']),
        body: landBelow(first, 1140, 'url(#drift)') + edgeOf(first, '#e6eefc', 4, .7) + landBelow(second, 1140, 'url(#nearer)') + edgeOf(second, '#e6eefc', 6, .6) + way.body
          + kit.repeat(70, () => `<path d="M${num(kit.between(-40, 1900))} ${num(kit.between(760, 1080))}q60 -9 ${num(kit.between(90, 220))} 0" stroke="#e6eefc" stroke-width="${num(kit.between(1.5, 5))}" stroke-linecap="round" fill="none" opacity="${num(kit.between(.12, .5))}"/>`)
          + stand(view, [[1720, 850, 420, .2], [1850, 872, 320, .2], [330, 850, 330, .2], [170, 870, 440, .2]], (at) => tree(kit, view, true, ...at)),
      };
    }),
    near: layer(view, 4, (kit) => ({
      defs: downward('foot', [0, '#8ca0d2'], [1, '#2c3a6a']),
      body: tree(kit, view, true, 1890, 1090, 620, .8) + `<path d="M1180 1140Q1380 990 1620 1010T1980 960V1140Z" fill="url(#foot)"/><path d="M1180 1140Q1380 990 1620 1010T1980 960" stroke="#dce6fb" stroke-width="6" fill="none" opacity=".6"/><path d="M-60 980Q200 960 420 1040T760 1140H-60Z" fill="url(#foot)"/><path d="M-60 980Q200 960 420 1040T760 1140" stroke="#dce6fb" stroke-width="6" fill="none" opacity=".6"/>`,
    })),
  };
}

/** Smoke from a chimney, going up and off with the wind. */
export const smoke = (kit: Kit, x: number, y: number, colour = '#c4d0ee') => kit.repeat(9, (index) =>
  `<ellipse cx="${num(x + index * index * 1.7 + kit.between(-5, 5))}" cy="${num(y - index * 21)}" rx="${num(9 + index * 5)}" ry="${num(8 + index * 3.6)}" fill="${colour}" opacity="${num(.42 - index * .04)}" filter="url(#soft4)"/>`);

/** Fire's own colours, the same at every hour. */
const LAVA = ['rgb(255,236,150)', 'rgb(255,160,50)', 'rgb(226,74,22)'] as const;

/** A stream of it, its heart the brightest. */
const stream = (points: readonly Point[], wide: number, glare = 1.7) => ([[LAVA[2], glare, ' opacity=".6" filter="url(#soft8)"'], [LAVA[2], 1, ''], [LAVA[1], .6, ''], [LAVA[0], .22, '']] as const)
  .map(([colour, share, more]) => `<path d="${flowing(points)}" stroke="${colour}" stroke-width="${num(wide * share)}" stroke-linecap="round" fill="none"${more}/>`).join('');

/** Black rock, a burning mountain and rivers of fire. */
export function drawVolcanic(view: SceneView): SceneDrawing {
  const ash = '#2a2438';
  const heat = outward('heat', [0, 'rgb(255,150,60)', .8], [.4, 'rgb(230,70,30)', .34], [1, 'rgb(200,40,30)', 0]);
  return {
    sky: layerWithHeat(view, heat),
    far: layer(view, 2, (kit) => ({
      defs: heat,
      body: peak(kit, 760, 520, 420, 800, ['#1c1a30', '#4a3c54'], null) + peak(kit, 1800, 480, 380, 800, ['#1c1a30', '#4a3c54'], null) + landBelow(rolling(kit, 690, 12, 22), 820, '#1a1830')
        + landmark(kit, view, [1040, 694], 220, () => (view.style === 'cyber' ? pylon(kit, 1620, 700, 220) + pylon(kit, 1010, 700, 170) + wires([[1010, 578], [1620, 540], [1990, 480]], 40) : '')) + haze(kit, 640, 130, .16) + fogOver(kit, view.sky),
    })),
    middle: layer(view, 3, (kit) => {
      const top = rolling(kit, 724, 10, 14);
      const plates = kit.repeat(120, () => {
        const near = kit.chance() ** 1.3;
        const [x, y, size] = [kit.between(-60, 1980), 748 + near * 340, 20 + near * 90];
        return shape([[x - size, y], [x - size * .5, y - size * .26], [x + size * .4, y - size * .3], [x + size, y - size * .04], [x + size * .5, y + size * .2], [x - size * .5, y + size * .22]], kit.vary(ash, .22), 'stroke="#0a0812" stroke-width="2"');
      });
      return {
        defs: heat + downward('ground', [0, '#2c2640'], [1, '#0a0814']),
        body: landBelow(top, 1140, 'url(#ground)') + plates + `<ellipse cx="1320" cy="850" rx="620" ry="170" fill="url(#heat)"/>`
          + stream([[1180, 716], [1230, 752], [1170, 800], [1300, 850], [1240, 920], [1440, 1010], [1400, 1140]], 40) + stream([[1300, 850], [1480, 880], [1640, 950], [1980, 990]], 24) + stream([[1170, 800], [960, 840], [760, 850]], 13)
          + boulder(kit, 1600, 860, 190, 130, '#2c2740') + boulder(kit, 1720, 900, 150, 80, '#262238') + boulder(kit, 540, 880, 200, 110, '#262238') + boulder(kit, 1010, 800, 90, 60, '#2c2740')
          + deadTrunk(1810, 860, 1.1) + deadTrunk(300, 840, .9),
      };
    }),
    near: layer(view, 4, (kit) => ({
      defs: heat,
      body: `<ellipse cx="1400" cy="1140" rx="760" ry="190" fill="url(#heat)" opacity=".6"/>` + crag(kit, false)
        + kit.repeat(60, () => `<circle cx="${num(kit.between(700, 1900))}" cy="${num(kit.between(300, 1060))}" r="${num(kit.between(1.4, 4.4))}" fill="${kit.pick(LAVA)}" opacity="${num(kit.between(.4, 1))}"/>`),
    })),
  };
}

function layerWithHeat(view: SceneView, heat: string) {
  const plain = skyWith(view, 520, (kit) => skyline(kit, view, [700, 540], () => '') + `<ellipse cx="1290" cy="300" rx="560" ry="330" fill="url(#heat)"/>` + smoke(kit, 1290, 250, '#4a4058').replaceAll('url(#soft4)', 'url(#soft16)').replace(/r([xy])="([\d.]+)"/g, (_, axis: string, size: string) => `r${axis}="${num(Number(size) * 3.4)}"`)
    + peak(kit, 1290, 250, 620, 780, ['#201c38', '#5c4660'], null) + shape([[1216, 312], [1250, 262], [1330, 258], [1372, 316], [1300, 332]], LAVA[1])
    + stream([[1290, 300], [1270, 380], [1310, 450], [1250, 540], [1290, 640], [1200, 740]], 13)
    + stream([[1340, 310], [1390, 420], [1370, 500], [1450, 600], [1480, 740]], 9) + haze(kit, 600, 160, .2));
  return () => plain().replace('</defs>', `${heat}</defs>`);
}

const deadTrunk = (x: number, y: number, size: number) => `<g transform="translate(${x} ${y}) scale(${size})">`
  + shape([[-22, 0], [-10, -120], [-16, -230], [-4, -226], [4, -150], [18, 0]], '#100d18') + line([[-6, -130], [40, -190], [44, -240]], '#100d18', 9) + line([[-10, -170], [-56, -220], [-60, -262]], '#100d18', 8) + line([[40, -190], [78, -206]], '#100d18', 5) + '</g>';
