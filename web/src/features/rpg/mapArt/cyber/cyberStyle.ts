/**
 * The cyberpunk city art pack's rules.
 *
 * The engine's roles read as a city's places: an inn is a hotel tower, a market a night market, a smithy a
 * workshop garage, a healer a clinic, a shrine a temple, a storehouse a warehouse, a stable a vehicle bay and a
 * house an apartment tower. Towers are drawn taller than the engine's sprite size; the scene keeps them from
 * covering the building behind.
 */

import { footprintWidth, type MapArtBuildingBase, type MapArtRole, type MapArtStyle } from '../mapArtScene';

export type CyberForm = 'block' | 'hall' | 'temple' | 'tower';

export interface CyberBuildingArt extends MapArtBuildingBase {
  facade: number;
  form: CyberForm;
  /** Seeds which windows are lit. */
  lights: number;
  neon: number;
  neonAlt: number;
  roofKit: number;
  setback: boolean;
  verticalSign: boolean;
}

const ROLE_FORMS: Record<MapArtRole, { form: CyberForm; height: readonly [number, number]; verticalSign: number }> = {
  hall: { form: 'block', height: [1.2, 1.35], verticalSign: 0 },
  healer: { form: 'tower', height: [1.4, 1.7], verticalSign: 0.4 },
  house: { form: 'tower', height: [1.5, 2.1], verticalSign: 0.35 },
  inn: { form: 'tower', height: [1.6, 2.1], verticalSign: 1 },
  market: { form: 'hall', height: [0.85, 0.95], verticalSign: 0 },
  shrine: { form: 'temple', height: [1.05, 1.15], verticalSign: 0 },
  smithy: { form: 'block', height: [1, 1.2], verticalSign: 0.5 },
  stable: { form: 'block', height: [0.95, 1.1], verticalSign: 0 },
  storehouse: { form: 'block', height: [1.05, 1.25], verticalSign: 0 },
};

export const CYBER_STYLE: MapArtStyle<CyberBuildingArt> = {
  bank: [['bollard', 0.3], ['crates', 0.08]],
  building(item, role, rng) {
    const recipe = ROLE_FORMS[role];
    const base = Math.max(320, item.sprite?.height ?? 460);
    return {
      door: recipe.form === 'tower' ? rng.pick([-0.2, 0, 0.2]) : 0,
      facade: rng.int(0, 3),
      form: recipe.form,
      height: Math.round(base * rng.between(recipe.height[0], recipe.height[1])),
      id: item.id,
      lights: rng.int(0, 1_000_000),
      neon: rng.int(0, 6),
      neonAlt: rng.int(0, 6),
      role,
      roofKit: rng.int(0, 3),
      setback: recipe.form === 'tower' && rng.chance(0.55),
      verticalSign: rng.chance(recipe.verticalSign),
      width: Math.max(320, footprintWidth(item) ?? (item.sprite?.width ?? 560) - 100),
    };
  },
  details: {
    ground: [['litter', 7], ['puddle', 3.5], ['grate', 1.2]],
    nearBuildings: ['puddle', 2],
    track: ['manhole', 1700, 1e9],
    water: 'glint',
  },
  gate: 'checkpoint',
  id: 'cyber',
  lamp: { kind: 'streetlight', spacing: 640 },
  landmark: { central: 'hologram', other: 'holostatue' },
  lots: { kinds: ['parking', 'parking', 'containers', 'park', 'solar'], most: 5 },
  plazaRadius: 520,
  props: {
    byRole: {
      hall: ['holostatue', 'bench', 'billboard'],
      healer: ['vending', 'billboard', 'bench'],
      house: ['vending', 'dumpster', 'vent'],
      inn: ['billboard', 'vending', 'dumpster'],
      market: ['foodcart', 'foodcart', 'crates', 'foodcart'],
      shrine: ['lanterns', 'holostatue', 'lanterns'],
      smithy: ['car', 'crates', 'vent'],
      stable: ['car', 'car', 'crates'],
      storehouse: ['containers', 'dumpster', 'crates'],
    },
    extent: {
      bench: [80, 70, 20],
      billboard: [110, 420, 25],
      bollard: [30, 80, 10],
      car: [130, 110, 30],
      checkpoint: [90, 420, 30],
      containers: [160, 210, 30],
      crates: [85, 130, 25],
      dumpster: [90, 110, 25],
      foodcart: [130, 230, 30],
      holostatue: [90, 330, 30],
      lanterns: [110, 260, 20],
      streetlight: [130, 340, 15],
      vending: [55, 170, 20],
      vent: [70, 120, 20],
    },
  },
  roads: { fallback: 230, widths: { mountain_road: 260, road: 330, street: 300, trail: 220 }, wobble: 0 },
  scatter: {
    chance: ({ edge, townDistance }) => (edge ? 0.5 : townDistance > 450 ? 0.3 : townDistance > 0 ? 0.18 : 0.07),
    pick(rng, { edge, townDistance }) {
      const roll = rng.next();
      const variant = rng.int(0, 5);
      if (edge || townDistance > 700) {
        if (roll < 0.42) return { kind: 'containers', radius: 150, scale: 1, tall: false, tone: rng.int(0, 3), variant };
        if (roll < 0.6) return { kind: 'tank', radius: 120, scale: rng.between(0.9, 1.15), tall: true, tone: 0, variant };
        if (roll < 0.72) return { kind: 'pylon', radius: 60, scale: rng.between(0.9, 1.1), tall: true, tone: 0, variant };
      }
      if (roll < 0.78) return { kind: 'palm', radius: 70, scale: rng.between(0.85, 1.2), tall: true, tone: 0, variant };
      if (roll < 0.9) return { kind: 'planter', radius: 70, scale: rng.between(0.9, 1.1), tall: true, tone: 0, variant };
      return { kind: 'dumpster', radius: 80, scale: 1, tall: false, tone: rng.int(0, 3), variant };
    },
    step: 260,
  },
  spriteExtent(kind, scale) {
    if (kind === 'palm') return { down: 40 * scale, side: 190 * scale, up: 420 * scale };
    if (kind === 'planter') return { down: 40 * scale, side: 130 * scale, up: 270 * scale };
    if (kind === 'tank') return { down: 60 * scale, side: 170 * scale, up: 330 * scale };
    if (kind === 'pylon') return { down: 40 * scale, side: 150 * scale, up: 560 * scale };
    if (kind === 'hologram') return { down: 110 * scale, side: 320 * scale, up: 620 * scale };
    return null;
  },
  water: { amplitude: [20, 60], halfWidth: 165, ripple: [0, 15], variation: 8, wavelength: [3200, 5200] },
};
