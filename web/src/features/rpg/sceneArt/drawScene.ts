import { drawBlocks, drawDen, drawStreet, drawTunnel } from './grounds/cityPlaces';
import { drawCity } from './grounds/city';
import { drawDesert } from './grounds/desert';
import { drawFields, drawHills, drawRoad } from './grounds/country';
import { drawGrove } from './grounds/grove';
import { drawMountain, drawSnow, drawVolcanic } from './grounds/heights';
import { drawRoom, drawUnderground } from './grounds/indoors';
import { drawInn } from './grounds/inn';
import { drawRuin } from './grounds/ruin';
import { drawCoast, drawSwamp, drawWater } from './grounds/wet';
import type { SceneDrawing } from './layers';
import type { SceneView } from './sceneView';

type Ground = (view: SceneView) => SceneDrawing;

const GROUNDS: Readonly<Record<string, Ground>> = {
  street: drawInn, road: drawRoad, fields: drawFields, hills: drawHills, forest: drawGrove, jungle: drawGrove,
  mountain: drawMountain, snow: drawSnow, volcanic: drawVolcanic, swamp: drawSwamp, desert: drawDesert, coast: drawCoast, water: drawWater,
  room: drawRoom, underground: drawUnderground, ruin: drawRuin,
};
/** Where a world of machines looks different altogether. */
const CYBER_GROUNDS: Readonly<Record<string, Ground>> = {
  street: drawStreet, room: drawDen, underground: drawTunnel, ruin: drawBlocks, coast: drawCity, water: drawCity,
};

/** Which drawing shows this place. A place whose ground has no drawing of its own gets the road's. */
export function drawScene(view: SceneView): SceneDrawing {
  return ((view.style === 'cyber' && CYBER_GROUNDS[view.ground]) || GROUNDS[view.ground] || drawRoad)(view);
}
