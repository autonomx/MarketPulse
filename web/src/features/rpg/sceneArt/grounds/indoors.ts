import { downward, glow, line, num, oval, shape, type Kit, type Point } from '../kit';
import { layer, type SceneDrawing } from '../layers';
import { boulder, converging, fire, ripples } from '../landPieces';
import type { SceneView } from '../sceneView';
import { barrel, barrelDefs, beam, lantern, stoneBlocks } from '../townPieces';

/*
 * Places under a roof have no sky, hour or season: nothing falls in them, and lamps are their light. The hour of the
 * day would show in a window, so theirs are shuttered.
 */

const WALL = ['#4a3a3c', '#5c4844', '#3a2c32'] as const;

/** A room with a hearth, a long table and things on shelves. */
export function drawRoom(view: SceneView): SceneDrawing {
  return {
    sky: layer(view, 1, (kit) => ({
      defs: downward('wall', [0, '#1c161e'], [.3, WALL[0]], [1, WALL[2]]) + downward('floor', [0, '#4a3830'], [1, '#17100f']),
      body: `<path d="M-60 -60H1980V740H-60Z" fill="url(#wall)"/>` + kit.repeat(120, () => `<path d="M${num(kit.between(-40, 1940))} ${num(kit.between(140, 700))}q${num(kit.between(10, 50))} ${num(kit.between(-8, 8))} ${num(kit.between(30, 90))} 0" stroke="${kit.pick([WALL[1], WALL[2]])}" stroke-width="${num(kit.between(3, 9))}" fill="none" opacity=".35"/>`)
        + stoneBlocks(kit, [-40, 1960], [640, 736], 32, '#4d4654')
        + `<path d="M-60 736H1980V1140H-60Z" fill="url(#floor)"/>` + converging(kit, 40, [1180, 736], ['#4d392f', '#443129', '#523f34'], 170).replace(/<path /g, '<path stroke="#150d0d" stroke-width="2" ')
        + [130, 560, 1010, 1500, 1880].map((x) => beam(kit, x - 20, 60, 40, 680, '#4a3024')).join('') + beam(kit, -60, 470, 2040, 26, '#4a3024')
        + shutters(700, 230) + shutters(210, 230) + glow(1260, 620, 760, 520, 'glow', .55),
    })),
    far: layer(view, 2, (kit) => ({
      defs: barrelDefs(kit),
      body: hearth(kit, 1260, 740) + shelves(kit, 1570, 250) + shelves(kit, 1570, 400) + stair(kit)
        + barrel(330, 770, 1) + barrel(440, 776, .9) + barrel(385, 700, .8) + lantern(560, 250, .8) + lantern(1010, 250, .8) + lantern(1500, 220, .7),
    })),
    middle: layer(view, 3, (kit) => ({
      body: ceiling(kit) + glow(1260, 830, 560, 130, 'glow', .8) + stool(990, 960, 1) + stool(1190, 980, 1.1) + stool(1420, 990, 1.1) + table(kit, 1230, 850) + stool(1640, 940, 1),
    })),
    near: layer(view, 4, () => ({
      defs: downward('dark', [0, '#07060c', 0], [1, '#07060c', .9]),
      body: `<rect x="-60" y="860" width="2040" height="280" fill="url(#dark)"/><g filter="url(#soft4)"><path d="M-60 -60H60V1140H-60Z" fill="#0c090e"/><path d="M1880 -60H1980V1140H1880Z" fill="#0c090e"/><path d="M1880 -60V1140" stroke="#ffb35e" stroke-width="4" opacity=".5"/></g>`
        + `<path d="M1500 1010Q1740 990 1980 1000V1140H1470Z" fill="#241812"/><path d="M1500 1010Q1740 990 1980 1000" stroke="#a5704a" stroke-width="6" fill="none"/>` + tankard(1640, 1012, 1.7) + candle(1790, 1006, 1.8) + book(1900, 1022),
    })),
  };
}

const shutters = (x: number, y: number) => `<path d="M${x} ${y}h190v210h-190z" fill="#17100f"/><path d="M${x + 8} ${y + 8}h84v194h-84zM${x + 98} ${y + 8}h84v194h-84z" fill="#5a3f30" stroke="#17100f" stroke-width="3"/>`
  + [0, 1, 2, 3, 4, 5].map((row) => `<path d="M${x + 16} ${y + 28 + row * 32}h68M${x + 106} ${y + 28 + row * 32}h68" stroke="#38261e" stroke-width="7"/>`).join('') + `<path d="M${x - 10} ${y + 214}h210" stroke="#6b4a38" stroke-width="13"/>`;

function hearth(kit: Kit, x: number, y: number) {
  const [half, high] = [170, 300];
  return stoneBlocks(kit, [x - half, x + half], [y - high, y], 34, '#5c566a') + stoneBlocks(kit, [x - 110, x + 110], [-20, y - high], 34, '#524c60')
    + `<path d="M${x - 116} ${y}V${y - 150}Q${x} ${y - 236} ${x + 116} ${y - 150}V${y}Z" fill="#120a0c" stroke="#2c2632" stroke-width="8"/>` + fire(kit, x, y - 14, 1.15)
    + `<path d="M${x - half - 24} ${y - high - 6}h${half * 2 + 48}v26h${-half * 2 - 48}z" fill="#5a3826" stroke="#150d10" stroke-width="2"/><path d="M${x - half - 24} ${y - high - 5}h${half * 2 + 48}" stroke="#ffb35e" stroke-width="3" opacity=".6"/>`
    + tankard(x - 120, y - high - 6, .8) + candle(x + 60, y - high - 6, .9) + candle(x + 130, y - high - 6, .7)
    + `<path d="M${x - 190} ${y}h380v18h-380z" fill="#6a6478"/>`;
}

const shelves = (kit: Kit, x: number, y: number) => `<path d="M${x} ${y + 88}h270v14h-270z" fill="#5a3826" stroke="#150d10" stroke-width="2"/>` + kit.repeat(9, (index) => {
  const at = x + 14 + index * 28;
  const high = kit.between(38, 70);
  const colour = kit.pick(['#6d4a40', '#4a5a6c', '#5c6b48', '#7d6a48', '#5a4468']);
  return kit.chance() < .5 ? `<rect x="${at}" y="${num(y + 88 - high)}" width="18" height="${num(high)}" fill="${colour}" stroke="#17100f" stroke-width="2"/>`
    : `<path d="M${at + 5} ${num(y + 88 - high)}h8v${num(high * .3)}q9 4 9 12v${num(high * .7 - 12)}h-26v${num(-high * .7 + 12)}q0 -8 9 -12z" fill="${colour}" stroke="#17100f" stroke-width="2"/>`;
});

const stair = (kit: Kit) => Array.from({ length: 9 }, (_, index) => `<path d="M${1700 + index * 34} ${740 - index * 44}h300v44h-300z" fill="${kit.vary('#4d382d', .1)}" stroke="#17100f" stroke-width="2"/>`).join('')
  + line([[1690, 620], [1980, 244]], '#6b4a38', 15) + [0, 1, 2, 3, 4].map((index) => line([[1706 + index * 62, 740 - index * 80], [1706 + index * 62, 604 - index * 80]], '#5a3c2c', 9)).join('');

const ceiling = (kit: Kit) => beam(kit, -60, -20, 2040, 74, '#3a261d') + [180, 620, 1080, 1560].map((x) => shape([[x - 60, 54], [x + 60, 54], [x + 130, -60], [x - 130, -60]], '#2a1b16')).join('');

const table = (kit: Kit, x: number, y: number) => oval(x + 20, y + 160, 430, 38, '#04050b', 'opacity=".6" filter="url(#soft8)"')
  + [-350, 330].map((at) => `<path d="M${x + at} ${y + 20}h34l-6 140h-24z" fill="#3a251c" stroke="#150d10" stroke-width="2"/>`).join('')
  + shape([[x - 360, y - 36], [x + 350, y - 36], [x + 420, y + 16], [x - 430, y + 16]], '#6b4a36', 'stroke="#150d10" stroke-width="3"') + `<path d="M${x - 430} ${y + 16}h850v18h-850z" fill="#432d22" stroke="#150d10" stroke-width="2"/>`
  + kit.repeat(7, () => `<path d="M${num(x + kit.between(-380, 200))} ${num(y + kit.between(-30, 10))}h${num(kit.between(60, 190))}" stroke="#3e2a20" stroke-width="2" opacity=".7"/>`)
  + tankard(x - 250, y - 6, 1.1) + tankard(x + 190, y - 12, 1.05) + candle(x - 40, y - 12, 1.3) + oval(x + 60, y - 4, 58, 12, '#8d8494') + oval(x + 60, y - 9, 38, 14, '#a5764a');

const stool = (x: number, y: number, size: number) => `<g transform="translate(${x} ${y}) scale(${size})">${oval(0, 88, 60, 10, '#04050b', 'opacity=".6" filter="url(#soft4)"')}<path d="M-34 6L-46 88H-34L-20 8ZM34 6L46 88H34L20 8Z" fill="#38241b"/><ellipse rx="50" ry="13" cy="6" fill="#38241b"/><ellipse rx="50" ry="13" fill="#7a553e"/></g>`;
const tankard = (x: number, y: number, size: number) => `<g transform="translate(${x} ${y}) scale(${size})"><path d="M22 -44q24 -2 22 18q-2 18 -24 17" stroke="#7d7486" stroke-width="6" fill="none"/><path d="M-22 -54H22L26 0H-26Z" fill="#8d8496" stroke="#241c24" stroke-width="2"/><path d="M-24 -40H23M-26 -12H26" stroke="#5a5264" stroke-width="5"/><path d="M-24 -54q6 -14 14 -5q8 -12 16 -1q10 -8 16 6z" fill="#efe6d6"/></g>`;
const candle = (x: number, y: number, size: number) => glow(x, y - 50 * size, 150 * size, 120 * size, 'glow', .9) + `<g transform="translate(${x} ${y}) scale(${size})"><path d="M-16 0H16L10 -8H-10Z" fill="#7d7486"/><path d="M-7 -8V-40Q0 -46 7 -40V-8Z" fill="#e6dcc4"/><path d="M0 -42Q-8 -54 0 -68Q8 -54 0 -42Z" fill="rgb(255,222,120)"/></g>`;
const book = (x: number, y: number) => `<path d="M${x - 80} ${y}l70 -26l84 20v16l-74 26l-80 -22z" fill="#5c3038" stroke="#17100f" stroke-width="2"/><path d="M${x - 78} ${y + 4}l78 22l72 -24v8l-72 26l-78 -20z" fill="#cfc4ae"/>`;

/** A cavern or a mine: stone overhead, a timbered way in, a pool and what grows in the dark. */
export function drawUnderground(view: SceneView): SceneDrawing {
  const stone = ['#2c3358', '#1c2142', '#0f1228'] as const;
  return {
    sky: layer(view, 1, (kit) => ({
      defs: downward('deep', [0, '#0a0c1e'], [.6, '#232a50'], [1, '#141834']),
      body: `<path d="M-60 -60H1980V1140H-60Z" fill="url(#deep)"/>` + facets(kit, 150, ['#2a3158', '#363f6c', '#1a1f40'], [90, 700]) + glow(1240, 560, 620, 400, 'glow', .4),
    })),
    far: layer(view, 2, (kit) => ({
      body: teeth(kit, 26, [40, 300], stone[0], 1) + `<path d="M-60 -60H1980V120Q1700 200 1560 330Q1420 170 1240 190Q1040 180 900 330Q700 210 -60 260Z" fill="${stone[1]}"/>` + facets(kit, 60, ['#2f3762', '#141834'], [-20, 200])
        + column(kit, 700, 720, 150, stone) + column(kit, 1760, 740, 190, stone) + adit(kit, 1240, 726)
        + `<path d="M-60 700Q500 670 960 712T1980 690V820H-60Z" fill="${stone[1]}"/>`,
    })),
    middle: layer(view, 3, (kit) => ({
      defs: downward('floor', [0, '#3a426c'], [.3, '#232a4c'], [1, '#080a18']) + downward('pool', [0, '#4a7ab0'], [.5, '#1f4478'], [1, '#0c1c3c']) + spores,
      body: `<path d="M-60 726Q600 700 1200 730T1980 716V1140H-60Z" fill="url(#floor)"/>` + facets(kit, 90, ['#444e7c', '#1a1f3e'], [770, 1090], .4)
        + rails(kit) + oval(660, 880, 420, 74, '#0c1024') + oval(660, 876, 400, 66, 'url(#pool)') + `<g opacity=".7">${ripples(kit, 836, 0, ['#a9d4ff'])}${kit.repeat(16, () => `<path d="M${num(kit.between(330, 900))} ${num(kit.between(836, 922))}h${num(kit.between(30, 110))}" stroke="#a9d4ff" stroke-width="3" opacity="${num(kit.between(.2, .7))}"/>`)}</g>`
        + teeth(kit, 9, [0, 230], '#171b38', 2.4) + stump(1040, 800, 120, stone) + stump(1590, 850, 190, stone) + stump(1690, 880, 130, stone) + stump(190, 850, 210, stone)
        + shrooms(kit, 1500, 890, 1) + shrooms(kit, 1770, 930, 1.2) + shrooms(kit, 330, 940, 1.2) + shrooms(kit, 980, 850, .7) + lantern(1420, 640, .7) + glow(1410, 850, 260, 60, 'glow', .7) + `<path d="M1420 640V560M1390 560H1480V850" stroke="#4a3024" stroke-width="12" fill="none"/>`,
    })),
    near: layer(view, 4, (kit) => ({
      defs: spores,
      body: `<g filter="url(#soft2)">${shape([[-60, -60], [1980, -60], [1980, 1140], [1830, 1140], [1870, 900], [1810, 700], [1880, 420], [1780, 220], [1560, 110], [1300, 60], [900, 40], [500, 90], [220, 60], [60, 210], [90, 520], [-10, 800], [120, 1000], [180, 1140], [-60, 1140]], '#070814')}</g>`
        + boulder(kit, 1660, 1110, 280, 130, '#262c50') + boulder(kit, 300, 1116, 300, 110, '#262c50') + shrooms(kit, 1540, 1080, 1.8) + shrooms(kit, 470, 1090, 1.5),
    })),
  };
}

const facets = (kit: Kit, count: number, colours: readonly string[], [top, foot]: readonly [number, number], opacity = .7) => kit.repeat(count, () => {
  const [x, y, size] = [kit.between(-60, 1980), kit.between(top, foot), kit.between(20, 90)];
  return shape([[x, y], [x + size, y + size * kit.between(-.3, .2)], [x + size * 1.3, y + size * .5], [x + size * .4, y + size * kit.between(.5, .8)]], kit.pick(colours), `opacity="${num(kit.between(.2, opacity))}"`);
});

/** Stone hanging from the roof. */
const teeth = (kit: Kit, count: number, [short, long]: readonly [number, number], colour: string, size: number) => kit.repeat(count, (index) => {
  const [x, wide, down] = [(index + kit.between(.1, .9)) * (1980 / count), kit.between(12, 34) * size, kit.between(short, long)];
  return shape([[x - wide, -40], [x + wide, -40], [x + wide * .3, down * .5], [x + wide * .06, down], [x - wide * .4, down * .4]], colour) + shape([[x - wide, -40], [x - wide * .3, -40], [x + wide * .06, down], [x - wide * .4, down * .4]], '#5a679c', 'opacity=".28"');
});

const column = (kit: Kit, x: number, y: number, wide: number, stone: readonly string[]) => shape([[x - wide, -40], [x + wide, -40], [x + wide * .4, 260], [x + wide * .3, 470], [x + wide * .9, y], [x - wide, y], [x - wide * .4, 480], [x - wide * .5, 250]], stone[0])
  + kit.repeat(18, () => { const down = kit.between(40, y - 60); return `<path d="M${num(x + kit.between(-.4, .2) * wide)} ${num(down)}q${num(kit.between(-8, 8))} 40 ${num(kit.between(-6, 6))} ${num(kit.between(50, 120))}" stroke="${kit.pick(['#4d5a90', '#141834'])}" stroke-width="5" fill="none" opacity=".6"/>`; });

/** The timbered mouth of a way further in, with a light in it. */
const adit = (kit: Kit, x: number, y: number) => `<path d="M${x - 150} ${y}L${x - 120} ${y - 250}H${x + 120}L${x + 150} ${y}Z" fill="#05060f"/>` + glow(x, y - 90, 190, 200, 'glow', .85) + glow(x, y - 100, 60, 60, 'hot', .7)
  + `<path d="M${x - 176} ${y}L${x - 140} ${y - 262}h30L${x - 130} ${y}ZM${x + 176} ${y}L${x + 140} ${y - 262}h-30L${x + 130} ${y}Z" fill="#5a3c2c" stroke="#150d10" stroke-width="3"/>` + beam(kit, x - 176, y - 292, 352, 38, '#6b4836');

/** The rails of a mine, running in. */
const rails = (kit: Kit) => kit.repeat(17, (index) => { const near = index / 16; const y = 734 + near ** 1.7 * 400; const [middle, half] = [1240 - near * 40, 40 + near * 260]; return `<path d="M${num(middle - half)} ${num(y)}h${num(half * 2)}v${num(5 + near * 20)}h${num(-half * 2)}z" fill="${kit.vary('#4a3630', .2)}" stroke="#0c0a10" stroke-width="2"/>`; })
  + [-1, 1].map((side) => shape([[1240 + side * 28, 730], [1240 + side * 32, 730], [1200 + side * 214, 1140], [1200 + side * 186, 1140]], '#8d97bc')).join('');

const stump = (x: number, y: number, high: number, stone: readonly string[]) => oval(x, y, high * .5, high * .08, '#04050b', 'opacity=".5" filter="url(#soft4)"') + shape([[x - high * .34, y], [x - high * .1, y - high * .6], [x, y - high], [x + high * .12, y - high * .5], [x + high * .36, y]], stone[0])
  + shape([[x - high * .34, y], [x - high * .1, y - high * .6], [x, y - high], [x - high * .02, y]], '#5a679c', 'opacity=".5"');

const spores = `<radialGradient id="spore"><stop offset="0" stop-color="rgb(150,240,255)" stop-opacity=".7"/><stop offset=".4" stop-color="rgb(70,170,230)" stop-opacity=".25"/><stop offset="1" stop-color="rgb(40,110,200)" stop-opacity="0"/></radialGradient>`;
const shrooms = (kit: Kit, x: number, y: number, size: number) => `<circle cx="${x}" cy="${num(y - 30 * size)}" r="${num(130 * size)}" fill="url(#spore)"/>` + kit.repeat(5, (index) => {
  const [at, high] = [x + (index - 2) * 22 * size + kit.between(-6, 6), kit.between(22, 62) * size];
  const point: Point = [at, y - high];
  return `<path d="M${num(at)} ${y}V${num(point[1])}" stroke="#9cc4dc" stroke-width="${num(6 * size)}"/><path d="M${num(at - 18 * size)} ${num(point[1])}Q${num(at)} ${num(point[1] - 30 * size)} ${num(at + 18 * size)} ${num(point[1])}Z" fill="rgb(120,226,255)"/>`;
});
