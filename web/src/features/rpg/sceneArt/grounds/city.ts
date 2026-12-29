import { downward, glow, num, outward, shape, WIDTH, type Kit } from '../kit';
import { lightOf, type SceneLight } from '../light';
import { fogOver, layer, skyWith, type SceneDrawing } from '../layers';
import type { SceneView } from '../sceneView';

export const NEON = ['#3fe0ff', '#ff3fb0', '#ffc83e'] as const;
/** Where the street's lines run together, and the water's edge. */
const [MIDDLE, WATERLINE] = [1212, 740];
const GLYPHS = ['M-10 -8h20M0 -8v18M-10 10h20', 'M-10 -9v18h20v-18M-10 0h20', 'M-9 -9l18 18M9 -9l-18 18', 'M-10 -9h20v9h-20v10h20'];

/** The neon's own sky from dusk to dawn; by day the city has the hour's. */
export function cityLight(view: SceneView): SceneLight {
  const light = lightOf(view.light, view.sky);
  if (view.light === 'day' || view.light === 'dawn') return light;
  return {
    ...light, sky: ['#0a0620', '#3d1c66', '#a83a86', '#ff8a6a', '#54265e'], stars: 0, gamma: Math.min(light.gamma, 1), lamps: 1,
    clouds: ['#d06ab0', '#8a3f94', '#4a2470', '#26124a'],
  };
}

/** A great city by the water: towers with lit windows, signs, and a railing before the eye. */
export function drawCity(view: SceneView): SceneDrawing {
  const light = cityLight(view);
  return {
    sky: skyWith(view, 560, (kit) => {
      let body = glow(1212, 640, 920, 400, 'hot', .3);
      for (let x = -20; x < WIDTH;) {
        const wide = kit.between(60, 120);
        body += tower(kit, x, wide, kit.between(270, 470), 760, 'far', .32);
        x += wide + kit.between(5, 34);
      }
      return `<defs>${fills}</defs>${body}<rect x="-60" y="480" width="2040" height="270" fill="#ff6ab8" opacity=".2" filter="url(#soft16)"/>`;
    }, light),
    far: layer(view, 2, (kit) => ({
      defs: fills + signLights,
      body: ([[24, 156, 290], [228, 144, 370], [432, 156, 230], [648, 144, 340], [840, 132, 280], [1380, 132, 260], [1548, 156, 350], [1740, 168, 210]] as const)
        .map(([x, wide, top]) => tower(kit, x, wide, top, 800, 'middle', .42)).join('')
        + sign(1416, 340, 55, 205, 1) + sign(864, 370, 48, 152, 0) + sign(480, 300, 50, 162, 2) + fogOver(kit, view.sky),
    }), light),
    middle: layer(view, 3, (kit) => {
      const shimmer = kit.repeat(230, () => {
        const y = WATERLINE + 8 + kit.chance() ** 1.6 * 330;
        const near = (y - WATERLINE) / 80;
        return `<rect x="${num(kit.between(-40, WIDTH))}" y="${num(y)}" width="${num(kit.between(24, 72) * (1 + near * .6))}" height="${num(2 + near)}" rx="2" fill="${kit.pick(NEON)}" opacity="${num(kit.between(.12, .6))}"/>`;
      });
      return {
        defs: fills + signLights + downward('water', [0, '#5a2466'], [.4, '#1c1238'], [1, '#080616']),
        body: `<path d="M-60 ${WATERLINE}H1980V1140H-60Z" fill="url(#water)"/>${shimmer}`
          + ([[-60, 204, 150], [180, 180, 410], [1488, 180, 380], [1704, 264, 90]] as const).map(([x, wide, top]) => tower(kit, x, wide, top, 800, 'near', .5)).join('')
          + sign(1740, 230, 77, 313, 0) + sign(1524, 490, 62, 184, 1)
          + `<path d="M1032 618l360 -36v15l-360 38z" fill="#241a48"/><path d="M1032 618l360 -36v5l-360 36z" fill="#8fe9ff"/><path d="M1056 632v170M1368 598v200" stroke="#17102f" stroke-width="14"/>`,
      };
    }, light),
    near: layer(view, 4, () => ({
      defs: downward('edge', [0, '#7df0ff'], [1, '#ff3fb0']),
      body: `<path d="M840 956H1980V1140H768Z" fill="#0b0818"/><path d="M840 956H1980v15H833z" fill="#5a3f86"/><path d="M840 956H1980v5H838z" fill="#8ff0ff"/>`
        + [912, 1080, 1248, 1416, 1584, 1752, 1908].map((x) => `<path d="M${x} 956v-100" stroke="#0b0818" stroke-width="15"/><path d="M${x + 5} 956v-100" stroke="#ff5fc0" stroke-width="3"/>`).join('')
        + `<path d="M882 852H1980" stroke="#0b0818" stroke-width="17"/><path d="M882 846H1980" stroke="#8ff0ff" stroke-width="4"/><path d="M894 902H1980" stroke="#0b0818" stroke-width="8"/>`
        + (view.sky === 'rain' || view.sky === 'storm' ? UMBRELLA : '')
        + `<g filter="url(#soft4)"><path d="M1852 -60h160v860h-160z" fill="#06040f"/><path d="M1852 -60v860" stroke="#ff3fb0" stroke-width="8"/><path d="M-40 60Q840 224 1980 44" stroke="#06040f" stroke-width="12" fill="none"/></g>`,
    }), light),
  };
}

export const fills = ([['far', '#6a3d86', '#3a2560'], ['middle', '#40306e', '#1c1540'], ['near', '#2a2250', '#0d0a22']] as const)
  .map(([id, top, foot]) => downward(`front-${id}`, [0, top], [1, foot]) + downward(`side-${id}`, [0, foot], [1, '#07051a'])).join('');
export const signLights = NEON.map((colour, index) => outward(`neon${index}`, [0, colour, .6], [1, colour, 0])).join('');

export function tower(kit: Kit, x: number, wide: number, top: number, foot: number, depth: 'far' | 'middle' | 'near', lit: number) {
  const isLeft = x + wide / 2 < MIDDLE;
  const deep = Math.min(140, Math.abs(MIDDLE - (x + wide / 2)) * .2 + 16);
  const edge = isLeft ? x + wide : x;
  const back = edge + (isLeft ? deep : -deep);
  const away = (y: number) => 690 + (y - 690) * .9;
  let body = shape([[edge, top], [back, away(top)], [back, away(foot)], [edge, foot]], `url(#side-${depth})`) + shape([[x, top], [x + wide, top], [x + wide, foot], [x, foot]], `url(#front-${depth})`)
    + `<path d="M${num(x)} ${num(top)}h${num(wide)}" stroke="#c9a9ff" stroke-width="3" opacity=".7"/><path d="M${num(edge)} ${num(top)}V${num(foot)}" stroke="#ff8ad6" stroke-width="2.4" opacity=".6"/>`;
  const step = { far: 18, middle: 24, near: 30 }[depth];
  for (let y = top + 20; y < foot - 16; y += step) {
    for (let across = x + 11; across < x + wide - 13; across += step * .8) {
      if (kit.chance() < lit) body += `<rect x="${num(across)}" y="${num(y)}" width="${num(step * .46)}" height="${num(step * .5)}" fill="${kit.chance() < .74 ? '#ffd27a' : NEON[kit.chance() < .5 ? 0 : 1]}" opacity="${num(kit.between(.45, 1))}"/>`;
    }
    for (let at = .2; at < 1; at += .2) {
      if (kit.chance() < lit * .7) body += `<rect x="${num(edge + (back - edge) * at - deep * .05)}" y="${num(690 + (y - 690) * (1 - .1 * at))}" width="${num(deep * .1)}" height="${num(step * .42)}" fill="#ffd27a" opacity=".5"/>`;
    }
  }
  return body + shape([[x + wide * .25, top], [x + wide * .25, top - 24], [x + wide * .6, top - 24], [x + wide * .6, top]], `url(#front-${depth})`)
    + `<path d="M${num(x + wide * .42)} ${num(top - 24)}v${num(-kit.between(22, 78))}" stroke="#8f6fc0" stroke-width="3"/>`;
}

/** A sign of light: strokes that stand for no real writing. */
export function sign(x: number, y: number, wide: number, high: number, colour: number) {
  const marks = Math.max(2, Math.floor(high / 48));
  return `<ellipse cx="${x + wide / 2}" cy="${y + high / 2}" rx="${wide * 3 + 80}" ry="${high * .9 + 60}" fill="url(#neon${colour})"/><path d="M${x + wide} ${y}l14 8v${high - 6}l-14 -2z" fill="#0c0820"/><rect x="${x}" y="${y}" width="${wide}" height="${high}" rx="4" fill="#12091f" stroke="${NEON[colour]}" stroke-width="5"/>`
    + Array.from({ length: marks }, (_, index) => `<path d="${GLYPHS[index % 4]}" transform="translate(${x + wide / 2} ${num(y + 28 + (index * (high - 34)) / marks)}) scale(${num(wide / 40)})" stroke="${NEON[colour]}" stroke-width="5" fill="none" stroke-linecap="round"/>`).join('');
}

/** Somebody under an umbrella at the railing. */
export const UMBRELLA = '<g transform="translate(-60 2) scale(1.2 1.08)"><path d="M945 882q-4 -110 24 -138q-10 -36 18 -42q30 4 21 42q32 30 28 138z" fill="#0a0716"/><path d="M990 702q26 6 18 42q32 30 28 138h-10q0 -96 -28 -134q8 -28 -8 -46z" fill="url(#edge)"/><path d="M984 700V590" stroke="#17102f" stroke-width="7"/><path d="M864 610Q880 520 984 512Q1090 520 1106 610Q1080 590 1050 606Q1018 588 984 606Q950 588 920 606Q892 590 864 610Z" fill="#170f30"/><path d="M984 512Q1090 520 1106 610Q1080 590 1050 606Q1040 540 984 512Z" fill="#7a2a78"/><path d="M864 610Q880 520 984 512Q1090 520 1106 610" fill="none" stroke="url(#edge)" stroke-width="5"/></g>';
