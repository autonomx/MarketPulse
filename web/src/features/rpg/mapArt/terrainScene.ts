/**
 * Lays out a drawn world or region map from its definition's terrain (docs/rpg/design/maps.md), for any art pack.
 *
 * The land comes from the engine's terrain grid: each terrain's cells become one smooth outline, roughened the same
 * way wherever two terrains meet. Rivers and roads are the engine's lines, places the engine's objects. What fills
 * the land (trees, hills, peaks, dunes) is scattered from the map's seed and is never a place: the picture cannot
 * invent somewhere the hero could go.
 */

import type { RpgMapBounds, RpgMapDefinition, RpgMapObjectDefinition } from '../api/rpgMapClient';
import { gridOutlines, roughened, simplifiedLine, smoothedLoop, withMidpoints } from './gridOutline';
import { chaikin, linePath, nearestOnPolyline, ribbonEdges, subdivide, type ArtPoint } from './mapArtGeometry';
import { createMapArtRng, hashMapArtText } from './mapArtRandom';

export type TerrainGlyphKind = 'block' | 'cone' | 'dune' | 'hill' | 'peak' | 'pine' | 'reeds' | 'snow' | 'tree' | 'tuft' | 'wave';

export interface TerrainGlyph {
  flip: boolean;
  kind: TerrainGlyphKind;
  /** Size against a glyph drawn for a 250-unit cell. */
  scale: number;
  variant: number;
  x: number;
  y: number;
}

export interface TerrainArea {
  code: string;
  d: string;
}

export interface TerrainLine {
  d: string;
  id: string;
  style: string;
}

export type TerrainPlaceKind = 'region' | 'site' | 'town';

export interface TerrainPlace {
  id: string;
  kind: TerrainPlaceKind;
  label: string;
  /** How large its mark is drawn: a region map is closer in than the world map. */
  scale: number;
  /** A town's size (hamlet, village, town, city), a site's kind (ruin, cave, grove, ...), a region's terrain. */
  sort: string;
  x: number;
  y: number;
}

export interface TerrainScene {
  areas: TerrainArea[];
  bounds: RpgMapBounds;
  cell: number;
  glyphs: TerrainGlyph[];
  /** Every cell that is not sea or lake. */
  land: string;
  /** Land that is not beach. */
  inland: string;
  lakes: string;
  places: TerrainPlace[];
  rivers: TerrainLine[];
  roads: TerrainLine[];
  /** Whether any of the map is open sea. */
  sea: boolean;
}

/** Terrain codes drawn as areas of their own, from the lowest to the highest. */
const AREA_ORDER = ['d', 't', 'w', 'f', 'h', 'v', 'm', 'u'] as const;
const WATER = new Set(['~', '=']);
const ROUGHNESS = 0.42;
const TALL = new Set<TerrainGlyphKind>(['tree', 'pine', 'peak', 'block', 'cone']);

/** What grows on a cell: glyph kind, how likely, how many tries. */
const GROWTH: Record<string, readonly (readonly [TerrainGlyphKind, number, number])[]> = {
  '~': [['wave', 0.035, 1]],
  d: [['dune', 0.32, 1]],
  f: [['tree', 0.9, 2], ['pine', 0.35, 1]],
  h: [['hill', 0.6, 1], ['tree', 0.08, 1]],
  m: [['peak', 0.92, 1]],
  p: [['tuft', 0.12, 1], ['tree', 0.035, 1]],
  t: [['snow', 0.35, 1], ['pine', 0.08, 1]],
  u: [['block', 0.8, 1]],
  v: [['cone', 0.14, 1], ['peak', 0.3, 1]],
  w: [['reeds', 0.55, 1], ['tree', 0.1, 1]],
};

export function isTerrainArtLevel(definition: RpgMapDefinition): boolean {
  return (definition.level === 'world' || definition.level === 'region') && Boolean(definition.terrain?.rows.length);
}

export function buildTerrainScene(definition: RpgMapDefinition): TerrainScene {
  const terrain = definition.terrain!;
  const { cell, rows } = terrain;
  const seed = hashMapArtText(`${definition.seed}:${definition.map_id}`);
  // Corners and side midpoints move the same way wherever two terrains share them, then the corners are cut.
  const outline = (accept: (code: string) => boolean) => gridOutlines(rows, accept, true)
    .map((loop) => `${linePath(smoothedLoop(roughened(withMidpoints(loop), ROUGHNESS, seed), 2).map(([x, y]) => [x * cell, y * cell] as const))}Z`)
    .join('');
  const present = new Set(rows.join(''));
  const roads = definition.route_geometry
    .filter((route) => route.points.length >= 2)
    .map((route) => ({ d: linePath(chaikin(route.points, 2)), id: route.route_id, style: route.style, points: route.points }));
  const rivers = (terrain.rivers ?? []).filter((river) => river.length >= 2).map((river, index) => ({
    d: riverPath(river, cell, seed + index), id: `river:${index}`, points: river, style: 'river',
  }));
  return {
    areas: AREA_ORDER.filter((code) => present.has(code)).map((code) => ({ code, d: outline((item) => item === code) })),
    bounds: definition.bounds,
    cell,
    glyphs: scatterGlyphs(definition, [...roads, ...rivers].map((line) => line.points)),
    inland: outline((code) => !WATER.has(code) && code !== 's'),
    lakes: present.has('=') ? outline((code) => code === '=') : '',
    land: outline((code) => !WATER.has(code)),
    places: definition.objects.map((item) => placeOf(item, definition.level === 'region' ? 1.6 : 1))
      .filter((place): place is TerrainPlace => place !== null),
    rivers: rivers.map(({ d, id, style }) => ({ d, id, style })),
    roads: roads.map(({ d, id, style }) => ({ d, id, style })),
    sea: present.has('~'),
  };
}

/** A river as a meandering ribbon that widens towards its mouth (the engine draws it from its source, cell by cell). */
function riverPath(points: readonly ArtPoint[], cell: number, seed: number): string {
  const course = subdivide(simplifiedLine(points, cell * 0.9), cell * 0.7).map(([x, y]) => [x / cell, y / cell] as const);
  const bent = [course[0]!, ...roughened(course.slice(1, -1), 0.32, seed), course[course.length - 1]!];
  const line = chaikin(bent.map(([x, y]) => [x * cell, y * cell] as const), 3);
  const last = Math.max(1, line.length - 1);
  const { left, right } = ribbonEdges(line, line.map((_, index) => cell * (0.07 + 0.16 * (index / last))));
  return `${linePath([...left, ...right.reverse()])}Z`;
}

function scatterGlyphs(definition: RpgMapDefinition, lines: readonly (readonly ArtPoint[])[]): TerrainGlyph[] {
  const { cell, rows } = definition.terrain!;
  const scale = cell / 250;
  const clear = cell * 0.42;
  const glyphs: TerrainGlyph[] = [];
  rows.forEach((row, rowIndex) => {
    for (let column = 0; column < row.length; column += 1) {
      const code = row[column]!;
      const growth = GROWTH[code];
      if (!growth) continue;
      if (code === '~' && !openSea(rows, column, rowIndex)) continue;
      const rng = createMapArtRng(definition.seed, `${definition.map_id}:terrain:${column}:${rowIndex}`);
      for (const [kind, chance, tries] of growth) {
        for (let attempt = 0; attempt < tries; attempt += 1) {
          if (!rng.chance(chance)) continue;
          const x = (column + 0.5 + rng.between(-0.38, 0.38)) * cell;
          const y = (rowIndex + 0.5 + rng.between(-0.38, 0.38)) * cell;
          const variant = rng.int(0, 2);
          const size = rng.between(0.8, 1.15) * scale;
          const flip = rng.chance(0.5);
          if (TALL.has(kind) && lines.some((line) => nearestOnPolyline(x, y, line).distance < clear)) continue;
          glyphs.push({ flip, kind, scale: size, variant, x: Math.round(x), y: Math.round(y) });
        }
      }
    }
  });
  return glyphs.sort((a, b) => a.y - b.y || a.x - b.x);
}

function openSea(rows: readonly string[], column: number, row: number): boolean {
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      const code = rows[row + dy]?.[column + dx];
      if (code !== undefined && code !== '~') return false;
    }
  }
  return true;
}

function placeOf(item: RpgMapObjectDefinition, scale: number): TerrainPlace | null {
  const tags = item.tags.map((tag) => tag.toLowerCase());
  const at = (tag: string) => tags.indexOf(tag);
  const base = { id: item.id, label: item.label || item.location_id || item.id, scale, x: item.x, y: item.y };
  if (at('region') >= 0) return { ...base, kind: 'region', sort: tags[at('region') + 1] ?? 'temperate' };
  if (at('town') >= 0) return { ...base, kind: 'town', sort: tags[at('town') + 1] ?? 'town' };
  if (at('site') >= 0) return { ...base, kind: 'site', sort: tags[at('site') + 1] ?? 'landmark' };
  return item.kind === 'landmark' ? { ...base, kind: 'site', sort: 'landmark' } : null;
}
