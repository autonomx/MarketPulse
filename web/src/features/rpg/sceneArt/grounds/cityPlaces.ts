import { downward, glow, line, num, oval, shape, type Kit, type Point } from '../kit';
import { farCity } from '../landmarks';
import { boulder, landBelow, rolling } from '../landPieces';
import { fogOver, layer, skyWith, type SceneDrawing } from '../layers';
import { grass } from '../plants';
import { growthOf } from '../season';
import type { SceneView } from '../sceneView';
import { cityLight, fills, NEON, sign, signLights, tower } from './city';

/** Where a street's lines run together. */
const MIDDLE = 1212;

/** A light's streak on wet ground. */
const streaks = (kit: Kit, count: number, [left, right]: readonly [number, number], top: number) => kit.repeat(count, () => {
  const near = kit.chance() ** 1.4;
  const y = top + near * (1080 - top);
  return `<rect x="${num(kit.between(left, right))}" y="${num(y)}" width="${num(30 + near * 130)}" height="${num(2 + near * 5)}" rx="2" fill="${kit.pick(NEON)}" opacity="${num(kit.between(.08, .42))}"/>`;
});

/** A strip of light with its shine. */
const tube = (points: readonly Point[], colour: number, width = 5) => line(points, NEON[colour], width * 3.4, 'opacity=".28" filter="url(#soft8)"') + line(points, NEON[colour], width, 'stroke-linecap="round"') + line(points, '#f2fbff', width * .35, 'stroke-linecap="round"');

/** Between the towers: stalls under their awnings, signs overhead, and wet paving. */
export function drawStreet(view: SceneView): SceneDrawing {
  const light = cityLight(view);
  const isWet = view.sky === 'rain' || view.sky === 'storm';
  return {
    sky: skyWith(view, 1080, (kit) => {
      let body = '';
      for (let x = 860; x < 1540;) { const wide = kit.between(46, 90); body += tower(kit, x, wide, kit.between(300, 470), 760, 'far', .36); x += wide + kit.between(2, 18); }
      return `<defs>${fills}</defs>` + glow(MIDDLE, 640, 520, 380, 'hot', .3) + body + `<rect x="820" y="470" width="760" height="270" fill="#ff6ab8" opacity=".22" filter="url(#soft16)"/>`;
    }, light),
    far: layer(view, 2, (kit) => ({
      defs: fills + signLights,
      body: ([[560, 210, 150], [770, 170, 260], [920, 110, 350], [1390, 110, 330], [1500, 170, 220], [1660, 230, 110]] as const).map(([x, wide, top]) => tower(kit, x, wide, top, 790, 'middle', .44)).join('')
        + sign(960, 470, 44, 150, 0) + sign(800, 340, 54, 200, 1) + sign(1530, 330, 54, 210, 2) + sign(1420, 520, 42, 130, 1)
        + `<path d="M940 610L1500 588V604L940 628Z" fill="#241a48"/><path d="M940 610L1500 588" stroke="#8fe9ff" stroke-width="4"/>` + fogOver(kit, view.sky),
    }), light),
    middle: layer(view, 3, (kit) => ({
      defs: fills + signLights + downward('paving', [0, '#4c2a66'], [.35, '#241a42'], [1, '#0a0818']),
      body: `<path d="M-60 744H1980V1140H-60Z" fill="url(#paving)"/>` + slabs(kit) + streaks(kit, isWet ? 230 : 90, [-40, 1900], 760)
        + ([[-60, 240, -40], [200, 230, 20], [1770, 260, -40]] as const).map(([x, wide, top]) => tower(kit, x, wide, top, 830, 'near', .5)).join('')
        + sign(370, 250, 72, 290, 2) + sign(1786, 210, 76, 300, 0) + bunting(kit)
        + stall(kit, 1470, 856, .84, 0) + stall(kit, 960, 846, -.74, 2) + stall(kit, 1710, 930, 1.24, 1) + stall(kit, 560, 920, -1.1, 0) + steam(1560, 760),
    }), light),
    near: layer(view, 4, (kit) => ({
      body: `<g filter="url(#soft4)"><path d="M1870 -60h140v1200h-140z" fill="#06040f"/><path d="M1870 -60v1200" stroke="#ff3fb0" stroke-width="7"/><path d="M-60 -60H60V1140H-60Z" fill="#06040f"/><path d="M60 -60V1140" stroke="#3fe0ff" stroke-width="5" opacity=".7"/>`
        + line(Array.from({ length: 21 }, (_, index): Point => [-60 + index * 102, 34 + 150 * Math.sin((index / 20) * Math.PI)]), '#06040f', 12) + line(Array.from({ length: 21 }, (_, index): Point => [-60 + index * 102, 90 + 60 * Math.sin((index / 20) * Math.PI)]), '#06040f', 8) + '</g>'
        + crate(kit, 1690, 1090, 170) + crate(kit, 1830, 1100, 210) + crate(kit, 210, 1100, 200),
    }), light),
  };
}

const slabs = (kit: Kit) => Array.from({ length: 21 }, (_, index) => line([[MIDDLE + (index - 10) * 22, 744], [MIDDLE + (index - 10) * 250, 1140]], '#0d0a20', 3, 'opacity=".6"')).join('')
  + [762, 790, 830, 884, 954, 1040].map((y) => `<path d="M-60 ${y}H1980" stroke="#0d0a20" stroke-width="3" opacity=".6"/>`).join('') + kit.repeat(14, () => oval(kit.between(200, 1700), kit.between(860, 1060), kit.between(40, 130), kit.between(5, 13), '#8a5ac8', 'opacity=".3"'));

/** A stall seen a little from the side; a size below nothing turns it round. */
function stall(kit: Kit, x: number, y: number, size: number, colour: number) {
  const stripes = [0, 1, 2, 3, 4, 5].map((index) => shape([[-130 + index * 44, -210], [-86 + index * 44, -210], [-96 + index * 50, -150], [-146 + index * 50, -150]], index % 2 ? '#2a1a48' : ['#1f6f92', '#a02a78', '#a8702a'][colour])).join('');
  const goods = kit.repeat(14, () => oval(kit.between(-112, 112), -76 + kit.between(-8, 4), kit.between(8, 15), kit.between(8, 13), kit.pick(['#ff9a4a', '#8fe07a', '#ffd27a', '#e0587a', '#8fd0ff'])));
  return oval(x, y, 170 * Math.abs(size), 16 * Math.abs(size), '#05030c', 'opacity=".6" filter="url(#soft8)"') + glow(x, y - 90 * Math.abs(size), 230 * Math.abs(size), 170 * Math.abs(size), 'glow', .8)
    + `<g transform="translate(${x} ${y}) scale(${size} ${Math.abs(size)})"><path d="M-124 -150H124V-70H-124Z" fill="#3a2230"/><path d="M-120 -146H120V-80H-120Z" fill="#ffb868" opacity=".42"/>`
    + [-90, -30, 40, 92].map((at) => `<path d="M${at} -148v${num(kit.between(16, 36))}" stroke="#1a1020" stroke-width="3"/>`).join('')
    + `<path d="M-134 -70H134L128 0H-128Z" fill="#33204e" stroke="#0b0818" stroke-width="3"/><path d="M-134 -70H134V-58H-134Z" fill="#6a4a8c"/>${goods}<path d="M-128 -200V0M128 -200V0" stroke="#0f0a1e" stroke-width="9"/>${stripes}</g>`
    + tube([[x - 150 * size, y - 148 * Math.abs(size)], [x + 150 * size, y - 148 * Math.abs(size)]], colour, 5 * Math.abs(size));
}

/** Paper lanterns on wires from side to side. */
const bunting = (kit: Kit) => [[430, 330, 1800, 300, 110], [440, 470, 1780, 440, 90]].map(([fromX, fromY, toX, toY, sag]) => {
  const at = (along: number): Point => [fromX + (toX - fromX) * along, fromY + (toY - fromY) * along + sag * Math.sin(along * Math.PI)];
  return line(Array.from({ length: 25 }, (_, index) => at(index / 24)), '#0d0a1e', 4) + [1, 2, 3, 4, 5, 6, 7, 8, 9].map((index) => {
    const [x, y] = at(index / 10 + kit.between(-.02, .02));
    return glow(x, y + 24, 70, 60, 'glow', .7) + oval(x, y + 24, 17, 20, index % 3 ? '#ff7a4a' : '#ffc83e') + `<path d="M${num(x - 9)} ${num(y + 5)}h18M${num(x - 9)} ${num(y + 43)}h18" stroke="#241020" stroke-width="5"/>`;
  }).join('');
}).join('');

const steam = (x: number, y: number) => `<g fill="#f0c8e8" opacity=".2" filter="url(#soft16)">${oval(x, y - 40, 50, 60, '#f0c8e8')}${oval(x + 30, y - 130, 60, 70, '#f0c8e8')}</g>`;
const crate = (kit: Kit, x: number, y: number, wide: number) => { const high = wide * .62; return `<path d="M${num(x - wide / 2)} ${num(y - high)}h${wide}v${num(high + 40)}h${-wide}z" fill="${kit.vary('#251c44', .12)}" stroke="#080614" stroke-width="4"/><path d="M${num(x - wide / 2)} ${num(y - high)}h${wide}" stroke="#ff8ad6" stroke-width="3"/><path d="M${num(x - wide * .38)} ${num(y - high * .7)}h${num(wide * .76)}M${num(x - wide * .38)} ${num(y - high * .4)}h${num(wide * .76)}" stroke="#100c24" stroke-width="8"/>`; };

/** A room off the street: a bar with bottles and light of its own, and no window. */
export function drawDen(view: SceneView): SceneDrawing {
  return {
    sky: layer(view, 1, (kit) => ({
      defs: signLights + downward('wall', [0, '#120c26'], [.5, '#2a1c4a'], [1, '#1a1234']) + downward('floor', [0, '#3c2658'], [1, '#0a0716']),
      body: `<path d="M-60 -60H1980V750H-60Z" fill="url(#wall)"/>` + Array.from({ length: 11 }, (_, index) => `<path d="M${index * 190 - 20} 60V750" stroke="#0e091e" stroke-width="5"/><path d="M${index * 190 - 15} 60V750" stroke="#4a3478" stroke-width="2" opacity=".6"/>`).join('')
        + `<path d="M-60 300H1980M-60 610H1980" stroke="#0e091e" stroke-width="5"/><path d="M-60 750H1980V1140H-60Z" fill="url(#floor)"/>` + slabs(kit) + glow(1300, 440, 760, 420, 'hot', .34),
    })),
    far: layer(view, 2, (kit) => ({
      defs: signLights,
      body: [90, 118, 154].map((y, index) => `<path d="M-60 ${y}H1980" stroke="${['#3a2c5c', '#241a42', '#4a3a70'][index]}" stroke-width="${[18, 24, 12][index]}"/>`).join('') + [300, 760, 1660].map((x) => `<path d="M${x} 70v100h26v-100z" fill="#5a4884"/>`).join('')
        + `<path d="M930 250H1700V650H930Z" fill="#150d2c" stroke="#5a3f86" stroke-width="6"/>` + [360, 480, 600].map((y, row) => bottles(kit, 960, y) + tube([[950, y + 12], [1680, y + 12]], row === 1 ? 1 : 0, 4)).join('')
        + sign(1760, 250, 80, 300, 1) + sign(690, 230, 70, 240, 0) + booth(250, 760) + screen(kit, 330, 300),
    })),
    middle: layer(view, 3, (kit) => ({
      defs: signLights + downward('bar', [0, '#4a2f70'], [1, '#130c26']),
      body: streaks(kit, 120, [500, 1840], 800) + oval(1330, 958, 640, 40, '#05030c', 'opacity=".6" filter="url(#soft8)"')
        + `<path d="M800 760H1860V950H830Z" fill="url(#bar)" stroke="#0b0818" stroke-width="4"/>` + Array.from({ length: 9 }, (_, index) => `<path d="M${850 + index * 118} 790h90v136h-90z" fill="#0f0a20" opacity=".6"/>`).join('')
        + `<path d="M770 734H1890V764H770Z" fill="#7a559c" stroke="#0b0818" stroke-width="3"/>` + tube([[776, 772], [1884, 772]], 1, 6) + tube([[840, 946], [1850, 946]], 0, 5)
        + [900, 1120, 1340, 1560, 1770].map((x) => stool(x, 1010)).join('') + [1010, 1200, 1470].map((x, index) => glass(x, 734, index)).join('') + [1000, 1330, 1660].map((x) => lamp(x, 220)).join(''),
    })),
    near: layer(view, 4, () => ({
      body: `<g filter="url(#soft4)"><path d="M-60 -60H70V1140H-60Z" fill="#06040f"/><path d="M70 -60V1140" stroke="#ff3fb0" stroke-width="6" opacity=".8"/><path d="M1890 -60h90v1200h-90z" fill="#06040f"/><path d="M1890 -60V1140" stroke="#3fe0ff" stroke-width="6" opacity=".8"/></g>`
        + `<path d="M-60 1040Q260 1000 560 1060V1140H-60Z" fill="#150e2a"/><path d="M-60 1040Q260 1000 560 1060" stroke="#a37ad8" stroke-width="5" fill="none"/>` + glass(300, 1026, 1, 2),
    })),
  };
}

const bottles = (kit: Kit, x: number, y: number) => kit.repeat(20, (index) => { const [at, high, colour] = [x + index * 36, kit.between(44, 84), kit.pick(['#3fa8c0', '#c04a92', '#c89a3e', '#6a5ac0', '#4aa078'])]; return `<path d="M${num(at + 8)} ${num(y + 6 - high)}h8v${num(high * .3)}q8 4 8 12v${num(high * .7 - 12)}h-24v${num(12 - high * .7)}q0 -8 8 -12z" fill="${colour}" opacity="${num(kit.between(.55, .95))}"/>`; });
const stool = (x: number, y: number) => oval(x, y, 58, 11, '#05030c', 'opacity=".6"') + `<path d="M${x} ${y}v-120" stroke="#8a78b0" stroke-width="9"/>${oval(x, y - 3, 38, 8, '#4a3a70')}<path d="M${x - 46} ${y - 132}q46 -14 92 0v16q-46 12 -92 0z" fill="#8a2f74" stroke="#0b0818" stroke-width="3"/>`;
const glass = (x: number, y: number, colour: number, size = 1) => `<g transform="translate(${x} ${y}) scale(${size})"><ellipse cy="-22" rx="60" ry="50" fill="${NEON[colour]}" opacity=".16" filter="url(#soft8)"/><path d="M-16 -44H16L11 0H-11Z" fill="#cfe0ff" opacity=".35"/><path d="M-14 -30H14L11 -2H-11Z" fill="${NEON[colour]}" opacity=".85"/></g>`;
const lamp = (x: number, y: number) => glow(x, y + 40, 220, 160, 'glow', .8) + `<path d="M${x} -60V${y - 30}" stroke="#0b0818" stroke-width="6"/><path d="M${x - 46} ${y + 14}Q${x - 36} ${y - 32} ${x} ${y - 34}Q${x + 36} ${y - 32} ${x + 46} ${y + 14}Z" fill="#33204e" stroke="#0b0818" stroke-width="3"/>${oval(x, y + 14, 40, 8, '#ffe9b0')}`;
const booth = (x: number, y: number) => `<path d="M${x - 190} ${y}V${y - 190}q0 -30 30 -30h330q30 0 30 30V${y}Z" fill="#6a2560" stroke="#0b0818" stroke-width="4"/>` + [0, 1, 2, 3, 4, 5].map((index) => `<path d="M${x - 140 + index * 60} ${y - 206}V${y - 90}" stroke="#451540" stroke-width="7"/>`).join('') + `<path d="M${x - 210} ${y - 90}h420v90h-420z" fill="#8a2f74" stroke="#0b0818" stroke-width="4"/><path d="M${x - 90} ${y - 70}h200v16h-200z" fill="#c9b4ec"/><path d="M${x + 4} ${y - 54}h12v84h-12z" fill="#4a3a70"/>`;
const screen = (kit: Kit, x: number, y: number) => `<ellipse cx="${x + 110}" cy="${y + 66}" rx="260" ry="180" fill="url(#neon0)"/><path d="M${x - 10} ${y - 10}h240v152h-240z" fill="#0b0818"/><path d="M${x} ${y}h220v132h-220z" fill="#134a6a"/>` + kit.repeat(9, (index) => `<path d="M${x + 14} ${y + 16 + index * 12}h${num(kit.between(40, 190))}" stroke="#3fe0ff" stroke-width="4" opacity=".7"/>`);

/** Under the city: a tunnel of rings and pipes, its lamps running away. */
export function drawTunnel(view: SceneView): SceneDrawing {
  const [x, y] = [1240, 600];
  const ring = (radius: number, turn: number): Point => [x + Math.cos(turn) * radius * 1.28, y + Math.sin(turn) * radius];
  const round = (radius: number) => Array.from({ length: 25 }, (_, index) => ring(radius, Math.PI * .88 + (Math.PI * 1.24 * index) / 24));
  const radii = [86, 128, 186, 268, 384, 548, 780, 1110];
  return {
    sky: layer(view, 1, (kit) => ({
      defs: signLights,
      body: '<path d="M-60 -60H1980V1140H-60Z" fill="#0a0c1e"/>' + [...radii].reverse().map((radius, index) => shape(round(radius), kit.vary(['#262c4c', '#1f2542'][index % 2], .06), 'stroke="#0a0c1c" stroke-width="5"')).join('')
        + radii.map((radius) => line(round(radius * .985), '#5a6696', 3 + radius / 120, 'opacity=".5"')).join('') + glow(x, y, 260, 190, 'hot', .8) + oval(x, y - 10, 74, 56, '#ffd9a0', 'filter="url(#soft8)"'),
    })),
    far: layer(view, 2, () => ({
      body: [[-.86, 9, '#7a4a3a'], [-.72, 14, '#46507a'], [-.6, 6, '#8a6a3a'], [-.24, 12, '#46507a'], [-.12, 7, '#7a4a3a']].map(([turn, wide, colour]) => { const at = Math.PI * Number(turn); const [near, away] = [ring(1300, at), ring(84, at)]; const side = Number(wide); return shape([[away[0], away[1] - side * .12], [near[0], near[1] - side * 3], [near[0], near[1] + side * 3], [away[0], away[1] + side * .12]], String(colour)) + line([[away[0], away[1]], [near[0], near[1] - side * 1.6]], '#aab6e0', 3, 'opacity=".35"'); }).join('')
        + radii.slice(1, 7).map((radius, index) => { const [atX, atY] = ring(radius * .96, -Math.PI / 2); const wide = radius * .34; return glow(atX, atY, wide * 1.8, wide, 'glow', .8) + `<path d="M${num(atX - wide / 2)} ${num(atY)}h${num(wide)}l${num(wide * .12)} ${num(wide * .16)}h${num(-wide * 1.24)}z" fill="${index % 3 === 1 ? '#7a6a58' : '#fff0c4'}"/>`; }).join(''),
    })),
    middle: layer(view, 3, (kit) => ({
      defs: signLights + downward('floor', [0, '#4a4468'], [.4, '#262640'], [1, '#090a16']),
      body: shape([[x - 100, 648], [x + 100, 648], [1980, 1000], [1980, 1140], [-60, 1140], [-60, 1030]], 'url(#floor)') + shape([[x - 30, 648], [x + 30, 648], [x + 420, 1140], [x - 560, 1140]], '#0c1a30')
        + kit.repeat(60, () => { const near = kit.chance() ** 1.3; return `<rect x="${num(x - 40 * near + kit.between(-1, 1) * (20 + near * 330))}" y="${num(660 + near * 420)}" width="${num(8 + near * 90)}" height="${num(2 + near * 4)}" fill="${kit.pick(['#ffd9a0', '#3fe0ff', '#8fb0d8'])}" opacity="${num(kit.between(.2, .7))}"/>`; })
        + line([[x - 30, 648], [x - 560, 1140]], '#7a86b8', 5) + line([[x + 30, 648], [x + 420, 1140]], '#7a86b8', 5)
        + [0, 1, 2, 3].map((index) => { const near = 1.5 ** index; return line([[x + 90 * near, 648 + 22 * near], [x + 90 * near, 648 - 60 * near + 22 * near]], '#6a5a4a', 3 * near); }).join('') + line([[x + 90, 610], [x + 90 * 1.5 ** 3 * 1.5, 648 - 38 * 1.5 ** 3 * 1.5]], '#a08060', 6)
        + panel(1690, 640) + sign(620, 520, 60, 170, 1),
    })),
    near: layer(view, 4, (kit) => ({
      body: `<g filter="url(#soft2)">${shape([[1770, -60], [1980, -60], [1980, 1140], [1840, 1140], [1800, 700]], '#080816')}${shape([[-60, -60], [130, -60], [70, 600], [100, 1140], [-60, 1140]], '#080816')}</g>` + line([[1770, -60], [1800, 700], [1840, 1140]], '#ff9a5a', 5, 'opacity=".6"')
        + line(Array.from({ length: 21 }, (_, index): Point => [60 + index * 90, 10 + 130 * Math.sin((index / 20) * Math.PI)]), '#05050f', 13) + line(Array.from({ length: 21 }, (_, index): Point => [60 + index * 90, -20 + 90 * Math.sin((index / 20) * Math.PI)]), '#05050f', 8) + crate(kit, 1690, 1096, 190) + crate(kit, 250, 1104, 210),
    })),
  };
}

const panel = (x: number, y: number) => `<ellipse cx="${x + 60}" cy="${y + 80}" rx="190" ry="170" fill="url(#neon0)"/><path d="M${x} ${y}h130v180h-130z" fill="#1c2242" stroke="#080816" stroke-width="5"/><path d="M${x + 16} ${y + 16}h98v58h-98z" fill="#1f7a94"/><path d="M${x + 26} ${y + 34}h60M${x + 26} ${y + 52}h40" stroke="#8ff0ff" stroke-width="5"/>` + [0, 1, 2, 3, 4, 5].map((index) => `<circle cx="${x + 28 + (index % 3) * 36}" cy="${y + 104 + (index > 2 ? 36 : 0)}" r="8" fill="${NEON[index % 3]}"/>`).join('') + `<path d="M${x + 60} ${y + 180}v170" stroke="#0c0e20" stroke-width="16"/>`;

/** What is left of a district: gutted blocks with bent iron, and the city shining beyond them. */
export function drawBlocks(view: SceneView): SceneDrawing {
  const growth = growthOf(view);
  const land = growth.isSnowy ? '#8c9cc8' : '#4a4866';
  return {
    sky: skyWith(view, 720, (kit) => farCity(kit, 1080, 690, 1100, 330) + landBelow(rolling(kit, 676, 10), 780, '#2a2c52')),
    far: layer(view, 2, (kit) => ({
      body: block(kit, [560, 760], [330, 760], '#3a3c62') + block(kit, [880, 1010], [470, 760], '#34365a') + block(kit, [1390, 1560], [390, 760], '#3a3c62') + `<path d="M1010 560L1390 590V612L1180 604L1150 660L1120 602L1010 596Z" fill="#30325a"/>` + fogOver(kit, view.sky),
    })),
    middle: layer(view, 3, (kit) => ({
      defs: signLights + downward('ground', [0, land], [1, '#0c0c1c']),
      body: `<path d="M-60 742Q600 726 1200 746T1980 736V1140H-60Z" fill="url(#ground)"/>` + block(kit, [1590, 1980], [70, 880], '#4c4e78') + block(kit, [-60, 330], [250, 850], '#4c4e78') + sign(1620, 380, 62, 200, 1)
        + shape([[1000, 760], [1290, 760], [1640, 1140], [560, 1140]], growth.isSnowy ? '#8393c0' : '#33334e') + [0, 1, 2, 3, 4].map((index) => { const near = 1.75 ** index; return shape([[1146 - 3 * near, 762 + 14 * near], [1146 + 3 * near, 762 + 14 * near], [1144 + 4.6 * near, 762 + 22 * near], [1144 - 4.6 * near, 762 + 22 * near]], '#c8b478', 'opacity=".7"'); }).join('')
        + kit.repeat(46, () => boulder(kit, kit.between(-40, 1940), kit.between(790, 940), kit.between(16, 70), kit.between(12, 46), kit.pick(['#5a5c84', '#4a4c72', '#6a6480']))) + barrelFire(1410, 900) + wreck(780, 890),
    })),
    near: layer(view, 4, (kit) => ({
      body: boulder(kit, 1780, 1120, 330, 190, '#2c2e50') + boulder(kit, 1560, 1120, 190, 96, '#34365a') + boulder(kit, 130, 1120, 330, 150, '#2c2e50')
        + [[1700, 960, 60], [1760, 930, -40], [1830, 940, 50], [90, 980, 70], [170, 1000, -30]].map(([atX, atY, bend]) => `<path d="M${atX} 1100Q${atX + bend * .2} ${atY + 40} ${atX + bend} ${atY - 50}" stroke="#7a5240" stroke-width="8" fill="none"/>`).join('')
        + grass(kit, [1380, 1960], () => kit.between(1070, 1110), 110, 60, growth.isSnowy ? ['#7084b6', '#93a6d2'] : ['#1a2a2a', '#2c4438', '#4a5a44']),
    })),
  };
}

/** A gutted block: floors open to the air, its top come down. */
function block(kit: Kit, [left, right]: readonly [number, number], [top, foot]: readonly [number, number], colour: string) {
  const storey = (right - left) / 3.4;
  const crown = Array.from({ length: 9 }, (_, index): Point => [left + ((right - left) * index) / 8, top + kit.between(0, storey * 1.2)]);
  let body = shape([[left, foot], ...crown, [right, foot]], colour, 'stroke="#12122a" stroke-width="4"');
  for (let y = foot - storey; y > top + storey * 1.4; y -= storey) {
    for (let x = left + storey * .22; x < right - storey * .6; x += storey * .8) {
      body += `<path d="M${num(x)} ${num(y)}h${num(storey * .5)}v${num(storey * .56)}h${num(-storey * .5)}z" fill="${kit.chance() < .07 ? '#ffb868' : '#10102a'}"/>`;
    }
    body += `<path d="M${left} ${num(y + storey * .74)}H${right}" stroke="#1c1c3a" stroke-width="5" opacity=".7"/>`;
  }
  return body + crown.slice(1, -1).map(([x, y]) => `<path d="M${num(x)} ${num(y + 6)}q${num(kit.between(-14, 14))} ${num(-storey * .3)} ${num(kit.between(-24, 24))} ${num(-storey * kit.between(.3, .7))}" stroke="#7a5240" stroke-width="4" fill="none"/>`).join('');
}

const barrelFire = (x: number, y: number) => oval(x, y, 60, 12, '#05030c', 'opacity=".6" filter="url(#soft4)"') + glow(x, y - 90, 300, 220, 'glow', .9) + `<path d="M${x - 24} ${y - 78}q-14 -40 12 -78q6 26 16 34q0 -34 18 -50q-2 50 14 94z" fill="rgb(255,140,50)"/><path d="M${x - 10} ${y - 78}q-4 -26 10 -44q14 20 12 44z" fill="rgb(255,226,130)"/><path d="M${x - 34} ${y - 82}h68v80q-34 12 -68 0z" fill="#5a3c34" stroke="#12101e" stroke-width="3"/><path d="M${x - 34} ${y - 56}h68M${x - 34} ${y - 28}h68" stroke="#33211f" stroke-width="5"/>`;
const wreck = (x: number, y: number) => oval(x, y, 170, 18, '#05030c', 'opacity=".6" filter="url(#soft4)"') + `<path d="M${x - 160} ${y - 14}L${x - 150} ${y - 62}L${x - 76} ${y - 72}L${x - 40} ${y - 112}H${x + 60}L${x + 104} ${y - 66}L${x + 160} ${y - 54}V${y - 12}Z" fill="#6a4a4a" stroke="#12101e" stroke-width="4"/><path d="M${x - 60} ${y - 72}L${x - 32} ${y - 102}H${x + 6}V${y - 72}ZM${x + 18} ${y - 72}V${y - 102}H${x + 54}L${x + 82} ${y - 70}Z" fill="#12122a"/><path d="M${x - 150} ${y - 62}L${x - 76} ${y - 72}M${x + 104} ${y - 66}L${x + 160} ${y - 54}" stroke="#b89a9a" stroke-width="4"/>${oval(x - 98, y - 10, 28, 24, '#12101e')}${oval(x + 100, y - 10, 28, 24, '#12101e')}`;
