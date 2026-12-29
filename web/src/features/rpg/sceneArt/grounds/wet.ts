import { downward, glow, line, num, outward, oval, shape, WIDTH, type Kit, type Point } from '../kit';
import { fogOver, layer, leafFrame, plain, skyWith, type SceneDrawing } from '../layers';
import { boulder, edgeOf, landBelow, ripples, rolling } from '../landPieces';
import { farCity, pylon, wires } from '../landmarks';
import { mix } from '../light';
import { grass, leaves, limb, type Clump } from '../plants';
import { landmark, skyline } from '../scenery';
import { growthOf } from '../season';
import type { SceneView } from '../sceneView';
import { haze } from '../skyPieces';
import { barrel, barrelDefs, lantern, rail } from '../townPieces';

const isCyber = (view: SceneView) => view.style === 'cyber';
const sea = (id: string) => downward(id, [0, '#6f92d6', .95], [.12, '#3a5ca4'], [.5, '#1b356e'], [1, '#0a1634']);
const SPARKS = ['#dce8ff', '#a9c4f6', '#6f92d6', '#0c1c44'] as const;

/** Black water between drowned trees, a walk of planks and lights that nobody carries. */
export function drawSwamp(view: SceneView): SceneDrawing {
  const growth = growthOf(view);
  const reeds = growth.isSnowy ? ['#5f74a8', '#8297c8', '#a8b9e0'] : ['#141f22', '#22352e', '#38523c', '#5b6f48'];
  return {
    sky: skyWith(view, 760, (kit) => skyline(kit, view, [1260, 480], () => '') + `<path d="M-60 540Q300 450 700 520T1400 500T1980 530V760H-60Z" fill="#26385c"/>`
      + leaves(kit, Array.from({ length: 13 }, (_, index): Clump => [index * 165 - 30, 530 + (index % 3) * 18, 130, 46, 100]), ['#223456', '#2c4064', '#3c5478'], [5, 11]) + haze(kit, 520, 160, .5)),
    far: layer(view, 2, (kit) => ({
      body: kit.repeat(16, (index) => drowned(kit, index * 124 + kit.between(-30, 30), 716, kit.between(190, 380), '#1c2c4c')) + (isCyber(view) ? pylon(kit, 1240, 712, 260) + pylon(kit, 1620, 716, 320) + wires([[1240, 525], [1620, 486], [1990, 430]], 50) : '')
        + leaves(kit, Array.from({ length: 13 }, (_, index): Clump => [index * 160, 700, 110, 24, 70]), ['#182844', '#223652', '#304a5c'], [4, 10], growth.isSnowy ? growth.rim : []) + haze(kit, 620, 150, .6) + fogOver(kit, view.sky),
    })),
    middle: layer(view, 3, (kit) => {
      const ground = plain('ground', growth.isSnowy ? ['#7488b8', '#4e6194', '#28345c'] : ['#26383c', '#16242a', '#070d14']);
      const pools = ([[1290, 768, 330, 30], [760, 800, 260, 26], [1700, 846, 330, 44], [1080, 912, 420, 56], [240, 904, 330, 50], [1500, 1040, 560, 70]] as const);
      return {
        defs: ground.defs + downward('pool', [0, '#7e9cc4'], [.4, '#39547c'], [1, '#101d36']) + wispDefs,
        body: ground.body + pools.map(([x, y, rx, ry]) => oval(x, y + 5, rx + 14, ry + 7, '#0a1016') + oval(x, y, rx, ry, 'url(#pool)')
            + kit.repeat(9, () => { const across = kit.between(-.7, .6); return `<path d="M${num(x + rx * across)} ${num(y + ry * kit.between(-.5, .6))}h${num(rx * kit.between(.08, .24))}" stroke="#cfe0f4" stroke-width="${num(ry / 16)}" opacity="${num(kit.between(.2, .6))}"/>`; })).join('')
          + drowned(kit, 1590, 800, 520, '#11192a') + drowned(kit, 1810, 850, 640, '#0d1422') + drowned(kit, 420, 830, 520, '#11192a') + drowned(kit, 190, 880, 660, '#0d1422')
          + grass(kit, [-40, 1960], (x) => 770 + Math.abs(Math.sin(x * 5)) * 110, 420, 44, reeds) + walk(kit)
          + ([[1330, 700, 1.1], [1530, 760, .8], [980, 740, .7], [1720, 690, .9]] as const).map(([x, y, size]) => wisp(x, y, size)).join('')
          + haze(kit, 740, 120, .3),
      };
    }),
    near: layer(view, 4, (kit) => ({
      body: reedBed(kit, [1420, 1980], reeds, growth.isSnowy) + reedBed(kit, [-60, 420], reeds, growth.isSnowy) + leafFrame(kit, growth, { top: true }) + moss(kit),
    })),
  };
}

/** A tree that died standing in the water. */
function drowned(kit: Kit, x: number, y: number, high: number, colour: string) {
  const wide = high * .05;
  const lean = kit.between(-.08, .08) * high;
  const at = (up: number): Point => [x + lean * up, y - high * up];
  const bough = (up: number, out: number, rise: number) => limb([at(up), [at(up)[0] + out * high * .5, at(up)[1] - rise * high * .4], [at(up)[0] + out * high, at(up)[1] - rise * high]], wide * .55, colour);
  return shape([[x - wide * 2, y + 4], [x - wide * .7, y - high * .16], [at(1)[0] - wide * .2, at(1)[1]], [at(1)[0] + wide * .2, at(1)[1]], [x + wide * .8, y - high * .16], [x + wide * 2.2, y + 4]], colour)
    + bough(.5, .24, .16) + bough(.62, -.28, .14) + bough(.76, .18, .16) + bough(.84, -.14, .12);
}

const wispDefs = outward('wisp', [0, 'rgb(220,255,236)', .95], [.2, 'rgb(120,240,200)', .5], [1, 'rgb(60,190,170)', 0]);
const wisp = (x: number, y: number, size: number) => `<circle cx="${x}" cy="${y}" r="${num(80 * size)}" fill="url(#wisp)"/><circle cx="${x}" cy="${y}" r="${num(6 * size)}" fill="rgb(240,255,246)"/>`;

/** Planks on posts, over the wet. */
function walk(kit: Kit) {
  let body = '';
  for (let near = 0; near < 1; near += .026 + near * .02) {
    const y = 724 + near ** 1.5 * 400;
    const x = 1230 - Math.sin(near * 2.4) * 200 + near * 40;
    const [half, deep] = [26 + near * 200, 5 + near * 15];
    body += (Math.round(near * 100) % 3 ? '' : `<path d="M${num(x - half * .9)} ${num(y)}v${num(deep * 3)}M${num(x + half * .9)} ${num(y)}v${num(deep * 3)}" stroke="#0c0a10" stroke-width="${num(5 + near * 13)}"/>`)
      + `<path d="M${num(x - half)} ${num(y + kit.between(-2, 2))}L${num(x + half)} ${num(y + kit.between(-2, 2))}v${num(deep)}L${num(x - half)} ${num(y + deep)}Z" fill="${kit.vary('#54463f', .22)}" stroke="#120d0e" stroke-width="2"/>`;
  }
  return body;
}

const reedBed = (kit: Kit, [from, to]: readonly [number, number], colours: readonly string[], isSnowy: boolean) => grass(kit, [from, to], () => kit.between(1050, 1120), 190, 210, colours)
  + kit.repeat(22, () => {
    const [x, y, high] = [kit.between(from, to), 1110, kit.between(230, 380)];
    return `<path d="M${num(x)} ${y}q${num(kit.between(-6, 14))} ${num(-high * .5)} ${num(kit.between(-4, 26))} ${num(-high)}" stroke="${colours[1]}" stroke-width="4" fill="none"/><rect x="${num(x - 6)}" y="${num(y - high - 30)}" width="13" height="56" rx="6" fill="${isSnowy ? '#a9b9dc' : '#4a3226'}"/>`;
  });

const moss = (kit: Kit) => kit.repeat(46, () => {
  const x = kit.between(430, 1060);
  return `<path d="M${num(x)} ${num(kit.between(60, 130))}q${num(kit.between(-10, 10))} 50 ${num(kit.between(-14, 14))} ${num(kit.between(60, 170))}" stroke="${kit.pick(['#1c2a30', '#2a3c3a', '#0e161e'])}" stroke-width="${num(kit.between(2, 5))}" fill="none" opacity=".85"/>`;
});

/** Cliffs, a light on the point, a beach with a boat drawn up. */
export function drawCoast(view: SceneView): SceneDrawing {
  const growth = growthOf(view);
  const sand = growth.isSnowy ? ['#8fa2cf', '#6f83b6', '#3c4a78'] : ['#7d7280', '#5e556a', '#221f33'];
  return {
    sky: skyWith(view, 760, (kit) => `<path d="M-60 640Q200 600 420 632T760 676H-60Z" fill="#2f4a86"/>` + skyline(kit, view, [620, 600], () => (isCyber(view) ? farCity(kit, 760, 690, 520, 170) : '')) + haze(kit, 600, 110, .4)),
    far: layer(view, 2, (kit) => {
      const cliff: Point[] = [[1240, 720], [1262, 610], [1300, 560], [1350, 520], [1450, 500], [1600, 440], [1760, 420], [1980, 380], [1980, 800], [1240, 800]];
      return {
        defs: sea('sea'),
        body: `<path d="M-60 676H1980V820H-60Z" fill="url(#sea)"/>` + ripples(kit, 676, 120, SPARKS, [-60, 1260], .5)
          + shape(cliff, '#2a3558') + kit.repeat(90, () => { const x = kit.between(1262, 1960); const y = kit.between(520 - (x - 1300) * .1, 750); return shape([[x, y], [x + kit.between(10, 40), y + kit.between(-8, 16)], [x + kit.between(-6, 14), y + kit.between(26, 80)]], kit.pick(['#4a5a8c', '#3a4874', '#1c2546']), 'opacity=".6"'); })
          + leaves(kit, [[1460, 496, 110, 16, 110], [1650, 432, 130, 18, 120], [1860, 402, 130, 20, 120]], growth.isSnowy ? ['#8297c8', '#a8b9e0'] : ['#1c3a48', '#2a5258', '#3f6e68'], [4, 9], growth.rim)
          + landmark(kit, view, [1400, 510], 200, () => lighthouse(1400, 508, 1, isCyber(view))) + fogOver(kit, view.sky),
      };
    }),
    middle: layer(view, 3, (kit) => {
      const shore = (x: number) => 832 - 66 * Math.exp(-(((x - 1560) / 420) ** 2)) + 56 * Math.exp(-(((x - 520) / 420) ** 2)) + 7 * Math.sin(x / 90);
      const foam = Array.from({ length: 86 }, (_, index): Point => [index * 24 - 60, shore(index * 24 - 60)]);
      const lap = (down: number, wide: number, opacity: number) => line(foam.map(([x, y]) => [x, y + down + 4 * Math.sin(x / 34 + down)] as Point), '#e6efff', wide, `opacity="${opacity}" stroke-linecap="round"`);
      return {
        defs: downward('shallows', [0, '#1d3a78'], [.3, '#2a4c92'], [1, '#4a6cb0']) + downward('sand', [0, mix(sand[0], '#1b356e', .35)], [.16, sand[0]], [.5, sand[1]], [1, sand[2]]),
        body: `<path d="M-60 742H1980V1140H-60Z" fill="url(#shallows)"/>` + ripples(kit, 742, 170, SPARKS) + kit.repeat(6, (index) => { const y = 760 + index * 12; return `<path d="M${num(kit.between(-40, 700))} ${y}q90 -10 180 0t${num(kit.between(200, 500))} 0" stroke="#dce8ff" stroke-width="${2 + index * .7}" fill="none" opacity=".45"/>`; })
          + landBelow(shore, 1140, 'url(#sand)') + lap(-12, 3, .5) + lap(0, 9, .8) + lap(20, 3, .35)
          + kit.repeat(150, () => { const x = kit.between(-40, 1960); const near = kit.chance(); return oval(x, shore(x) + 26 + near * 250, 2 + near * 9, 1 + near * 3.6, kit.vary(sand[0], .35), `opacity="${num(kit.between(.3, .8))}"`); })
          + boulder(kit, 1700, 850, 220, 150, '#39466e') + boulder(kit, 1850, 880, 180, 100, '#323e64') + boulder(kit, 1080, 838, 90, 46, '#39466e') + boat(1370, 905, 1.25) + lantern(1482, 742, .5) + glow(1480, 912, 220, 46, 'glow', .7),
      };
    }),
    near: layer(view, 4, (kit) => ({
      body: boulder(kit, 1830, 1110, 340, 170, '#28325a') + boulder(kit, 1590, 1116, 200, 80, '#232c50') + boulder(kit, 130, 1120, 380, 130, '#28325a')
        + grass(kit, [1540, 1980], () => kit.between(1070, 1110), 170, 130, growth.isSnowy ? ['#7084b6', '#93a6d2', '#b9c8ea'] : ['#1c2430', '#3a4440', '#6b6a50', '#8d875e'])
        + grass(kit, [-60, 380], () => kit.between(1070, 1110), 150, 120, growth.isSnowy ? ['#7084b6', '#93a6d2'] : ['#1c2430', '#3a4440', '#6b6a50']),
    })),
  };
}

const lighthouse = (x: number, y: number, size: number, isBeacon: boolean) => `<g transform="translate(${x} ${y}) scale(${size})">`
  + (isBeacon ? '<path d="M-12 6L-5 -168H5L12 6Z" fill="#6f7fb4"/><path d="M-22 -120H22M-16 -150H16" stroke="#6f7fb4" stroke-width="5"/>'
    : '<path d="M-24 6L-15 -160H15L24 6Z" fill="#b9c0dc"/><path d="M2 -160H15L24 6H2Z" fill="#76809f"/><path d="M-22 -34L22 -34L20 -66H-20ZM-18 -98H18L16 -130H-16Z" fill="#8d4a50"/><path d="M-22 -160H22V-154H-22Z" fill="#3a3f5c"/><path d="M-13 -186H13V-160H-13Z" fill="url(#window)"/><path d="M-18 -186L0 -206L18 -186Z" fill="#6d3a42"/>')
  + '</g>' + glow(x, y - 172 * size, 150, 110, 'glow') + glow(x, y - 172 * size, 34, 26, 'hot')
  + `<path d="M${x} ${num(y - 172 * size)}L${x - 760} ${num(y - 260 * size)}V${num(y - 130 * size)}Z" fill="url(#glow)" opacity=".5"/>`;

/** A small boat drawn up on the sand. */
const boat = (x: number, y: number, size: number) => `<g transform="translate(${x} ${y}) scale(${size}) rotate(-4)"><ellipse cx="4" cy="4" rx="150" ry="17" fill="#04050b" opacity=".55" filter="url(#soft4)"/>`
  + '<path d="M-150 -62Q-60 -34 60 -40T158 -80Q134 -14 92 2H-86Q-130 -14 -150 -62Z" fill="#5a3f36" stroke="#170f10" stroke-width="3"/><path d="M-150 -62Q-60 -34 60 -40T158 -80Q60 -58 -20 -56T-150 -62Z" fill="#2a1c1c"/>'
  + '<path d="M-141 -44Q-50 -14 60 -20T146 -52M-124 -24Q-40 0 60 -4T128 -26" stroke="#8d6a50" stroke-width="3" fill="none" opacity=".75"/><path d="M10 -46V-210" stroke="#3a281f" stroke-width="7"/><path d="M14 -206Q92 -140 84 -66L14 -60Z" fill="#a59cb4"/><path d="M14 -206Q50 -140 40 -62L14 -60Z" fill="#c4bcd0"/><path d="M-90 -58L-190 -10" stroke="#8d6a50" stroke-width="6"/></g>';

/** On the water itself: the deck of a boat, a lantern at the prow and the far shore. */
export function drawWater(view: SceneView): SceneDrawing {
  const growth = growthOf(view);
  return {
    sky: skyWith(view, 1040, (kit) => `<path d="M-60 650Q200 560 460 610T900 640T1400 600T1980 570V700H-60Z" fill="#2b4580"/>` + skyline(kit, view, [1380, 590], () => (isCyber(view) ? farCity(kit, 1540, 690, 620, 210) : '')) + haze(kit, 580, 120, .4)),
    far: layer(view, 2, (kit) => {
      const shore = rolling(kit, 662, 12);
      return {
        defs: sea('sea'),
        body: `<path d="M-60 684H1980V1140H-60Z" fill="url(#sea)"/>` + landBelow(shore, 692, growth.isSnowy ? '#7488b8' : '#1c3058') + edgeOf(shore, '#7f9ad2', 2, .4)
          + kit.repeat(26, () => { const x = kit.between(-40, 1960); return `<rect x="${num(x)}" y="${num(shore(x) + kit.between(4, 14))}" width="4" height="5" fill="#ffd27a"/>`; })
          + `<path d="M930 686H1150L1210 1140H800Z" fill="#dce8ff" opacity=".16" filter="url(#soft16)"/>` + ripples(kit, 690, 200, SPARKS) + sail(640, 700, .8) + sail(1560, 694, .55) + fogOver(kit, view.sky),
      };
    }),
    middle: layer(view, 3, (kit) => ({
      body: kit.repeat(26, () => { const y = kit.between(800, 1080); const wide = 60 + (y - 780) * .9; return `<path d="M${num(kit.between(-60, WIDTH))} ${num(y)}q${num(wide * .25)} ${num(-12 - (y - 780) * .05)} ${num(wide * .5)} 0t${num(wide * .5)} 0" stroke="${kit.pick(['#cfe0ff', '#7e9ede'])}" stroke-width="${num((y - 700) / 70)}" stroke-linecap="round" fill="none" opacity="${num(kit.between(.2, .6))}"/>`; }),
    })),
    near: layer(view, 4, (kit) => ({
      defs: barrelDefs(kit) + downward('deck', [0, '#6d4d3c'], [1, '#2a1a18']),
      body: shape([[1330, 700], [1980, 900], [1980, 1140], [560, 1140]], 'url(#deck)') + kit.repeat(13, (index) => line([[1330 + index * 3, 706], [610 + index * 130, 1140]], '#1c1112', 4, 'opacity=".75"'))
        + rail([1330, 704], [520, 1140], 26) + rail([1336, 610], [560, 960], 15) + rail([1330, 704], [1980, 900], 22) + rail([1336, 610], [1980, 740], 13)
        + ([[1100, 716, 116], [860, 826, 150], [1530, 652, 118], [1760, 698, 136]] as const).map(([x, y, high]) => `<rect x="${x - 9}" y="${y}" width="18" height="${high}" fill="#54382a" stroke="#150d10" stroke-width="2"/>`).join('')
        + `<rect x="1320" y="470" width="24" height="246" fill="#5a3c2c" stroke="#150d10" stroke-width="2"/><path d="M1330 480L1240 450" stroke="#5a3c2c" stroke-width="11"/>` + lantern(1246, 454, .8) + glow(1330, 860, 420, 120, 'glow', .5)
        + barrel(1560, 960, 1.25) + barrel(1690, 1010, 1.4) + `<path d="M1720 -40L1690 780M1980 120L1560 720M1890 -40L1700 700" stroke="#1a1420" stroke-width="7" opacity=".9"/>`,
    })),
  };
}

const sail = (x: number, y: number, size: number) => `<g transform="translate(${x} ${y}) scale(${size})"><path d="M-60 0H64L48 24H-44Z" fill="#241c34"/><path d="M0 0V-130" stroke="#241c34" stroke-width="4"/><path d="M4 -126Q58 -70 52 -8H4ZM-4 -110Q-44 -60 -42 -8H-4Z" fill="#b4bfe0"/><path d="M4 -126Q30 -70 26 -8H4Z" fill="#d6def4"/></g>`;
