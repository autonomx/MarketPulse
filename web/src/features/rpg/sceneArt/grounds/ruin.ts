import { line, num, oval, shape, type Kit, type Point } from '../kit';
import { fogOver, layer, leafFrame, plain, skyWith, type SceneDrawing } from '../layers';
import { boulder, landBelow, rolling } from '../landPieces';
import { farCity } from '../landmarks';
import { mix } from '../light';
import { DISTANT_GREENS, flowers, grass, leaves, oldTree, type Clump } from '../plants';
import { landmark, skyline, treeOf } from '../scenery';
import { growthOf } from '../season';
import type { SceneView } from '../sceneView';
import { haze } from '../skyPieces';
import { stoneBlocks } from '../townPieces';

type Growth = ReturnType<typeof growthOf>;
const STONE = '#646c92';

/** A hall without a roof: broken arches, a fallen pillar, and green over all of it. */
export function drawRuin(view: SceneView): SceneDrawing {
  const growth = growthOf(view);
  const land = growth.isSnowy ? ['#8ea2d0', '#6d80b4', '#3e4c7c'] as const : ['#33464a', '#22343a', '#0c161c'] as const;
  const ivy = growth.isSnowy ? ['#5f74a8', '#8297c8', '#a8b9e0'] : growth.leaves;
  return {
    sky: skyWith(view, 960, (kit) => landBelow(rolling(kit, 590, 46), 760, growth.isSnowy ? '#7f93c4' : '#26407c') + skyline(kit, view, [1130, 570], () => (view.style === 'cyber' ? farCity(kit, 960, 650, 620, 230) : '')) + haze(kit, 560, 140, .3)),
    far: layer(view, 2, (kit) => ({
      body: landBelow(rolling(kit, 668, 14), 780, growth.isSnowy ? '#8297cc' : '#1b2f56') + leaves(kit, Array.from({ length: 12 }, (_, index): Clump => [index * 170, 660, 100, 34, 100]), growth.isSnowy ? ['#5f74a8', '#8297c8', '#a8b9e0'] : DISTANT_GREENS, [4, 9], growth.rim)
        + landmark(kit, view, [1580, 720], 300, () => tower(kit, 1600, 720, 150, 430)) + arch(kit, 1030, 716, 120, 230, '#465080') + arch(kit, 1190, 716, 120, 230, '#465080') + arch(kit, 1350, 716, 120, 150, '#465080', true) + fogOver(kit, view.sky),
    })),
    middle: layer(view, 3, (kit) => {
      const ground = plain('ground', land);
      const look = { greens: growth.leaves, rim: growth.isSnowy ? growth.rim : ['#8fb0c8'], bare: growth.isBare };
      return {
        defs: ground.defs,
        body: ground.body + flags(kit, growth) + wall(kit, [1600, 1980], [300, 860], 46, true) + wall(kit, [-60, 420], [380, 850], 44, false)
          + arch(kit, 1300, 850, 270, 500, STONE) + pillar(kit, 960, 830, 330, 1, growth) + pillar(kit, 720, 800, 170, .86, growth) + fallen(kit, 1130, 940)
          + leaves(kit, [[1690, 330, 100, 60, 260], [1760, 470, 60, 110, 230], [1900, 340, 90, 80, 260], [1160, 400, 70, 60, 200], [1130, 520, 34, 100, 150], [1440, 380, 70, 40, 150], [40, 410, 120, 50, 260], [150, 540, 70, 60, 200], [330, 690, 60, 40, 120], [960, 520, 50, 36, 100]].map(([x, y, rx, ry, count]): Clump => [x, y, rx, ry, count]), ivy, [6, 13], look.rim)
          + treeOf(kit, view, [1840, 870, 560], () => oldTree(kit, 1840, 870, 560, look)) + leaves(kit, [[1500, 862, 90, 24, 130], [820, 830, 80, 20, 100]], ivy, [6, 12], look.rim)
          + grass(kit, [-40, 1960], (x) => 800 + Math.abs(Math.sin(x * 5)) * 110, 380, 30, growth.isSnowy ? ['#7084b6', '#93a6d2', '#b9c8ea'] : [land[0], mix(land[0], '#a8c0d8', .25), '#2f5046']),
      };
    }),
    near: layer(view, 4, (kit) => ({
      body: boulder(kit, 1760, 1110, 280, 150, '#3e4668') + stoneBlocks(kit, [1480, 1640], [1020, 1100], 40, '#4a5278') + boulder(kit, 180, 1116, 300, 120, '#383f60')
        + grass(kit, [1400, 1980], () => kit.between(1060, 1110), 240, 90, growth.isSnowy ? ['#7084b6', '#93a6d2'] : ['#0e1a1c', '#1a2e2a', '#2c4a3a']) + grass(kit, [-60, 520], () => kit.between(1060, 1110), 220, 84, growth.isSnowy ? ['#7084b6', '#93a6d2'] : ['#0e1a1c', '#1a2e2a', '#2c4a3a'])
        + (growth.hasFlowers ? flowers(kit, [1700, 1020, 260, 40, 34], growth.flowers, [4, 9]) : '') + leafFrame(kit, growth, { top: true }),
    })),
  };
}

/** A wall whose top has come down; `isRising` says which way it still stands. */
function wall(kit: Kit, [left, right]: readonly [number, number], [top, foot]: readonly [number, number], size: number, isRising: boolean) {
  const wide = right - left;
  const topAt = (x: number) => { const along = isRising ? (x - left) / wide : (right - x) / wide; return foot - (foot - top) * Math.min(1, .22 + along * .9) + 22 * Math.sin(x / 26); };
  return shape([[left, foot], ...Array.from({ length: 21 }, (_, index): Point => { const x = left + (wide * index) / 20; return [x, topAt(x)]; }), [right, foot]], '#2c3152') + stoneBlocks(kit, [left, right], [top, foot], size, STONE, topAt);
}

function arch(kit: Kit, x: number, y: number, wide: number, high: number, colour: string, isBroken = false) {
  const thick = wide * .2;
  const [inner, spring] = [wide / 2, y - high + wide / 2 + thick];
  const pier = (side: number) => `<path d="M${num(x + side * inner)} ${num(y)}V${num(spring)}h${num(side * thick)}V${num(y)}Z" fill="${side < 0 ? mix(colour, '#c4d2f4', .18) : mix(colour, '#000000', .16)}"/>`
    + kit.repeat((y - spring) / (thick * .7), (index) => `<path d="M${num(x + side * inner)} ${num(y - index * thick * .7)}h${num(side * thick)}" stroke="#1c2142" stroke-width="2" opacity=".7"/>`);
  const stones = Array.from({ length: 11 }, (_, index) => {
    if (isBroken && index > 3) return '';
    const [from, to] = [Math.PI * (1 - index / 11), Math.PI * (1 - (index + 1) / 11)];
    const at = (turn: number, radius: number): Point => [x + Math.cos(turn) * radius, spring - Math.sin(turn) * radius];
    return shape([at(from, inner), at(from, inner + thick), at(to, inner + thick), at(to, inner)], kit.vary(colour, .16), 'stroke="#1c2142" stroke-width="2"');
  }).join('');
  return pier(-1) + pier(1) + stones;
}

const pillar = (kit: Kit, x: number, y: number, high: number, size: number, growth: Growth) => {
  const half = 38 * size;
  return oval(x + 8, y, half * 2, half * .4, '#04050b', 'opacity=".5" filter="url(#soft4)"') + `<path d="M${num(x - half * 1.5)} ${y}v${num(-26 * size)}h${num(half * 3)}v${num(26 * size)}z" fill="#59628a" stroke="#1c2142" stroke-width="2"/>`
    + shape([[x - half, y - 24], [x - half * .9, y - high * .9], [x - half * .4, y - high], [x + half * .1, y - high * .86], [x + half * .6, y - high * .94], [x + half * .9, y - high * .8], [x + half, y - 24]], STONE)
    + kit.repeat(5, (index) => `<path d="M${num(x - half * .8 + index * half * .4)} ${num(y - 26)}V${num(y - high * .78)}" stroke="${index < 2 ? '#8d97c0' : '#3a4268'}" stroke-width="4" opacity=".7"/>`)
    + (growth.isSnowy ? oval(x - half * .3, y - high * .95, half * .7, 9, '#dce6fb') : '');
};

const fallen = (kit: Kit, x: number, y: number) => oval(x + 30, y + 34, 230, 20, '#04050b', 'opacity=".55" filter="url(#soft4)"') + [0, 1, 2].map((index) => {
  const at = x - 150 + index * 130;
  return `<g transform="translate(${num(at)} ${y + (index % 2) * 9}) rotate(${num(kit.between(-9, 9))})"><path d="M0 -36H104V36H0Z" fill="${STONE}"/><path d="M0 -22H104M0 -4H104M0 14H104" stroke="#3a4268" stroke-width="4"/><path d="M0 -36H104" stroke="#a5b2dc" stroke-width="4"/><ellipse cx="0" rx="15" ry="36" fill="#8089b2" stroke="#1c2142" stroke-width="2"/></g>`;
}).join('');

/** What is left of a paved floor. */
const flags = (kit: Kit, growth: Growth) => kit.repeat(70, () => {
  const near = kit.chance() ** 1.2;
  const [x, y, size] = [1150 + kit.between(-1, 1) * (180 + near * 620), 744 + near * 330, 18 + near * 74];
  return shape([[x - size, y], [x - size * .8, y - size * .2], [x + size * .9, y - size * .22], [x + size, y + size * .02], [x + size * .7, y + size * .2], [x - size * .8, y + size * .2]], kit.vary(growth.isSnowy ? '#8d9fce' : '#4a5470', .16), 'opacity=".8" stroke="#141a30" stroke-width="2"');
});

function tower(kit: Kit, x: number, y: number, wide: number, high: number) {
  const topAt = (at: number) => y - high * (at < x + wide * .2 ? 1 : .62) + 14 * Math.sin(at / 9);
  return stoneBlocks(kit, [x - wide / 2, x + wide / 2], [y - high - 16, y], 24, '#424c7c', topAt) + `<path d="M${x - 40} ${y - high * .74}v-40q12 -24 24 0v40zM${x - 34} ${y - high * .4}v-34q10 -20 20 0v34z" fill="#101530"/>` + line([[x + wide / 2, topAt(x + wide / 2)], [x + wide / 2, y]], '#1c2348', 5);
}
