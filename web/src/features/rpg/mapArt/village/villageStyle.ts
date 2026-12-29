/** The village art pack's rules: how each role is built, what stands in yards and what grows on open ground. */

import { footprintWidth, type MapArtBuildingBase, type MapArtRole, type MapArtStyle } from '../mapArtScene';

export type VillageRoofKey = 'roofThatch' | 'roofRed' | 'roofSlate' | 'roofShingle' | 'roofDark' | 'roofMoss' | 'awningA' | 'awningB';
export type VillageWallKey = 'plaster' | 'stone' | 'planks';

export interface VillageBuildingArt extends MapArtBuildingBase {
  chimney: -1 | 0 | 1;
  form: 'front' | 'side';
  roof: VillageRoofKey;
  shutter: number;
  sign: boolean;
  wall: VillageWallKey;
}

const ROLE_RECIPES: Record<MapArtRole, {
  chimney: boolean;
  forms: readonly VillageBuildingArt['form'][];
  roofs: readonly VillageRoofKey[];
  sign: boolean;
  walls: readonly VillageWallKey[];
}> = {
  hall: { chimney: false, forms: ['front'], roofs: ['roofSlate', 'roofDark'], sign: false, walls: ['stone'] },
  healer: { chimney: true, forms: ['front'], roofs: ['roofMoss', 'roofSlate'], sign: true, walls: ['plaster'] },
  house: { chimney: true, forms: ['side', 'front', 'side'], roofs: ['roofThatch', 'roofThatch', 'roofRed', 'roofShingle', 'roofSlate'], sign: false, walls: ['plaster', 'plaster', 'planks'] },
  inn: { chimney: true, forms: ['front'], roofs: ['roofRed', 'roofShingle'], sign: true, walls: ['plaster'] },
  market: { chimney: false, forms: ['side'], roofs: ['awningA', 'awningB'], sign: false, walls: ['planks'] },
  shrine: { chimney: false, forms: ['front'], roofs: ['roofSlate'], sign: false, walls: ['stone'] },
  smithy: { chimney: true, forms: ['side'], roofs: ['roofDark'], sign: true, walls: ['stone'] },
  stable: { chimney: false, forms: ['side'], roofs: ['roofThatch', 'roofShingle'], sign: false, walls: ['planks'] },
  storehouse: { chimney: false, forms: ['side'], roofs: ['roofShingle', 'roofRed'], sign: false, walls: ['planks'] },
};

export const VILLAGE_STYLE: MapArtStyle<VillageBuildingArt> = {
  bank: [['reeds', 0.42], ['rock', 0.2]],
  building(item, role, rng) {
    const recipe = ROLE_RECIPES[role];
    return {
      chimney: recipe.chimney ? (rng.chance(0.5) ? -1 : 1) : 0,
      door: recipe.forms.includes('front') ? 0 : rng.pick([-0.18, 0, 0, 0.18]),
      form: rng.pick(recipe.forms),
      height: Math.max(320, item.sprite?.height ?? 460),
      id: item.id,
      roof: rng.pick(recipe.roofs),
      role,
      shutter: rng.int(0, 3),
      sign: recipe.sign,
      wall: rng.pick(recipe.walls),
      width: Math.max(320, footprintWidth(item) ?? (item.sprite?.width ?? 560) - 100),
    };
  },
  details: {
    ground: [['tuft', 14.3], ['flowers', 3.8]],
    nearBuildings: ['flowers', 7],
    track: ['pebble', 70, 140],
    water: 'lily',
  },
  gate: 'gate',
  id: 'village',
  lamp: { kind: 'lamp', spacing: 760 },
  landmark: { central: 'fountain', other: 'statue' },
  lots: { kinds: ['wheat', 'wheat', 'cabbage', 'soil'], most: 5 },
  plazaRadius: 480,
  props: {
    byRole: {
      hall: ['statue', 'flowerbed', 'bench', 'lamp'],
      healer: ['garden', 'flowerbed', 'bench'],
      house: ['garden', 'woodpile', 'flowerbed', 'well'],
      inn: ['barrels', 'bench', 'lamp', 'flowerbed'],
      market: ['stall', 'stall', 'crates', 'barrels'],
      shrine: ['statue', 'flowerbed', 'flowerbed', 'lamp'],
      smithy: ['anvil', 'woodpile', 'barrels'],
      stable: ['paddock', 'hay', 'trough', 'hay'],
      storehouse: ['crates', 'sacks', 'barrels', 'cart'],
    },
    extent: {
      anvil: [55, 70, 20],
      barrels: [80, 110, 25],
      bench: [80, 70, 20],
      cart: [120, 140, 25],
      crates: [85, 130, 25],
      flowerbed: [90, 80, 20],
      garden: [170, 210, 25],
      gate: [100, 390, 30],
      hay: [100, 90, 25],
      lamp: [80, 310, 15],
      paddock: [220, 260, 25],
      reeds: [50, 140, 10],
      rock: [70, 80, 10],
      sacks: [75, 80, 20],
      stall: [135, 215, 25],
      statue: [70, 230, 25],
      trough: [80, 60, 20],
      well: [112, 270, 30],
      woodpile: [85, 90, 20],
    },
  },
  roads: { fallback: 190, widths: { mountain_road: 210, road: 250, street: 230, trail: 160 }, wobble: 0.08 },
  scatter: {
    chance: ({ edge, townDistance }) => (edge ? 0.92 : townDistance > 450 ? 0.6 : townDistance > 0 ? 0.36 : 0.18),
    pick(rng, { edge, townDistance, upper }) {
      const variant = rng.int(0, 5);
      if (!edge && townDistance < 900 && rng.chance(0.3)) {
        return { kind: 'bush', radius: 70, scale: rng.between(0.7, 1), tall: false, tone: 0, variant: variant % 3 };
      }
      const scale = edge ? rng.between(0.95, 1.3) : rng.between(0.8, 1.15);
      const pine = rng.next() < (edge && upper ? 0.45 : 0.16);
      return { kind: pine ? 'pine' : 'tree', radius: 90 * scale, scale, tall: true, tone: rng.chance(0.07) ? 1 : 0, variant: pine ? variant % 3 : variant };
    },
    step: 230,
  },
  spriteExtent(kind, scale) {
    if (kind === 'tree') return { down: 50 * scale, side: 175 * scale, up: 310 * scale };
    if (kind === 'pine') return { down: 50 * scale, side: 160 * scale, up: 410 * scale };
    if (kind === 'bush') return { down: 40 * scale, side: 130 * scale, up: 160 * scale };
    if (kind === 'fountain') return { down: 110 * scale, side: 330 * scale, up: 340 * scale };
    if (kind === 'paddock') return { down: 40, side: 280, up: 300 };
    if (kind === 'garden') return { down: 40, side: 230, up: 260 };
    return null;
  },
  water: { amplitude: [150, 260], halfWidth: 175, ripple: [40, 90], variation: 35, wavelength: [2600, 3900] },
};
