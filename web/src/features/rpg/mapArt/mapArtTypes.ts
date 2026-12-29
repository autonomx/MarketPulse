/** What a drawn settlement is made of, and what an art pack says about how it looks (mapArtScene.ts lays it out). */

import type { RpgMapBounds, RpgMapObjectDefinition } from '../api/rpgMapClient';
import type { ArtPoint, ArtRect } from './mapArtGeometry';
import type { MapArtRng } from './mapArtRandom';

/** The building roles the engine gives out (its settlement assembler, and a world's atlas); each pack draws every one. */
export const MAP_ART_ROLES = ['house', 'inn', 'market', 'smithy', 'shrine', 'healer', 'storehouse', 'stable', 'hall'] as const;
export type MapArtRole = (typeof MAP_ART_ROLES)[number];

export interface MapArtBuildingBase {
  /** Door position across the front, as a share of the width from the centre. */
  door: number;
  /** Drawn height above the base point. */
  height: number;
  id: string;
  role: MapArtRole;
  width: number;
}

export interface MapArtSprite<B extends MapArtBuildingBase = MapArtBuildingBase> {
  angle: number;
  building?: B;
  flip: boolean;
  kind: string;
  scale: number;
  tone: number;
  variant: number;
  x: number;
  y: number;
}

export interface MapArtDetail {
  kind: string;
  scale: number;
  variant: number;
  x: number;
  y: number;
}

export interface MapArtRoad {
  id: string;
  points: ArtPoint[];
  style: string;
  width: number;
}

export interface MapArtPath {
  points: ArtPoint[];
  width: number;
}

export interface MapArtWater {
  halfWidths: number[];
  points: ArtPoint[];
}

export interface MapArtBridge {
  angle: number;
  length: number;
  width: number;
  x: number;
  y: number;
}

export interface MapArtPlaza {
  central: boolean;
  radius: number;
  x: number;
  y: number;
}

export interface MapArtLot {
  border: boolean;
  kind: string;
  rect: ArtRect;
  variant: number;
}

export interface MapArtPatch {
  light: boolean;
  rx: number;
  ry: number;
  x: number;
  y: number;
}

export interface MapArtScene<B extends MapArtBuildingBase = MapArtBuildingBase> {
  bounds: RpgMapBounds;
  bridges: MapArtBridge[];
  crossings: ArtPoint[];
  details: MapArtDetail[];
  lots: MapArtLot[];
  patches: MapArtPatch[];
  paths: MapArtPath[];
  plazas: MapArtPlaza[];
  roads: MapArtRoad[];
  sprites: MapArtSprite<B>[];
  water: MapArtWater | null;
}

export interface MapArtDoor {
  id: string;
  x: number;
  y: number;
}

export interface SpriteExtent {
  down: number;
  side: number;
  up: number;
}

/** What one scatter point grows into: a tree, a planter, a stack of containers... */
export interface MapArtScatter {
  kind: string;
  /** Ground it needs clear around its base. */
  radius: number;
  scale: number;
  /** Tall things keep out of the ground in front of buildings. */
  tall: boolean;
  tone: number;
  variant: number;
}

export interface MapArtScatterPlace {
  /** Near the map's edge, where a village has its forest and a city its industry. */
  edge: boolean;
  /** Distance outside the built-up area; 0 inside it. */
  townDistance: number;
  /** In the top part of the map. */
  upper: boolean;
}

export interface MapArtStyle<B extends MapArtBuildingBase> {
  /** How a building of a role looks, from the engine's object and the map's seed. */
  building(item: RpgMapObjectDefinition, role: MapArtRole, rng: MapArtRng): B;
  details: {
    /** Scattered on open ground: kind and how many per million square units. */
    ground: readonly (readonly [string, number])[];
    /** Around buildings: kind and how many per building. */
    nearBuildings: readonly [string, number] | null;
    /** On roads and paths: kind, spacing on roads, spacing on paths. */
    track: readonly [string, number, number] | null;
    water: string | null;
  };
  gate: string;
  id: string;
  lamp: { kind: string; spacing: number };
  landmark: { central: string; other: string };
  lots: { kinds: readonly string[]; most: number };
  plazaRadius: number;
  /** What grows by the water: kinds with their chances (the rest stays bare). */
  bank: readonly (readonly [string, number])[];
  props: {
    byRole: Record<MapArtRole, readonly string[]>;
    /** Half width, height above the base point, depth below it. */
    extent: Record<string, readonly [number, number, number]>;
  };
  roads: { fallback: number; widths: Record<string, number>; wobble: number };
  /** How likely a scatter point holds something, and what. */
  scatter: {
    chance(place: MapArtScatterPlace): number;
    pick(rng: MapArtRng, place: MapArtScatterPlace): MapArtScatter;
    step: number;
  };
  /** How far a non-prop sprite reaches from its base point (trees, landmarks); props use `props.extent`. */
  spriteExtent(kind: string, scale: number): SpriteExtent | null;
  water: null | {
    amplitude: readonly [number, number];
    halfWidth: number;
    ripple: readonly [number, number];
    variation: number;
    wavelength: readonly [number, number];
  };
}
