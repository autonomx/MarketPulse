import { glow, line, num, oval, shape, WIDTH, type Kit, type Point } from './kit';
import { mix } from './light';

const EDGE = 'stroke="#150d10" stroke-width="2"';

/** A standing beam with light down its left side. */
export function beam(kit: Kit, x: number, y: number, wide: number, high: number, colour = '#5a3826') {
  return `<rect x="${num(x)}" y="${num(y)}" width="${num(wide)}" height="${num(high)}" fill="${colour}" ${EDGE}/><rect x="${num(x + wide * .62)}" y="${num(y)}" width="${num(wide * .36)}" height="${num(high)}" fill="#2a1a18" opacity=".55"/>`
    + kit.repeat(wide / 5, () => `<path d="M${num(x + kit.between(2, wide - 2))} ${num(y + 4)}q${num(kit.between(-3, 3))} ${num(high / 2)} ${num(kit.between(-2, 2))} ${num(high - 8)}" stroke="#22130f" stroke-width="1.2" fill="none" opacity=".6"/>`)
    + `<path d="M${num(x + 2)} ${num(y + 2)}v${num(high - 4)}" stroke="#ffb35e" stroke-width="2.4" opacity=".6"/>`;
}

export function rail([x0, y0]: Point, [x1, y1]: Point, wide: number) {
  return line([[x0, y0], [x1, y1]], '#150d10', wide + 4) + line([[x0, y0], [x1, y1]], '#4f3325', wide)
    + line([[x0, y0 - wide * .32], [x1, y1 - wide * .32]], '#b57a48', 1.8, 'opacity=".7"');
}

export function fencePost(kit: Kit, x: number, y: number, high: number, wide: number) {
  return beam(kit, x - wide / 2, y - high, wide, high, '#4a3024') + `<path d="M${num(x - wide / 2 - 2)} ${num(y - high)}l${num(wide / 2 + 2)} -7l${num(wide / 2 + 2)} 7z" fill="#7a5236" ${EDGE}/>`;
}

/** A lantern hanging from the point given; its glass shines at the hours lamps are lit. */
export function lantern(x: number, y: number, size = 1) {
  const glass = `<path d="M-26 30H26L18 100H-18Z" fill="url(#window)" stroke="#1a1216" stroke-width="5"/>`;
  return glow(x, y + 58 * size, 210 * size, 210 * size, 'glow', .95) + `<g transform="translate(${num(x)} ${num(y)}) scale(${size})"><path d="M0 -4V20" stroke="#120c10" stroke-width="5"/><path d="M-34 30L0 0L34 30Z" fill="#33262a" ${EDGE}/><path d="M0 0L34 30H6Z" fill="#1c1418"/>${glass}<path d="M-8 32L-5 98M9 32L6 98M-24 50H24" stroke="#2a1a16" stroke-width="3"/>${glow(0, 66, 13, 24, 'hot')}${glow(0, 66, 66, 66, 'hot', .7)}<path d="M-22 100H22L14 112H-14Z" fill="#2a1e22" ${EDGE}/><path d="M-34 30H34" stroke="#c98a4a" stroke-width="2"/></g>`;
}

export const barrelDefs = (kit: Kit) =>
  `<linearGradient id="barrel" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#5a3524"/><stop offset=".35" stop-color="${kit.vary('#a06a42', .06)}"/><stop offset=".6" stop-color="#7d4e32"/><stop offset="1" stop-color="#33201c"/></linearGradient>`;

export function barrel(x: number, y: number, size: number) {
  const staves = [-26, -15, -4, 8, 19, 28].map((at) => `<path d="M${at} -100Q${num(at * 1.42)} -52 ${at} 4" stroke="#24140e" stroke-width="2" fill="none"/><path d="M${at + 2.5} -98Q${num(at * 1.42 + 3)} -52 ${at + 2.5} 2" stroke="#d08c50" stroke-width="1" fill="none" opacity=".5"/>`).join('');
  return `<g transform="translate(${num(x)} ${num(y)}) scale(${size})">${oval(6, 0, 62, 13, '#04050b', 'opacity=".75" filter="url(#soft4)"')}<path d="M-36 -104Q-52 -52 -36 0Q0 12 36 0Q52 -52 36 -104Z" fill="url(#barrel)" stroke="#150d10" stroke-width="2.5"/>${staves}<path d="M-41 -84Q0 -70 41 -84M-45 -34Q0 -20 45 -34" stroke="#17121a" stroke-width="9" fill="none"/><path d="M-41 -86Q0 -72 41 -86M-45 -36Q0 -22 45 -36" stroke="#8a8494" stroke-width="2" fill="none"/><ellipse cy="-104" rx="36" ry="10" fill="#8a5c3c" stroke="#150d10" stroke-width="3"/><path d="M-30 -104H30M-26 -100H27" stroke="#5a3826" stroke-width="2"/></g>`;
}

/** A post with an arm, a lantern on it and a hanging sign with a tankard: the sign of an inn. */
export function innSign(kit: Kit) {
  const board = 'M912 414Q972 432 1032 420V500Q1028 548 972 572Q918 548 912 500Z';
  const chains = 'M936 318v104M1010 336v90';
  const mug = 'M948 454H990L985 526H954ZM990 466q26 -2 22 24q-3 22 -25 21';
  return oval(884, 764, 70, 12, '#04050b', 'opacity=".7" filter="url(#soft8)"') + beam(kit, 868, 262, 30, 500, '#4f3224') + beam(kit, 862, 252, 42, 16, '#6b4530')
    + `<path d="M836 282L1056 332V352L836 304Z" fill="#5a3826" ${EDGE}/><path d="M836 283L1056 333" stroke="#ffb35e" stroke-width="2.6" opacity=".8"/><path d="M846 294L1046 340" stroke="#22130f" stroke-width="1.6" opacity=".7"/><path d="M898 372L956 316" stroke="#150d10" stroke-width="15"/><path d="M898 372L956 316" stroke="#5a3826" stroke-width="10"/><path d="M896 368L953 313" stroke="#c07c42" stroke-width="2"/>`
    + lantern(862, 298)
    + `<path d="${chains}" stroke="#150d10" stroke-width="7" stroke-dasharray="9 4"/><path d="${chains}" stroke="#8a7a78" stroke-width="2.4" stroke-dasharray="9 4"/><path d="${board}" transform="translate(8 5)" fill="#1a0f0e"/><path d="${board}" fill="#6a3a24" stroke="#1a0f0e" stroke-width="4"/><path d="M922 427Q972 442 1022 431V498Q1018 538 972 560Q926 538 922 498Z" fill="#7d4529" stroke="#c98a50" stroke-width="2.6"/>`
    + `<g fill="none" stroke-linejoin="round" stroke-linecap="round"><path d="${mug}" stroke="#20100c" stroke-width="13" transform="translate(3 4)"/><path d="${mug}" stroke="#ffe0a4" stroke-width="7"/></g><path d="M956 478H983L980 520H959Z" fill="#c8702a"/><path d="M944 455q6 -13 17 -8q8 -12 18 0q12 -4 14 9z" fill="#fff0cc"/>`;
}

/** Cobbles from the horizon to the eye, wet or dry; `warmth` says where light from a door falls on them. */
export function cobbles(kit: Kit, top: number, bottom: number, warmth: (x: number) => number) {
  let drawn = '';
  for (let y = top; y < bottom;) {
    const near = (y - top + 12) / 390;
    const high = 5 + near * 38;
    for (let x = -80 - kit.between(0, high * 2); x < WIDTH + 80;) {
      const wide = high * 2 * kit.between(.6, 1.45);
      const middle = y + high / 2 + kit.between(-.16, .16) * high;
      const tall = high * kit.between(.86, 1.1);
      const shift = high * .09;
      const [left, right, upper, lower, corner] = [x + 1, x + wide - 1, middle - tall / 2 + 1, middle + tall / 2 - 1, tall * .42];
      const near2 = (value: number) => num(value + kit.between(-shift, shift));
      const warm = warmth(x + wide / 2);
      drawn += `<path d="M${near2(left + corner)} ${near2(upper)}L${near2(right - corner)} ${near2(upper)}Q${near2(right)} ${near2(upper)} ${near2(right)} ${near2(middle)}Q${near2(right)} ${near2(lower)} ${near2(right - corner)} ${near2(lower)}L${near2(left + corner)} ${near2(lower)}Q${near2(left)} ${near2(lower)} ${near2(left)} ${near2(middle)}Q${near2(left)} ${near2(upper)} ${near2(left + corner)} ${near2(upper)}Z" fill="${kit.vary(mix('#343d5e', '#6a4a3c', warm * .6), .32)}" fill-opacity="${kit.between(.1, .36).toFixed(2)}" stroke="#04050d" stroke-width="${num(1.4 + near * 3.4)}" stroke-opacity=".62"/>`;
      if (kit.chance() < .6) {
        drawn += `<path d="M${num(x + wide * kit.between(.18, .3))} ${num(upper + high * .13)}q${num(wide * .2)} ${num(-high * .08)} ${num(wide * kit.between(.25, .5))} ${num(high * kit.between(-.02, .05))}" stroke="${kit.chance() < warm * 1.2 ? '#ffc27a' : '#7f97d0'}" stroke-width="${num(.8 + near * 1.9)}" stroke-linecap="round" fill="none" opacity="${kit.between(.1, .5).toFixed(2)}"/>`;
      }
      x += wide;
    }
    y += high;
  }
  return drawn;
}

/** A stone wall between two points of its top edge, block by block. */
export function stoneBlocks(kit: Kit, [left, right]: readonly [number, number], [top, bottom]: readonly [number, number], size: number, colour: string, topAt: (x: number) => number = () => top) {
  let drawn = '';
  for (let y = top, row = 0; y < bottom; y += size, row += 1) {
    for (let x = left - (row % 2) * size * .8; x < right;) {
      const wide = size * kit.between(1.3, 2.2);
      const [from, to] = [Math.max(left, x), Math.min(right, x + wide)];
      if (to - from > 3 && y + size * .5 > topAt((from + to) / 2)) {
        drawn += shape([[from + 1, y + 1], [to - 1, y + 1], [to - 1, Math.min(bottom, y + size) - 1], [from + 1, Math.min(bottom, y + size) - 1]], kit.vary(colour, .18), 'stroke="#0d0f1e" stroke-width="1.4"');
      }
      x += wide;
    }
  }
  return drawn;
}
