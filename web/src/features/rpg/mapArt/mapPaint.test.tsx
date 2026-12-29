import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { RpgMapDefinition } from '../api/rpgMapClient';
import { RpgPicturesValue } from '../figures/pictures';
import fixture from './drawnMaps.fixture.json';
import { guideMarkup } from './mapGuide';
import { MapArtLayer, type MapArtPackId } from './MapArtLayer';
import { terrainKey } from './mapPaint';
import settlementFixture from './settlement.fixture.json';

// The engine's world, region and interior maps for a small world (src/tests/unit/rpg/test_drawn_maps.py's lore).
const maps = fixture as unknown as Record<'interior' | 'region' | 'world', RpgMapDefinition>;
const town = settlementFixture as unknown as RpgMapDefinition;

function painted(definition: RpgMapDefinition, pack: MapArtPackId, images: Record<string, string>) {
  return render(
    <RpgPicturesValue images={images}>
      <svg><MapArtLayer definition={{ ...definition, art_style: pack }} pack={pack} /></svg>
    </RpgPicturesValue>,
  );
}

describe('painted maps', () => {
  it('fingerprints terrain as the engine does', () => {
    // FNV-1a's reference values, as src/tests/unit/rpg/test_map_paint.py checks them on the engine's side.
    expect(terrainKey([])).toBe('811c9dc5');
    expect(terrainKey(['a'])).toBe('e40c292c');
    expect(terrainKey(['ab', 'c'])).not.toBe(terrainKey(['a', 'bc']));
  });

  it('draws every map as before when nothing is painted', () => {
    for (const definition of [maps.world, maps.interior, town]) {
      const { container } = painted(definition, 'village', {});
      expect(container.querySelector('[data-map-paint]')).toBeNull();
    }
  });

  it('fills the ground with a ready surface, tiled mirror-wise, and only in the style it was painted for', () => {
    const images = { 'surface:village:sea': 'asset:sea', 'surface:village:grassland': 'asset:grass', 'surface:cyber:sea': 'asset:neon' };
    const { container } = painted(maps.world, 'village', images);
    const patterns = [...container.querySelectorAll('pattern[data-map-paint="surface"]')];
    expect(patterns).toHaveLength(2);
    const tiles = [...patterns[0]!.querySelectorAll('image')];
    expect(tiles.map((tile) => tile.getAttribute('transform'))).toEqual(
      expect.arrayContaining([expect.stringContaining('scale(-1 1)'), expect.stringContaining('scale(1 -1)'), expect.stringContaining('scale(-1 -1)')]));
    expect(container.innerHTML).toContain('/api/assets/asset%3Asea/file');
    expect(container.innerHTML).not.toContain('asset%3Aneon');
    expect(container.querySelectorAll('[data-map-paint="surface"]:not(pattern)').length).toBeGreaterThanOrEqual(2);
    // The drawn shapes stay under the paint: the map still names its land.
    expect(container.querySelector('[data-terrain="land"]')).not.toBeNull();
  });

  it('paints a town’s ground and a room’s floors with theirs', () => {
    const townDrawn = painted(town, 'village', { 'surface:village:ground': 'asset:ground' }).container;
    expect(townDrawn.querySelector('rect[data-map-paint="surface"]')).not.toBeNull();
    const room = painted(maps.interior, 'village', { 'surface:village:outside': 'asset:outside', 'surface:village:wall': 'asset:wall' }).container;
    expect(room.querySelector('path[data-interior-walls]')).not.toBeNull();
    expect(room.querySelectorAll('[data-map-paint="surface"]:not(pattern)')).toHaveLength(2);
    expect(room.innerHTML).not.toContain('asset%3Aground');
  });

  it('lays a backdrop fitted to the terrain under the roads and places, and none for other terrain', () => {
    const rows = maps.world.terrain!.rows;
    const fitted = { [`backdrop:${maps.world.map_id}:${terrainKey(rows)}`]: 'asset:backdrop' };
    const { container } = painted(maps.world, 'village', fitted);
    const backdrop = container.querySelector('image[data-map-paint="backdrop"]');
    expect(backdrop?.getAttribute('href')).toBe('/api/assets/asset%3Abackdrop/file');
    expect(container.querySelector('[data-terrain="land"]')).toBeNull();
    expect(container.querySelector('[data-terrain="places"]')?.children.length).toBeGreaterThan(0);
    const moved = { [`backdrop:${maps.world.map_id}:${terrainKey([...rows].reverse())}`]: 'asset:backdrop' };
    expect(painted(maps.world, 'village', moved).container.querySelector('[data-map-paint="backdrop"]')).toBeNull();
  });

  it('makes the painter’s guide of the land alone', async () => {
    const markup = await guideMarkup(maps.world, 1024, 512);
    expect(markup).toContain('data-terrain="land"');
    expect(markup).toContain('width="1024"');
    expect(markup).not.toContain('data-terrain-place=');
    expect(markup).not.toContain('-vignette)');
    expect(await guideMarkup(maps.interior, 512, 512)).toBeNull();
  });
});
