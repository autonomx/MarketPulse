import { downward, glow, num, oval, type Kit, type Point } from '../kit';
import { fogOver, layer, skyWith, type SceneDrawing } from '../layers';
import { boulder, edgeOf, landBelow, mesa, type LineOfLand } from '../landPieces';
import { farCity, pylon, wires } from '../landmarks';
import { grass, palm } from '../plants';
import { landmark, skyline, stand, treeOf } from '../scenery';
import type { SceneView } from '../sceneView';
import { haze } from '../skyPieces';
import { lantern } from '../townPieces';

/** A dune: a long slope up and a short one down, with its sharp crest between light and shade. */
function dune(crestX: number, crestY: number, foot: number, [lit, dark]: readonly [string, string]) {
  const crest: Point[] = [[crestX - 900, foot], [crestX - 420, crestY + (foot - crestY) * .42], [crestX, crestY], [crestX + 260, crestY + (foot - crestY) * .5], [crestX + 760, foot]];
  const path = `M${crest[0].map(num).join(' ')}Q${num(crestX - 560)} ${num(foot - 20)} ${crest[1].map(num).join(' ')}T${crest[2].map(num).join(' ')}Q${num(crestX + 90)} ${num(crestY + 24)} ${crest[3].map(num).join(' ')}T${crest[4].map(num).join(' ')}L${num(crestX + 1500)} 1140H${num(crestX - 900)}Z`;
  const shade = `M${crest[2].map(num).join(' ')}Q${num(crestX + 90)} ${num(crestY + 24)} ${crest[3].map(num).join(' ')}T${crest[4].map(num).join(' ')}L${num(crestX + 1500)} 1140H${num(crestX - 120)}Q${num(crestX + 160)} ${num(crestY + (foot - crestY) * .8)} ${num(crestX + 20)} ${num(crestY + (foot - crestY) * .4)}Q${num(crestX - 40)} ${num(crestY + 40)} ${crest[2].map(num).join(' ')}Z`;
  return `<path d="${path}" fill="${lit}"/><path d="${shade}" fill="${dark}" opacity=".8"/>`;
}

/** Sand to the horizon, tables of rock, a sunken colossus and a well under palms. */
export function drawDesert(view: SceneView): SceneDrawing {
  const isCyber = view.style === 'cyber';
  return {
    sky: skyWith(view, 700, (kit) => skyline(kit, view, [1420, 580], () => ([[1480, 480, 230], [1800, 520, 190], [420, 540, 210]] as const).map(([x, top, half]) => mesa(kit, x, top, half, 740)).join('') + (isCyber ? farCity(kit, 1130, 700, 420, 130) : '')) + haze(kit, 600, 140, .4)),
    far: layer(view, 2, (kit) => ({
      body: dune(500, 610, 760, ['#7a6878', '#433c5c']) + dune(1540, 596, 770, ['#7a6878', '#433c5c'])
        + landmark(kit, view, [1130, 734], 220, () => (isCyber ? pylon(kit, 1180, 720, 230) + pylon(kit, 1500, 640, 200) + wires([[1180, 554], [1500, 496], [1990, 440]], 60) : colossus(1130, 734, 1))) + fogOver(kit, view.sky),
    })),
    middle: layer(view, 3, (kit) => {
      const top: LineOfLand = (x) => 762 + 14 * Math.sin(x / 210);
      return {
        defs: downward('ground', [0, '#8a7472'], [.4, '#60525f'], [1, '#1e1b34']),
        body: landBelow(top, 1140, 'url(#ground)') + edgeOf(top, '#c4b4c0', 3, .5) + dune(620, 790, 960, ['#8f7a78', '#4c4258'])
          + kit.repeat(110, () => { const y = kit.between(800, 1090); return `<path d="M${num(kit.between(-60, 1900))} ${num(y)}q${num((y - 700) * .2)} ${num(-(y - 700) * .03)} ${num((y - 700) * .5)} 0" stroke="${kit.pick(['#b4a4b0', '#38335a'])}" stroke-width="${num(1 + (y - 780) / 90)}" fill="none" opacity="${num(kit.between(.15, .5))}"/>`; })
          + oval(1540, 880, 250, 34, '#2c4a3a') + oval(1540, 882, 210, 24, '#6f92c4') + oval(1500, 878, 90, 7, '#dce8ff', 'opacity=".5"')
          + stand(view, [[1690, 880, 430, .1], [1760, 896, 330, .26], [1400, 868, 270, -.2]], ([x, y, high, lean]) => treeOf(kit, view, [x, y, high], () => palm(kit, x, y, high, lean)))
          + grass(kit, [1300, 1790], () => kit.between(866, 914), 150, 40, ['#1c3a30', '#2c5a3c', '#4a7a4a']) + well(kit, 1330, 930) + glow(1330, 936, 210, 46, 'glow', .7),
      };
    }),
    near: layer(view, 4, (kit) => ({
      defs: downward('foot', [0, '#75636a'], [1, '#17142a']),
      body: `<path d="M980 1140Q1280 1000 1560 1016T1980 930V1140Z" fill="url(#foot)"/><path d="M980 1140Q1280 1000 1560 1016T1980 930" stroke="#c4b4c0" stroke-width="5" fill="none" opacity=".5"/><path d="M-60 1000Q200 1010 420 1080T620 1140H-60Z" fill="url(#foot)"/>`
        + boulder(kit, 1830, 1060, 230, 130, '#4d4666') + grass(kit, [1600, 1940], () => kit.between(1050, 1090), 60, 70, ['#4a4048', '#6b5c58', '#8d7a68']) + bones(1480, 1068),
    })),
  };
}

/** What is left of a king: a head and a hand of stone in the sand. */
const colossus = (x: number, y: number, size: number) => `<g transform="translate(${x} ${y}) scale(${size}) rotate(-7)"><path d="M-70 20V-110Q-66 -190 0 -196Q66 -190 70 -110V20Z" fill="#6a648c"/><path d="M8 -196Q66 -190 70 -110V20H20Q30 -90 8 -196Z" fill="#403c66"/>`
  + '<path d="M-78 -112H78V-134H-78Z" fill="#8a84a8"/><path d="M-14 -134L0 -214L14 -134Z" fill="#8a84a8"/><path d="M-78 -112L-96 30H-66V-112ZM78 -112L96 30H66V-112Z" fill="#4a4670"/><path d="M-42 -84Q-28 -96 -12 -84M14 -84Q28 -96 44 -84" stroke="#201e3c" stroke-width="7" fill="none"/><path d="M-6 -80L-14 -40H12" stroke="#2c2a4c" stroke-width="5" fill="none"/><path d="M-24 -16Q0 -26 26 -16" stroke="#201e3c" stroke-width="6" fill="none"/><path d="M-30 -110L-20 -60L-36 -20" stroke="#201e3c" stroke-width="3" fill="none"/></g>'
  + `<path d="M${x - 190} ${y + 14}Q${x} ${y - 40} ${x + 210} ${y + 16}V${y + 60}H${x - 190}Z" fill="#5a5278"/>`;

const well = (kit: Kit, x: number, y: number) => oval(x, y, 92, 18, '#04050b', 'opacity=".55" filter="url(#soft4)"') + `<path d="M${x - 70} ${y - 62}V${y - 4}Q${x} ${y + 18} ${x + 70} ${y - 4}V${y - 62}Z" fill="#6a6280" stroke="#1c1a30" stroke-width="2"/>`
  + kit.repeat(16, () => `<rect x="${num(x + kit.between(-64, 40))}" y="${num(y + kit.between(-50, -8))}" width="${num(kit.between(14, 26))}" height="11" fill="${kit.vary('#7d7494', .22)}"/>`)
  + oval(x, y - 62, 70, 15, '#8d84a4') + oval(x, y - 62, 54, 10, '#0c0d1c') + `<path d="M${x - 60} ${y - 62}V${y - 176}M${x + 60} ${y - 62}V${y - 176}M${x - 74} ${y - 172}H${x + 74}" stroke="#4d3a34" stroke-width="10"/><path d="M${x - 10} ${y - 170}V${y - 90}" stroke="#a5907c" stroke-width="3"/>` + lantern(x + 40, y - 168, .44);

const bones = (x: number, y: number) => `<g transform="translate(${x} ${y})" stroke="#a49cb4" fill="none" stroke-linecap="round"><path d="M-90 4Q0 -26 96 -2" stroke-width="7"/>${[-60, -34, -8, 18, 44, 68].map((at) => `<path d="M${at} -8Q${at + 26} -54 ${at + 4} -78" stroke-width="5"/>`).join('')}</g><path d="M${x - 146} ${y + 8}q-4 -40 30 -40q30 2 30 32q-10 14 -24 12z" fill="#a49cb4"/><circle cx="${x - 118}" cy="${y - 10}" r="7" fill="#17142a"/>`;
