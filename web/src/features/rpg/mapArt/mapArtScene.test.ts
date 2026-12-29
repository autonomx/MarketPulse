import { describe, expect, it } from 'vitest';
import type { RpgMapDefinition } from '../api/rpgMapClient';
import { CYBER_STYLE } from './cyber/cyberStyle';
import { distanceToRect, nearestOnPolyline } from './mapArtGeometry';
import { buildMapArtScene, isMapArtSupported, mapArtRoleOf, mapArtSpriteExtent, type MapArtBuildingBase, type MapArtStyle } from './mapArtScene';
import fixture from './settlement.fixture.json';
import { VILLAGE_STYLE } from './village/villageStyle';

// A settlement exactly as the backend's assembler lays one out (map_settlement_assembler + the canonical landmark).
const settlement = fixture as unknown as RpgMapDefinition;

const PACKS: [string, MapArtStyle<MapArtBuildingBase>, readonly string[]][] = [
  ['village', VILLAGE_STYLE as unknown as MapArtStyle<MapArtBuildingBase>, ['tree', 'pine']],
  ['cyber', CYBER_STYLE as unknown as MapArtStyle<MapArtBuildingBase>, ['palm', 'planter', 'tank', 'pylon']],
];

function bodyRect(art: { height: number; width: number }, x: number, y: number) {
  return { x0: x - art.width / 2, x1: x + art.width / 2, y0: y - art.height, y1: y };
}

describe.each(PACKS)('buildMapArtScene (%s)', (_name, style, tallKinds) => {
  it('draws the same picture every time for the same definition', () => {
    expect(JSON.stringify(buildMapArtScene(settlement, style))).toBe(JSON.stringify(buildMapArtScene(settlement, style)));
  });

  it('draws a different picture for a different seed, with the buildings where the engine put them', () => {
    const first = buildMapArtScene(settlement, style);
    const second = buildMapArtScene({ ...settlement, seed: settlement.seed + 1 }, style);
    const scattered = (scene: typeof first) => scene.sprites.filter((item) => tallKinds.includes(item.kind)).map((item) => `${item.x},${item.y}`).join(';');
    expect(scattered(second)).not.toBe(scattered(first));
    const buildings = (scene: typeof first) => scene.sprites.filter((item) => item.kind === 'building').map((item) => `${item.x},${item.y}`).sort();
    expect(buildings(second)).toEqual(buildings(first));
  });

  it('draws every building at its object with the role its tags name', () => {
    const scene = buildMapArtScene(settlement, style);
    const drawn = new Map(scene.sprites.filter((item) => item.building).map((item) => [item.building!.id, item]));
    const objects = settlement.objects.filter((item) => item.kind === 'building');
    expect(objects).toHaveLength(16);
    for (const item of objects) {
      const art = drawn.get(item.id);
      expect(art, item.id).toBeDefined();
      expect([art!.x, art!.y]).toEqual([item.x, item.y]);
      expect(art!.building!.role).toBe(mapArtRoleOf(item));
    }
    expect(mapArtRoleOf(objects.find((item) => item.id.endsWith(':smithy'))!)).toBe('smithy');
    expect(scene.sprites.filter((item) => item.kind === style.gate)).toHaveLength(4);
    expect(scene.sprites.filter((item) => item.kind === style.landmark.central)).toHaveLength(1);
  });

  it('never draws a building over the front of the one behind it', () => {
    const buildings = buildMapArtScene(settlement, style).sprites.filter((item) => item.building);
    for (const front of buildings) {
      for (const back of buildings) {
        if (back.y >= front.y || Math.abs(back.x - front.x) >= (front.building!.width + back.building!.width) / 2 + 40) continue;
        expect(front.y - front.building!.height, `${front.building!.id} over ${back.building!.id}`).toBeGreaterThanOrEqual(back.y + 140);
      }
    }
  });

  it('keeps tall things off buildings and out of the ground in front of them', () => {
    const scene = buildMapArtScene(settlement, style);
    const buildings = scene.sprites.filter((item) => item.building);
    const tall = scene.sprites.filter((item) => tallKinds.includes(item.kind));
    expect(tall.length).toBeGreaterThan(20);
    for (const item of tall) {
      for (const building of buildings) {
        const front = { ...bodyRect(building.building!, building.x, building.y), y1: building.y + 300 };
        expect(distanceToRect(item.x, item.y, front), `${item.kind} ${item.x},${item.y} near ${building.building!.id}`).toBeGreaterThan(0);
      }
    }
  });

  it('runs its water clear of every building and bridges each road it crosses', () => {
    const scene = buildMapArtScene(settlement, style);
    expect(scene.water).not.toBeNull();
    const water = scene.water!;
    for (const building of scene.sprites.filter((item) => item.building)) {
      const body = bodyRect(building.building!, building.x, building.y);
      water.points.forEach(([x, y], index) => {
        expect(distanceToRect(x, y, body) - water.halfWidths[index]!).toBeGreaterThan(150);
      });
    }
    expect(scene.bridges.length).toBeGreaterThan(0);
    for (const bridge of scene.bridges) {
      expect(Math.min(...scene.roads.map((road) => nearestOnPolyline(bridge.x, bridge.y, road.points).distance))).toBeLessThan(1);
    }
  });

  it('leads a path from every door to a road', () => {
    const scene = buildMapArtScene(settlement, style);
    expect(scene.paths).toHaveLength(16);
    for (const path of scene.paths) {
      const [x, y] = path.points[path.points.length - 1]!;
      expect(Math.min(...scene.roads.map((road) => nearestOnPolyline(x, y, road.points).distance))).toBeLessThan(5);
    }
  });

  it('keeps the drawing inside the map, so the viewport measures from the same corner', () => {
    const scene = buildMapArtScene(settlement, style);
    const { x, y, width, height } = scene.bounds;
    for (const item of scene.sprites) {
      const extent = item.building ? { down: 0, side: item.building.width / 2, up: item.building.height } : mapArtSpriteExtent(style, item);
      expect(item.x - extent.side).toBeGreaterThanOrEqual(x);
      expect(item.x + extent.side).toBeLessThanOrEqual(x + width);
      expect(item.y - extent.up).toBeGreaterThanOrEqual(y);
      expect(item.y + extent.down).toBeLessThanOrEqual(y + height);
    }
    for (const road of scene.roads) {
      for (const [px, py] of road.points) {
        expect(px).toBeGreaterThanOrEqual(x - 0.5);
        expect(px).toBeLessThanOrEqual(x + width + 0.5);
        expect(py).toBeGreaterThanOrEqual(y - 0.5);
        expect(py).toBeLessThanOrEqual(y + height + 0.5);
      }
    }
  });
});

describe('isMapArtSupported', () => {
  it('draws settlements only', () => {
    expect(isMapArtSupported(settlement)).toBe(true);
    expect(isMapArtSupported({ ...settlement, level: 'region' })).toBe(false);
  });
});
