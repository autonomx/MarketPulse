import { downward, glow, line, num, outward, shape, WIDTH, type Kit, type Point } from '../kit';
import { mix } from '../light';
import { fogOver, layer, leafFrame, skyWith, type SceneDrawing } from '../layers';
import { grass, leaves, limb, oldTree, type Clump } from '../plants';
import { row, skyline, stand, treeOf } from '../scenery';
import { growthOf } from '../season';
import type { SceneView } from '../sceneView';
import { haze } from '../skyPieces';
import { lantern } from '../townPieces';

const FAR_LEAVES = ['#12264a', '#1a3560', '#264878', '#3a6292'];
const MIDDLE_LEAVES = ['#0c1c2c', '#14303a', '#1e463e', '#2f6248', '#478254'];

/** Old trees around a path and a still pool; a jungle adds vines and great leaves. */
export function drawGrove(view: SceneView): SceneDrawing {
  const growth = growthOf(view);
  const isJungle = view.ground === 'jungle';
  const seasonal = !growth.isDyed && (view.season === 'none' || view.season === 'summer' || isJungle) ? MIDDLE_LEAVES : growth.leaves.map((colour) => mix(colour, '#16284a', .3));
  return {
    sky: skyWith(view, 1180, (kit) => skyline(kit, view, [1100, 400], () => '') + `<path d="M-60 500Q300 380 640 470T1300 430T1980 490V760H-60Z" fill="#2c4a86"/>`
      + leaves(kit, Array.from({ length: 13 }, (_, index): Clump => [index * 165 - 30, 450 + (index % 3) * 24, 130, 66, 130]), ['#28447c', '#345490', '#4468a6', '#5a80bc'], [6, 13])
      + haze(kit, 430, 200, .5)),
    far: layer(view, 2, (kit) => {
      const trunks = row(view, 26).map((index) => {
        const x = index * 78 - 40 + kit.between(-30, 30);
        if (x > 960 && x < 1260) return '';
        const wide = kit.between(14, 34);
        return shape([[x - wide * .8, 720], [x - wide * .45, 420], [x - wide * .5, -20], [x + wide * .5, -20], [x + wide * .45, 420], [x + wide * .8, 720]], kit.pick(['#1c3260', '#223b6c', '#1a2c56']));
      }).join('');
      const crowns = Array.from({ length: 15 }, (_, index): Clump => [index * 140 - 20, kit.between(20, 170) + (Math.abs(index - 8) < 2 ? -70 : 0), 150, 100, growth.isBare && !isJungle ? 24 : 150]);
      const beams = view.light === 'night' ? .16 : .3;
      const shafts = [[1010, 150], [1120, 90], [1220, 170]].map(([x, wide]) => shape([[x, -40], [x + wide * .5, -40], [x + wide * 1.6 - 260, 760], [x - 260, 760]], 'url(#shaft)', `opacity="${beams}" filter="url(#soft16)"`)).join('');
      return {
        defs: downward('shaft', [0, '#cfe0ff', .9], [.7, '#cfe0ff', .35], [1, '#cfe0ff', 0]),
        body: trunks + leaves(kit, crowns, FAR_LEAVES, [8, 17], ['#7ba0cc'])
          + leaves(kit, Array.from({ length: 16 }, (_, index): Clump => [index * 130 - 20, 690, 110, 46, 110]), FAR_LEAVES, [6, 13], growth.isSnowy ? growth.rim : [])
          + haze(kit, 500, 240, .4) + shafts + fogOver(kit, view.sky),
      };
    }),
    middle: layer(view, 3, (kit) => {
      const look = { greens: seasonal, rim: growth.isSnowy ? growth.rim : ['#7fb48a', '#9ac0d8'], bare: growth.isBare && !isJungle };
      const ground = growth.isSnowy ? ['#8fa4d0', '#5f74a8', '#34416e'] : ['#1d3a3c', '#142a2c', '#070e14'];
      const path = growth.isSnowy ? '#b4c4e6' : '#4a4a58';
      const pebbles = kit.repeat(150, () => {
        const down = kit.chance() ** 1.4;
        const y = 712 + down * 380;
        const x = 1150 - down * 260 + kit.between(-1, 1) * (18 + down * 230);
        return `<ellipse cx="${num(x)}" cy="${num(y)}" rx="${num(3 + down * 20)}" ry="${num(1.4 + down * 7)}" fill="${kit.vary('#5c6078', .3)}" opacity="${num(kit.between(.3, .8))}"/>`;
      });
      return {
        defs: downward('floor', [0, ground[0]], [.3, ground[1]], [1, ground[2]]) + downward('pool', [0, '#9fbcf0'], [.4, '#4a6cae'], [1, '#16264c']) + outward('dapple', [0, '#cfe0ff', .5], [1, '#cfe0ff', 0]),
        body: `<path d="M-60 706Q500 676 980 712T1980 700V1140H-60Z" fill="url(#floor)"/>`
          + `<path d="M1132 706Q1150 780 960 860T560 1140H1240Q1230 940 1190 820T1172 706Z" fill="${path}" opacity=".75"/>${pebbles}`
          + `<path d="M1330 800Q1500 752 1720 770T1980 800V930Q1700 960 1500 910T1330 800Z" fill="url(#pool)"/>`
          + kit.repeat(46, () => { const y = kit.between(792, 910); return `<path d="M${num(kit.between(1420, 1940))} ${num(y)}h${num(kit.between(20, 90))}" stroke="#d8e6ff" stroke-width="${num((y - 740) / 60)}" opacity="${num(kit.between(.15, .6))}"/>`; })
          + `<ellipse cx="1150" cy="760" rx="260" ry="60" fill="url(#dapple)"/>`
          + stand(view, [[1500, 790, 800], [820, 760, 620], [1790, 810, 860], [250, 800, 840]], (tree) => treeOf(kit, view, tree, () => oldTree(kit, ...tree, look), look))
          + leaves(kit, [[1420, 790, 80, 34, 160], [1620, 772, 90, 30, 160], [760, 772, 110, 40, 200], [930, 742, 60, 26, 100], [420, 800, 150, 56, 260], [1880, 800, 90, 40, 170]], seasonal, [8, 16], look.rim)
          + grass(kit, [-20, 1080], (x) => 800 + Math.abs(x - 500) * .06 + kit.between(-30, 60), 420, 34, [seasonal[1], seasonal[2], seasonal[3]])
          + line([[1262, 806], [1258, 590], [1204, 572]], '#241a20', 12, 'stroke-linejoin="round"') + lantern(1206, 574, .62) + glow(1210, 800, 230, 50, 'glow', .8)
          + (isJungle ? vines(kit) : ''),
      };
    }),
    near: layer(view, 4, (kit) => ({
      defs: outward('petal-light', [0, '#7fd4ff', .9 * kit.light.lamps], [.3, '#3f8fff', .35 * kit.light.lamps], [1, '#2f6fff', 0]) + downward('floor-near', [0, '#0a1430', 0], [1, '#040818', .95]),
      body: `<rect x="-60" y="800" width="${WIDTH + 120}" height="340" fill="url(#floor-near)"/>` + ferns(kit, growth.isSnowy) + (growth.isSnowy ? '' : glowFlowers(kit))
        + leafFrame(kit, isJungle ? { ...growth, isBare: false } : growth, { top: true, bush: true }) + (isJungle ? greatLeaves(kit) : ''),
    })),
  };
}

function ferns(kit: Kit, isSnowy: boolean) {
  return kit.repeat(30, (index) => {
    const [x, y, size] = [kit.between(560, 1920), kit.between(1040, 1110), kit.between(.8, 1.7)];
    const blades = Array.from({ length: 9 }, (_, at) => {
      const turn = (at - 4) * .27 + kit.between(-.08, .08);
      const long = 140 * size;
      const [right, up] = [Math.sin(turn) * long, Math.cos(turn) * long];
      return `M${num(x)} ${num(y)}Q${num(x + right * .3)} ${num(y - long * .7)} ${num(x + right)} ${num(y - up)}Q${num(x + right * .5 + 8)} ${num(y - long * .5)} ${num(x + 7)} ${num(y)}Z`;
    }).join('');
    return `<path d="${blades}" fill="${index % 3 ? '#0a1a26' : isSnowy ? '#7e96b4' : '#16383c'}"/>`;
  });
}

const glowFlowers = (kit: Kit) => kit.repeat(15, () => {
  const [x, y, size] = [kit.between(760, 1840), kit.between(930, 1050), kit.between(.8, 1.6)];
  const petals = [0, 72, 144, 216, 288].map((turn) => `<ellipse cy="-11" rx="6.5" ry="11" transform="rotate(${turn})" fill="${turn % 144 ? '#8fdcff' : '#4f9dff'}"/>`).join('');
  return `<circle cx="${num(x)}" cy="${num(y)}" r="${num(74 * size)}" fill="url(#petal-light)"/><g transform="translate(${num(x)} ${num(y)}) scale(${num(size)})">${petals}<circle r="4.5" fill="#fff6c9"/></g>`;
});

const vines = (kit: Kit) => kit.repeat(9, () => {
  const [x, wide, down] = [kit.between(200, 1900), kit.between(60, 220), kit.between(200, 460)];
  const points: Point[] = [[x, -20], [x + wide * .3, down], [x + wide * .7, down * .96], [x + wide, -20]];
  return `<path d="M${points[0].map(num).join(' ')}C${points.slice(1).map((point) => point.map(num).join(' ')).join(' ')}" stroke="#12302c" stroke-width="${num(kit.between(4, 9))}" fill="none"/>`;
});

const greatLeaves = (kit: Kit) => kit.repeat(12, (index) => {
  const x = index % 2 ? kit.between(1500, 1960) : kit.between(-30, 380);
  const y = kit.between(960, 1120);
  const turn = kit.between(-70, 70);
  return `<g transform="translate(${num(x)} ${num(y)}) rotate(${num(turn)}) scale(${num(kit.between(1, 1.9))})"><path d="M0 0C-70 -60 -60 -190 0 -240C60 -190 70 -60 0 0Z" fill="${kit.pick(['#0c2622', '#123a2c', '#1a4c34'])}"/><path d="M0 0V-232M0 -50L-44 -90M0 -50L44 -90M0 -100L-48 -140M0 -100L48 -140M0 -150L-38 -186M0 -150L38 -186" stroke="#3f7c50" stroke-width="2.4" fill="none" opacity=".7"/></g>`;
}) + limb([[1980, 1000], [1900, 700], [1960, 300]], 30, '#0c0c14');
