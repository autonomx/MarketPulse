import { glow, line, num, outward, shape, type Kit, type Point } from '../kit';
import { barrel, barrelDefs, cobbles, fencePost, innSign, rail } from '../townPieces';
import { castle, haze, spire } from '../skyPieces';
import { DISTANT_GREENS, flowers, grass, leaves } from '../plants';
import { houseDefs, timberHouse, type HousePlan } from '../timberHouse';
import { fogOver, layer, leafFrame, plain, skyWith, type SceneDrawing } from '../layers';
import { roofed, skyline } from '../scenery';
import { growthOf } from '../season';
import type { SceneView } from '../sceneView';

const INN: HousePlan = {
  x: 2.54, z: 30, length: 20.6, width: 7.41, eave: 6.9, top: 12.1, floor: 3.8, posts: [3.7, 6.96, 10.8, 15],
  upstairs: [2.08, 5.3, 8.9, 12.9, 17.6], downstairs: [2.08, 5.4, 13.1, 17.4],
  gable: [[3.7, 9.1, .45, .8], [1.75, 5.4, .5, .7], [1.75, 2.2, .5, .74], [5.6, 5.4, .5, .7]],
  door: 9.25, dormers: [2.85, 8.4, 14.5], chimney: [14, 3.05, 14.6], flowerBox: [2.08], isNear: true,
};
const COTTAGE: Omit<HousePlan, 'x' | 'z'> = {
  length: 9, width: 5.6, eave: 5, top: 9, floor: 2.7, posts: [3, 6], upstairs: [1.6, 4.4, 7.2], downstairs: [1.6, 4.4, 7.2],
  gable: [[2.8, 6, .4, .6], [1.6, 1.7, .45, .65], [4, 1.7, .45, .65]], wall: '#8d7f8c', side: '#6d6880', roof: '#38406a',
};
const SHORT = { length: 7, upstairs: [1.6, 4.6], downstairs: [1.6, 4.6], posts: [3.2] };
const VILLAGE: readonly HousePlan[] = [
  { x: -49, z: 96, lit: .5 }, { x: -34, z: 98, lit: .6, angle: 32 }, { x: -22, z: 96, lit: .6, eave: 6.6, top: 11 }, { x: -10, z: 94, lit: .7, angle: 26 },
  { x: -42, z: 80, lit: .5, angle: 30, eave: 6, top: 10.4 }, { x: -29.5, z: 82, lit: .6 }, { x: -18.5, z: 80, lit: .8, angle: 36, eave: 6.4, top: 11, wall: '#9c8a90' },
  { x: -9.6, z: 78, lit: .8, ...SHORT }, { x: -33, z: 64, lit: .6, angle: 24, ...SHORT, wall: '#9c8a90' }, { x: -14, z: 63, lit: .9, angle: 38, ...SHORT },
  { x: 33.5, z: 58, angle: 20, length: 8, lit: .8, eave: 7.2, top: 11, floor: 4, wall: '#b0958c', side: '#8b7a86' },
  { x: 25.6, z: 52, angle: 12, length: 4.4, width: 5, upstairs: [1.2, 3.2], downstairs: [], posts: [2.2], lit: .9, eave: 6.4, top: 10, floor: 3.6, wall: '#a98c84' },
].map((house) => ({ ...COTTAGE, ...house }));

/** An inn's yard at the edge of a town: the scene of every place that has no drawing of its own yet. */
export function drawInn(view: SceneView): SceneDrawing {
  const growth = growthOf(view);
  /** Snow lies on every roof. */
  const covered = (plan: HousePlan): HousePlan => roofed(view, growth.hasFlowers ? plan : { ...plan, flowerBox: [] });
  return {
    sky: skyWith(view, 1504, (kit) => `<path d="M1450 470Q1530 330 1620 306Q1740 286 1850 304Q1920 316 1980 306V720H1400Q1410 520 1450 470Z" fill="#12214a"/>`
      + skyline(kit, view, [1712, 308], () => castle(kit, 1712, 308, 1.14), [900, 430])
      + leaves(kit, [[1560, 380, 80, 46, 220], [1650, 344, 110, 40, 260], [1790, 340, 120, 40, 260], [1900, 350, 90, 50, 220], [1500, 460, 80, 60, 220], [1620, 450, 140, 70, 400], [1800, 450, 170, 80, 460]],
        ['#0c1838', '#13244c', '#1d3563', '#29487a', '#3a5e90'], [5, 10], ['#6f93c8'])
      + haze(kit, 470, 120, .35)),
    far: layer(view, 2, (kit) => {
      let defs = '';
      let body = `<path d="M-60 520Q160 440 380 500T820 470T1200 520V760H-60Z" fill="#1a2a58"/>`
        + leaves(kit, [[90, 520, 160, 50, 220], [330, 510, 170, 46, 220], [600, 500, 170, 44, 220], [860, 500, 120, 44, 150]], DISTANT_GREENS, [5, 10], ['#5f84bf'])
        + spire(kit, 700, 560, 30, 120, 70, 3) + spire(kit, 742, 570, 24, 86, 46) + spire(kit, 352, 560, 26, 90, 54) + spire(kit, 560, 580, 22, 70, 44, 1)
        + haze(kit, 470, 130, .3);
      VILLAGE.forEach((plan, index) => {
        if (index === VILLAGE.length - 2) {
          body += haze(kit, 540, 170, .22) + `<path d="M1560 560Q1700 470 1980 480V760H1560Z" fill="#16244c"/>` + leaves(kit, [[1640, 520, 80, 40, 150], [1900, 510, 90, 40, 180]], DISTANT_GREENS, [5, 10]);
        }
        const house = timberHouse(kit, covered(plan));
        defs += house.defs;
        body += house.body + house.shine;
      });
      return { defs, body: body + townGate(kit) + `<path d="M-60 694H1980V760H-60Z" fill="#141c3c"/>` + fogOver(kit, view.sky) };
    }),
    middle: layer(view, 3, (kit) => {
      const inn = timberHouse(kit, covered(INN));
      const ground = plain('ground', growth.isSnowy ? ['#7f93c0', '#5d70a4', '#3c4a78'] : ['#2d3350', '#1f2440', '#0a0c1a']);
      const [doorX, doorY] = inn.at(9.25, 0, 0);
      const corner = inn.at(0, 0, 0);
      const [left, near, right] = [inn.at(-.2, 0, 7.6), inn.at(-.2, 0, -.2), inn.at(20.8, 0, -.2)];
      const isWet = !growth.isSnowy;
      const mirror = isWet ? `<g mask="url(#mirror)" opacity=".95"><g filter="url(#ripples)"><g transform="translate(0 ${num(corner[1] * 2)}) scale(1 -1)">${inn.body}</g></g></g>` : '';
      const foot: Point[] = [left, near, right, [right[0], right[1] + 16], [corner[0], corner[1] + 26], [left[0], left[1] + 16]];
      const body = ground.body + mirror + `<rect x="-60" y="700" width="2100" height="400" fill="#0a0e22" opacity="${isWet ? .16 : 0}"/>` + glow(1290, 860, 420, 190, 'glow', .34)
        + `<g opacity="${isWet ? 1 : .22}">${cobbles(kit, 702, 1110, (x) => Math.exp(-(((x - 1330) / 330) ** 2)))}</g>`
        + `<rect x="-60" y="700" width="2100" height="400" fill="#fff" filter="url(#wet)" opacity="${isWet ? .16 : .3}"/>`
        + glow(doorX, doorY + 30, 260, 70, 'glow', .95) + glow(doorX - 10, doorY + 130, 90, 230, 'glow', .75)
        + [1027, 1165, 1274, 1482, 1577].map((x) => glow(x, 790, 42, 120, 'glow', .5)).join('') + glow(1180, 760, 330, 80, 'glow', .45)
        + shape(foot, '#05050d', 'opacity=".7" filter="url(#soft8)"')
        + watchTower(kit) + `<g filter="url(#uneven)">${inn.body}</g>${inn.shine}`;
      return { defs: houseDefs(kit) + inn.defs + ground.defs + wetDefs(kit), body };
    }),
    near: layer(view, 4, (kit) => ({ defs: barrelDefs(kit), body: yard(kit, growth) + leafFrame(kit, growth) })),
  };
}

const wetDefs = (kit: Kit) => outward('shown', [0, '#fff', .95], [.55, '#fff', .55], [1, '#fff', 0])
  + `<mask id="mirror"><ellipse cx="1275" cy="690" rx="350" ry="400" fill="url(#shown)" filter="url(#soft30)"/></mask>`
  + `<filter id="ripples" x="-5%" y="-5%" width="110%" height="115%"><feGaussianBlur in="SourceGraphic" stdDeviation="2.5 11" result="soft"/><feTurbulence type="fractalNoise" baseFrequency=".014 .09" numOctaves="3" seed="6" result="noise"/><feDisplacementMap in="soft" in2="noise" scale="34" xChannelSelector="R" yChannelSelector="G"/></filter>`
  + kit.noise('wet', { colour: '#a9c0f0', across: .006, down: .06, octaves: 4, gain: 3.4, bias: -1.7, seed: 9 });

function yard(kit: Kit, growth: ReturnType<typeof growthOf>) {
  const planter = `<g transform="translate(922 760) scale(1.1)"><ellipse cx="4" rx="58" ry="12" fill="#04050b" opacity=".75" filter="url(#soft4)"/><path d="M-46 -70Q-46 -30 -36 0Q0 11 36 0Q46 -30 46 -70Z" fill="url(#barrel)" stroke="#150d10" stroke-width="2.5"/><path d="M-46 -52Q0 -40 46 -52M-42 -18Q0 -6 42 -18" stroke="#17121a" stroke-width="8" fill="none"/><path d="M-46 -54Q0 -42 46 -54M-42 -20Q0 -8 42 -20" stroke="#8a8494" stroke-width="1.8" fill="none"/></g>`;
  return rail([566, 664], [742, 646], 10) + rail([566, 690], [742, 686], 10) + rail([742, 644], [882, 640], 13) + rail([742, 686], [882, 690], 13) + rail([742, 724], [882, 734], 12)
    + fencePost(kit, 610, 708, 64, 14) + fencePost(kit, 676, 722, 78, 16) + fencePost(kit, 742, 752, 122, 20) + fencePost(kit, 808, 756, 126, 20)
    + innSign(kit) + barrel(1004, 756, 1.02) + planter
    + leaves(kit, [[920, 660, 70, 34, 330], [884, 678, 40, 24, 120], [968, 680, 40, 22, 120], [920, 634, 46, 26, 140]], growth.leaves, [7, 14], growth.rim)
    + (growth.hasFlowers ? flowers(kit, [922, 650, 68, 32, 38], growth.flowers, [5, 9]) : '')
    + grass(kit, [540, 870], (x) => 706 + (x - 540) * .09 + kit.between(-14, 14), 220, 20, growth.leaves.slice(0, 4))
    + glow(862, 466, 240, 240, 'glow', .28);
}

/** The keep behind the inn's roof. */
function watchTower(kit: Kit) {
  const [x, y] = [1138, 128];
  let body = shape([[x, y + 30], [x + 34, y + 36], [x + 34, 250], [x, 250]], '#262b4c') + shape([[x + 34, y + 36], [x + 98, y + 28], [x + 98, 250], [x + 34, 250]], '#39406a');
  for (let row = 0; row < 6; row += 1) body += kit.repeat(4, (index) => `<rect x="${x + 36 + index * 16 - (row % 2) * 6}" y="${y + 48 + row * 15}" width="14" height="12" fill="${kit.vary('#454d78', .16)}"/>`);
  body += kit.repeat(5, (index) => `<rect x="${x - 4 + index * 22}" y="${y + 18 + (index < 2 ? index * 4 : 8 - index * 2)}" width="14" height="20" fill="${index < 2 ? '#2d3358' : '#4a5280'}" stroke="#141830"/>`);
  return body + shape([[x + 46, y + 20], [x + 76, y - 44], [x + 104, y + 16]], '#343a62', 'stroke="#141830" stroke-width="1.5"') + shape([[x + 76, y - 44], [x + 104, y + 16], [x + 78, y + 19]], '#5a6596')
    + line([[x + 76, y - 42], [x + 76, y - 86]], '#232846', 3);
}

function townGate(kit: Kit) {
  const stones = kit.repeat(80, () => `<rect x="${num(kit.between(0, 164))}" y="${num(kit.between(2, 118))}" width="${num(kit.between(8, 14))}" height="6" fill="${kit.vary('#6d6680', .18)}"/>`);
  const bars = kit.repeat(12, (index) => `<path d="M${4 + index * 15} -28v22" stroke="#4a4660" stroke-width="4"/>`);
  const slits = [14, 146].map((x) => `<rect x="${x}" y="46" width="18" height="26" fill="url(#window)" stroke="#2a2030" stroke-width="3"/>`).join('');
  return `<g transform="translate(1664 566)"><path d="M0 0H176V126H0Z" fill="#5c5670"/>${stones}<path d="M0 -8H176V4H0Z" fill="#8a8098"/>${bars}<path d="M-2 -28H178" stroke="#8a8098" stroke-width="5"/><path d="M50 126V66Q50 20 90 20T130 66V126Z" fill="#8f827c"/><path d="M58 126V68Q58 30 90 30T122 68V126Z" fill="url(#window)"/><path d="M58 126V68Q58 30 90 30L84 126Z" fill="#c9701e" opacity=".5"/><path d="M70 126V92h12v34zM98 126V88h14v38z" fill="#7a3a16" opacity=".6"/>${glow(90, 80, 120, 120)}${slits}</g>`;
}
