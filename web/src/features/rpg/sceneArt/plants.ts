import { line, num, oval, shape, type Kit, type Point } from './kit';
import { mix } from './light';

/** A clump of leaves: its middle, its half width and height, and how many. */
export type Clump = readonly [x: number, y: number, rx: number, ry: number, count: number];

export const GREENS = ['#14241c', '#1e3a24', '#2f5a2e', '#487a38', '#6a9a44'] as const;
export const DISTANT_GREENS = ['#0d1a3c', '#142651', '#1e3768', '#2b4a80'] as const;
/** Leaves right before the eye, dark against the picture. */
export const NEAR_GREENS = ['#07101a', '#0e2020', '#173426', '#264c30', '#3c6a3a'] as const;

/** Leaves in clumps, darker below. `rim` colours a few of the upper ones. */
export function leaves(kit: Kit, clumps: readonly Clump[], colours: readonly string[], [small, large]: readonly [number, number] = [5, 11], rim: readonly string[] = []) {
  return clumps.map(([x, y, rx, ry, count]) => oval(x, y, rx * .8, ry * .8, colours[0], 'filter="url(#soft8)"') + kit.repeat(count, () => {
    const turn = kit.between(0, Math.PI * 2);
    const out = Math.sqrt(kit.chance()) * 1.05;
    const down = Math.sin(turn) * out;
    const length = kit.between(small, large);
    const height = Math.min(1, Math.max(0, .5 - down * .5 + kit.between(-.3, .3)));
    const colour = height > .78 && rim.length && kit.chance() < .5 ? kit.pick(rim) : colours[Math.min(colours.length - 1, Math.floor(height * colours.length))];
    return `<path d="M0 0Q${num(length * .5)} ${num(-length * .42)} ${num(length)} 0Q${num(length * .5)} ${num(length * .42)} 0 0Z" transform="translate(${num(x + Math.cos(turn) * rx * out)} ${num(y + down * ry)}) rotate(${Math.round(kit.between(0, 360))})" fill="${colour}"/>`;
  })).join('');
}

export function flowers(kit: Kit, [x, y, rx, ry, count]: Clump, colours: readonly string[], [small, large]: readonly [number, number] = [4, 8]) {
  return kit.repeat(count, () => {
    const turn = kit.between(0, Math.PI * 2);
    const out = Math.sqrt(kit.chance());
    const colour = kit.pick(colours);
    const petals = [0, 72, 144, 216, 288].map((angle) => `<ellipse cy="-5" rx="3.6" ry="5.4" transform="rotate(${angle})" fill="${kit.vary(colour, .14)}"/>`).join('');
    return `<g transform="translate(${num(x + Math.cos(turn) * rx * out)} ${num(y + Math.sin(turn) * ry * out)}) rotate(${Math.round(kit.between(0, 72))}) scale(${(kit.between(small, large) / 8).toFixed(2)})">${petals}<circle r="2.4" fill="#ffe08a"/></g>`;
  });
}

/** Blades of grass standing between two heights of the picture. */
export function grass(kit: Kit, [left, right]: readonly [number, number], groundAt: (x: number) => number, count: number, tall: number, colours: readonly string[] = ['#182c28', '#1c3a2a', '#2a5230', '#3d6a38']) {
  return kit.repeat(count, () => {
    const x = kit.between(left, right);
    return `<path d="M${num(x)} ${num(groundAt(x))}q${num(kit.between(-4, 4))} ${num(-tall * kit.between(.3, .6))} ${num(tall * kit.between(-.3, .3))} ${num(-tall * kit.between(.6, 1.1))}" stroke="${kit.pick(colours)}" stroke-width="${num(1.2 + tall / 24)}" fill="none"/>`;
  });
}

/** A branch or a trunk: dark, with light down one side. */
export function limb(points: readonly Point[], width: number, colour = '#241a20') {
  const lit = points.map(([x, y]) => [x + width * .26, y - width * .1] as const);
  return line(points, colour, width, 'stroke-linecap="round" stroke-linejoin="round"') + line(lit, mix(colour, '#8f86a8', .4), width * .18, 'stroke-linecap="round" stroke-linejoin="round" opacity=".8"');
}

export function pine(kit: Kit, x: number, y: number, high: number, colour = '#17294f', lit = '#48689f') {
  return shape([[x - high * .018, y], [x + high * .018, y], [x + high * .01, y - high * .3], [x - high * .01, y - high * .3]], '#170f14') + kit.repeat(8, (index) => {
    const top = y - high + high * index * .115;
    const wide = high * (.05 + .032 * index) * kit.between(.9, 1.1);
    return `<path d="M${num(x)} ${num(top)}L${num(x + wide)} ${num(top + high * .2)}L${num(x + wide * .4)} ${num(top + high * .17)}L${num(x)} ${num(top + high * .22)}L${num(x - wide * .5)} ${num(top + high * .17)}L${num(x - wide)} ${num(top + high * .2)}Z" fill="${mix(colour, '#000000', index * .03)}"/>`
      + `<path d="M${num(x)} ${num(top)}L${num(x + wide)} ${num(top + high * .2)}L${num(x + wide * .4)} ${num(top + high * .13)}Z" fill="${lit}" opacity=".55"/>`;
  });
}

/** A broad old tree: roots, a trunk that forks, and its crown in clumps (none in `bare`). */
export function oldTree(kit: Kit, x: number, y: number, high: number, look: { greens: readonly string[]; rim?: readonly string[]; bare?: boolean; bark?: string }) {
  const wide = high * .085;
  const bark = look.bark ?? '#2a2028';
  const fork: Point = [x + kit.between(-.04, .04) * high, y - high * .46];
  const roots = [-2.1, -1.2, 1.1, 2.2].map((out) => limb([[x + out * wide * .3, y - high * .07], [x + out * wide * .8, y - high * .01], [x + out * wide * 1.5, y + high * .015]], wide * .42, bark)).join('');
  const trunk = shape([[x - wide * .9, y + 4], [x - wide * .5, y - high * .16], [fork[0] - wide * .42, fork[1]], [fork[0] + wide * .42, fork[1]], [x + wide * .55, y - high * .16], [x + wide * .95, y + 4]], bark)
    + shape([[x + wide * .3, y + 4], [x + wide * .2, y - high * .16], [fork[0] + wide * .16, fork[1]], [fork[0] + wide * .42, fork[1]], [x + wide * .55, y - high * .16], [x + wide * .95, y + 4]], mix(bark, '#8f86a8', .32));
  const seams = kit.repeat(9, () => {
    const across = kit.between(-.42, .42) * wide;
    const from = kit.between(.02, .3) * high;
    return line([[x + across, y - from], [x + across * .8 + kit.between(-3, 3), y - from - high * .06], [x + across * .7, y - from - high * kit.between(.09, .16)]], mix(bark, '#000000', .45), 1.6, 'opacity=".7"');
  });
  const tips = [[-.3, -.7], [-.16, -.86], [.05, -.94], [.22, -.82], [.33, -.64]].map(([across, up]) => [x + across * high * kit.between(.9, 1.1), y + up * high * kit.between(.95, 1.04)] as const);
  const boughs = tips.map((tip) => {
    const bend: Point = [(fork[0] + tip[0]) / 2 + (tip[0] - x) * .16, (fork[1] + tip[1]) / 2 + high * .03];
    const twigs = look.bare ? kit.repeat(5, () => line([[(bend[0] + tip[0]) / 2, (bend[1] + tip[1]) / 2], [tip[0] + kit.between(-.1, .1) * high, tip[1] + kit.between(-.1, .04) * high]], bark, wide * .09)) : '';
    return limb([fork, bend, tip], wide * .36, bark) + twigs;
  }).join('');
  const crown = look.bare ? '' : leaves(kit, tips.map(([left, top]) => [left, top, high * kit.between(.17, .23), high * kit.between(.12, .16), high * .5] as Clump), look.greens, [high * .013, high * .028], look.rim);
  return roots + trunk + seams + boughs + crown;
}

export function palm(kit: Kit, x: number, y: number, high: number, lean: number) {
  const top: Point = [x + high * lean, y - high];
  const trunk = `<path d="M${num(x)} ${num(y)}Q${num(x - high * lean * .5)} ${num(y - high * .5)} ${num(top[0])} ${num(top[1])}" stroke="#4d3a34" stroke-width="${num(high * .055)}" fill="none"/><path d="M${num(x)} ${num(y)}Q${num(x - high * lean * .5)} ${num(y - high * .5)} ${num(top[0])} ${num(top[1])}" stroke="#8d6f58" stroke-width="${num(high * .055)}" stroke-dasharray="3 ${num(high * .04)}" fill="none"/>`;
  return oval(x, y, high * .16, high * .025, '#04050b', 'opacity=".5" filter="url(#soft4)"') + trunk + kit.repeat(11, (index) => {
    const turn = -Math.PI * (index / 10) + kit.between(-.1, .1);
    const [out, up] = [Math.cos(turn) * high * .46, Math.sin(turn) * high * .2];
    return `<path d="M${num(top[0])} ${num(top[1])}Q${num(top[0] + out * .6)} ${num(top[1] + up - high * .12)} ${num(top[0] + out)} ${num(top[1] + up + high * .16)}Q${num(top[0] + out * .5)} ${num(top[1] + up * .6 + high * .02)} ${num(top[0])} ${num(top[1] + 6)}Z" fill="${kit.pick(['#1c3a30', '#2c5a3c', '#24483a', '#4a7a4a'])}"/>`;
  });
}
