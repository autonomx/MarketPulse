import { downward, glow, HEIGHT, num, outward, oval, WIDTH, type Kit } from './kit';
import { asIs, cloudOf, mix } from './light';

export interface SkyPlan {
  /** Where the sun or the moon stands, across the picture. */
  discAt: number;
  sky: string;
}

/** The whole sky: its colours, stars, the sun or the moon, and as much cloud as the weather has. */
export function drawSky(kit: Kit, { discAt, sky }: SkyPlan) {
  const { light } = kit;
  const [top, high, low, horizon, haze] = light.sky;
  const cover = cloudOf(sky);
  const shade = light.clouds[2];
  const defs = downward('sky', [0, asIs(top)], [.3, asIs(high)], [.55, asIs(low)], [.72, asIs(horizon)], [1, asIs(haze)])
    + outward('halo', [0, asIs(mix(light.disc.glow, '#ffffff', .5)), .65], [.2, asIs(light.disc.glow), .4], [.5, asIs(light.disc.glow), .15], [1, asIs(light.disc.glow), 0])
    + outward('disc', [0, asIs('#ffffff')], [.7, asIs(light.disc.colour)], [1, asIs(mix(light.disc.colour, light.disc.glow, .5))]);
  let body = `<rect width="${WIDTH}" height="${HEIGHT}" fill="url(#sky)"/>`;
  body += kit.repeat(light.stars * (1 - cover * .9), () =>
    `<circle cx="${num(kit.between(0, WIDTH))}" cy="${num(kit.between(0, 330))}" r="${num(kit.between(.6, 1.7))}" fill="${asIs('#e6eeff')}" opacity="${num(kit.between(.2, .9))}"/>`);
  if (cover < .9) body += drawDisc(kit, discAt, 400 - light.disc.height * 296);
  // Long banks low over the land first, then higher ones, more of them the more cloud there is.
  const banks = Math.round(2 + cover * 9);
  body += kit.repeat(banks, (index) => {
    const share = index / banks;
    return drawBank(kit, kit.between(-160, WIDTH - 260), 470 - share * 330 + kit.between(-30, 30), kit.between(300, 560) * (.8 + cover * .5), kit.between(64, 116) * (.8 + cover * .5), .55 + cover * .4);
  });
  if (cover >= .9) body += `<rect width="${WIDTH}" height="620" fill="${asIs(shade)}" opacity=".35"/>`;
  const wisps = (id: string, colour: string, seed: number, gain: number, bias: number) => ({
    defs: kit.noise(id, { colour, across: .004, down: .011, octaves: 5, gain, bias, seed }),
    body: `<rect width="${WIDTH}" height="760" fill="#fff" filter="url(#${id})" opacity="${num(.3 + cover * .4)}"/>`,
  });
  // `noise` recolours by the hour itself, so it is given the night's colours.
  const [dark, pale] = [wisps('wisps-dark', '#0c1a44', 31, 4.2, -2.2 + cover * .3), wisps('wisps-pale', '#a9c4f6', 14, 4.6, -2.8 + cover * .3)];
  return { defs: defs + dark.defs + pale.defs, body: body + (light.lamps > .8 ? dark.body : '') + pale.body };
}

function drawDisc(kit: Kit, x: number, y: number) {
  const { disc } = kit.light;
  let body = oval(x, y, disc.size * 6, disc.size * 6, 'url(#halo)') + oval(x, y, disc.size, disc.size, 'url(#disc)');
  if (disc.isMoon) {
    for (const [across, down, size] of [[-.3, -.35, .2], [.25, -.1, .26], [-.15, .3, .17], [.4, .4, .13], [-.55, .1, .12], [.1, -.6, .1]]) {
      body += oval(x + across * disc.size, y + down * disc.size, size * disc.size, size * disc.size * .86, asIs('#8fa6d8'), 'opacity=".42" filter="url(#soft4)"');
    }
  }
  return body;
}

/** A bank of cloud: puffs, lit from above. */
function drawBank(kit: Kit, x: number, y: number, wide: number, high: number, opacity: number) {
  const depths = kit.light.clouds.map(() => '');
  const puffs = Math.round(wide / 13);
  for (let index = 0; index < puffs; index += 1) {
    const along = (index + kit.chance()) / puffs;
    const swell = Math.sin(along * Math.PI) ** .7 * (.62 + .38 * Math.sin(along * 9 + x));
    const size = kit.between(.16, .42) * high * (.4 + .6 * swell);
    const centre = y - swell * high * kit.between(.15, .95);
    kit.light.clouds.forEach((colour, depth) => {
      depths[depth] += oval(x + wide * along - depth * 3, centre + size * [0, .3, .66, 1.08][depth], size * (1.25 + depth * .12), size, asIs(colour), 'opacity=".82"');
    });
  }
  // The deepest first, so every puff's lit edge stays on top.
  return `<g filter="url(#soft8)" opacity="${num(opacity)}">${depths.reverse().join('')}</g>`;
}

/** Haze lying over far land: what gives a picture its depth. */
export const haze = (kit: Kit, y: number, high: number, opacity: number) =>
  `<rect x="-60" y="${y}" width="${WIDTH + 120}" height="${high}" fill="${asIs(mix(kit.light.sky[3], kit.light.sky[4], .3))}" opacity="${opacity}" filter="url(#soft30)"/>`;

const TOWERS: readonly (readonly [x: number, y: number, wide: number, high: number, cone: number])[] = [
  [-104, 8, 24, 58, 34], [96, 10, 24, 56, 36], [-78, 6, 60, 46, 0], [30, 8, 68, 50, 0], [-58, 4, 22, 86, 38], [-34, 6, 70, 72, 0],
  [-22, 4, 26, 104, 44], [38, 4, 25, 132, 58], [14, 4, 20, 84, 30], [70, 6, 22, 78, 34], [-6, 12, 34, 40, 26],
];

/** A slim tower far off, with a pointed roof or a battlement. */
export function spire(kit: Kit, x: number, y: number, wide: number, high: number, cone: number, windows = 2) {
  const [near, dark] = ['#5a6ca6', '#2a3668'];
  let body = `<path d="M${num(x)} ${num(y)}h${num(wide)}v${num(-high)}h${num(-wide)}z" fill="${dark}"/><path d="M${num(x + wide * .42)} ${num(y)}h${num(wide * .58)}v${num(-high)}h${num(-wide * .58)}z" fill="${near}"/>`;
  if (cone) {
    body += `<path d="M${num(x - wide * .18)} ${num(y - high)}L${num(x + wide / 2)} ${num(y - high - cone)}L${num(x + wide * 1.18)} ${num(y - high)}Z" fill="#26305c"/><path d="M${num(x + wide / 2)} ${num(y - high)}V${num(y - high - cone)}L${num(x + wide * 1.18)} ${num(y - high)}Z" fill="#46568f"/>`;
  } else {
    body += kit.repeat(4, (index) => `<rect x="${num(x + (index * wide) / 3.6 - 1)}" y="${num(y - high - 5)}" width="${num(wide / 6)}" height="6" fill="${index < 2 ? dark : near}"/>`);
  }
  return body + kit.repeat(windows, () => {
    const [left, top] = [x + wide * kit.between(.3, .72), y - high * kit.between(.15, .88)];
    return glow(left + 1.5, top + 3, 9, 9, 'glow', .8) + `<rect x="${num(left)}" y="${num(top)}" width="3.4" height="6.4" rx="1.4" fill="#ffd27a"/>`;
  });
}

export const castle = (kit: Kit, x: number, y: number, size: number) =>
  `<g transform="translate(${x} ${y}) scale(${size})">${TOWERS.map((tower) => spire(kit, ...tower, 3)).join('')}${glow(14, -10, 100, 34, 'glow', .5)}</g>`;
