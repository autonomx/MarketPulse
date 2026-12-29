import { hashMapArtText } from '../mapArt/mapArtRandom';
import { createKit, downward, WIDTH, type Kit, type Point } from './kit';
import { lightOf, type SceneLight } from './light';
import { leaves, limb, type Clump } from './plants';
import type { SceneView } from './sceneView';
import { drawSky, haze } from './skyPieces';

export const LAYERS = ['sky', 'far', 'middle', 'near'] as const;
export type LayerName = (typeof LAYERS)[number];
/** A scene: its four layers from the back, each drawn when it is asked for. */
export type SceneDrawing = Record<LayerName, () => string>;

export type Piece = { defs?: string; body: string };

/** A layer drawn with its own chance, so that a change in one doesn't move the pieces of another. */
export function layer(view: SceneView, salt: number, draw: (kit: Kit) => Piece, light: SceneLight = lightOf(view.light, view.sky)) {
  return () => {
    const kit = createKit(hashMapArtText(view.seed) % 1_000_000 + salt * 7919, light);
    const { body, defs } = draw(kit);
    return kit.finish(body, defs);
  };
}

/** Sky with land against it. */
export function skyWith(view: SceneView, discAt: number, land: (kit: Kit) => string = () => '', light?: SceneLight) {
  return layer(view, 1, (kit) => {
    const { body, defs } = drawSky(kit, { discAt, sky: view.sky });
    return { defs, body: body + land(kit) + fogOver(kit, view.sky, .5) };
  }, light);
}

/** Fog and driven dust or snow lie between the layers. */
export function fogOver(kit: Kit, sky: string, strength = 1) {
  const share = { fog: .75, blizzard: .7, dust: .5, snow: .3, storm: .25, rain: .25 }[sky];
  return share ? haze(kit, 320, 440, share * strength) + haze(kit, 480, 260, share * strength) : '';
}

/** The ground from the horizon to the eye. */
export const plain = (id: string, colours: readonly [string, string, string]) => ({
  defs: downward(id, [0, colours[0]], [.25, colours[1]], [1, colours[2]]),
  body: `<path d="M-60 700Q500 690 960 712L1150 712L1660 700L${WIDTH + 60} 696V1140H-60Z" fill="url(#${id})"/>`,
});

const TOP_CLUMPS: readonly Clump[] = [
  [420, 10, 150, 60, 420], [560, 36, 140, 66, 460], [690, 60, 120, 72, 460], [800, 60, 110, 66, 400], [900, 50, 100, 58, 360], [990, 34, 70, 42, 210],
  [700, 150, 80, 50, 230], [790, 150, 64, 44, 180], [880, 140, 54, 40, 140], [630, 120, 70, 46, 200], [930, 170, 30, 26, 50],
];
const SIDE_CLUMPS: readonly Clump[] = [
  [1900, 350, 70, 46, 230], [1860, 410, 80, 56, 310], [1920, 440, 70, 60, 260], [1830, 480, 60, 48, 210], [1890, 540, 80, 62, 330], [1840, 590, 54, 46, 180], [1910, 640, 60, 60, 250],
];
const BUSH_CLUMPS: readonly Clump[] = [[30, 470, 80, 70, 310], [70, 560, 90, 70, 370], [40, 660, 100, 80, 420], [120, 740, 120, 60, 340], [20, 800, 110, 80, 320]];

export interface FrameLook { near: readonly string[]; nearRim: readonly string[]; isBare?: boolean }

/** Branches and leaves close to the eye, around the picture's edges: they give it its depth. */
export function leafFrame(kit: Kit, look: FrameLook, parts: { top?: boolean; side?: boolean; bush?: boolean } = { top: true, side: true, bush: true }) {
  const thin = (clumps: readonly Clump[], share: number) => clumps.map(([x, y, rx, ry, count]) => [x, y, rx, ry, count * share] as Clump);
  const share = look.isBare ? .12 : 1;
  const bough = (points: readonly Point[], width: number) => limb(points, width, '#0c0c14');
  let body = '';
  if (parts.top) {
    body += bough([[380, -30], [620, 40], [820, 64], [980, 40], [1050, 64]], 16) + bough([[620, 40], [700, 130], [760, 170]], 9) + bough([[820, 64], [900, 130], [930, 170]], 7)
      + leavesOrTwigs(kit, thin(TOP_CLUMPS, share), look, [8, 17]);
  }
  if (parts.side) {
    body += bough([[1960, 760], [1900, 560], [1880, 420], [1920, 330]], 26) + bough([[1890, 520], [1820, 440]], 10) + bough([[1885, 560], [1822, 560]], 8)
      + leavesOrTwigs(kit, thin(SIDE_CLUMPS, share), look, [7, 15]);
  }
  if (parts.bush) body += leavesOrTwigs(kit, thin(BUSH_CLUMPS, look.isBare ? .4 : 1), look, [8, 18]);
  return body;
}

/** Bare branches lose the soft dark behind the leaves: only the few that are left hang there. */
function leavesOrTwigs(kit: Kit, clumps: readonly Clump[], look: FrameLook, size: readonly [number, number]) {
  if (!look.isBare) return leaves(kit, clumps, look.near, size, look.nearRim);
  return clumps.map(([x, y, rx, ry, count]) => kit.repeat(5, () => limb([[x + kit.between(-rx, rx) * .3, y - ry * .3], [x + kit.between(-rx, rx), y + kit.between(-ry, ry)]], 2.4, '#10111c'))
    + leaves(kit, [[x, y, rx, ry, count]], look.near, size, look.nearRim).replace(/^<ellipse[^>]*\/>/, '')).join('');
}
