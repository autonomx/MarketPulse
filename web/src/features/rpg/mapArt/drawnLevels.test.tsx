import { fireEvent, render, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { RpgMapDefinition, RpgMapOverlay } from '../api/rpgMapClient';
import fixture from './drawnMaps.fixture.json';
import { gridOutlines } from './gridOutline';
import { buildInteriorScene, interiorViewBounds } from './interiorScene';
import { roomDarkness } from './interior/InteriorArtLayer';
import { OPEN_PIECES } from './interior/outdoorPieces';
import { MapArtLayer, mapArtPackOf, useKnownOnMap, type MapArtPackId } from './MapArtLayer';
import { nearestOnPolyline } from './mapArtGeometry';
import { buildMapArtScene, mapArtRoleOf } from './mapArtScene';
import settlementFixture from './settlement.fixture.json';
import sitesFixture from './sites.fixture.json';
import { buildTerrainScene, isTerrainArtLevel } from './terrainScene';
import { VILLAGE_STYLE } from './village/villageStyle';
import { RpgMapViewportSurface } from '../RpgMapViewportSurface';

// The engine's world, region and interior maps for a small world (src/tests/unit/rpg/test_drawn_maps.py's lore).
const maps = fixture as unknown as Record<'interior' | 'region' | 'world', RpgMapDefinition>;
const PACKS: MapArtPackId[] = ['village', 'cyber'];

function drawn(definition: RpgMapDefinition, pack: MapArtPackId, visible: ReadonlySet<string> | null = null) {
  return render(<svg><MapArtLayer definition={{ ...definition, art_style: pack }} pack={pack} visibleObjectIds={visible} /></svg>);
}

describe('gridOutlines', () => {
  it('runs around a region with its hole the other way, and keeps corner-touching cells apart', () => {
    const ring = gridOutlines(['###', '#.#', '###'], (code) => code === '#');
    expect(ring).toHaveLength(2);
    const area = (loop: readonly (readonly [number, number])[]) => loop.reduce((sum, [x, y], index) => {
      const [nx, ny] = loop[(index + 1) % loop.length]!;
      return sum + x * ny - nx * y;
    }, 0) / 2;
    expect(ring.map(area).sort((a, b) => a - b)).toEqual([-1, 9]);
    expect(gridOutlines(['#.', '.#'], (code) => code === '#')).toHaveLength(2);
  });
});

describe('the drawn world and region', () => {
  it.each(['world', 'region'] as const)('lays out the %s the same way every time, inside the map', (level) => {
    const definition = maps[level];
    expect(isTerrainArtLevel(definition)).toBe(true);
    const scene = buildTerrainScene(definition);
    expect(JSON.stringify(buildTerrainScene(definition))).toBe(JSON.stringify(scene));
    expect(scene.land).toMatch(/^M/);
    expect(scene.inland).toMatch(/^M/);
    const { height, width } = definition.bounds;
    expect(scene.glyphs.length).toBeGreaterThan(50);
    expect(scene.glyphs.every((glyph) => glyph.x >= 0 && glyph.x <= width && glyph.y >= 0 && glyph.y <= height)).toBe(true);
    expect(scene.rivers).toHaveLength(definition.terrain!.rivers!.length);
    expect(scene.roads.map((road) => road.id)).toEqual(definition.route_geometry.map((route) => route.route_id));
  });

  it('keeps trees and peaks off its roads and draws every terrain it has', () => {
    const definition = maps.world;
    const scene = buildTerrainScene(definition);
    expect(scene.areas.map((area) => area.code)).toEqual(['f', 'h', 'm']);
    expect(scene.sea).toBe(true);
    const tall = scene.glyphs.filter((glyph) => ['tree', 'pine', 'peak'].includes(glyph.kind));
    for (const glyph of tall) {
      for (const route of definition.route_geometry) {
        expect(nearestOnPolyline(glyph.x, glyph.y, route.points).distance).toBeGreaterThanOrEqual(definition.terrain!.cell * 0.42);
      }
    }
  });

  it('reads its regions, towns and sites from the engine objects', () => {
    const world = buildTerrainScene(maps.world).places;
    expect(world.filter((place) => place.kind === 'region').map((place) => place.label).sort()).toEqual(['Deepwood', 'Heartland', 'The March', 'The Peaks']);
    expect(world.filter((place) => place.kind === 'town').map((place) => [place.label, place.sort])).toEqual([['Great City', 'city'], ['Brook Village', 'village']]);
    const region = buildTerrainScene(maps.region).places;
    expect(region.map((place) => [place.label, place.kind, place.sort])).toEqual([['The Grove', 'site', 'grove'], ['Brook Village', 'town', 'village']]);
  });

  it.each(PACKS)('draws the world in the %s pack, marking only the places the hero knows', (pack) => {
    const view = drawn(maps.world, pack, new Set(['region:reg:march', 'location:loc:village']));
    const layer = view.container.querySelector('[data-map-layer="map-art"]');
    expect(layer).toHaveAttribute('data-map-art-pack', pack);
    expect(view.container.querySelector('[data-terrain="land"]')).toBeInTheDocument();
    expect(view.container.querySelectorAll('[data-terrain="river"]')).toHaveLength(3);
    const places = [...view.container.querySelectorAll('[data-terrain-place]')].map((item) => item.getAttribute('data-terrain-place'));
    expect(places.sort()).toEqual(['region', 'town']);
    expect(view.container.textContent).toContain('THE MARCH');
    expect(view.container.textContent).not.toContain('HEARTLAND');
  });

  it.each(PACKS)('draws a region in the %s pack with its towns and sites', (pack) => {
    const view = drawn(maps.region, pack);
    expect(view.container.querySelector('[data-terrain-place="site"][data-terrain-place-sort="grove"]')).toBeInTheDocument();
    expect(view.container.querySelector('[data-terrain-place="town"]')).toBeInTheDocument();
  });

  it('is drawn only in a pack the world names', () => {
    expect(mapArtPackOf(maps.world)).toBe('village');
    expect(mapArtPackOf({ ...maps.world, art_style: '' })).toBeNull();
    expect(mapArtPackOf({ ...maps.world, art_style: 'watercolour' })).toBeNull();
  });
});

describe('the drawn interior', () => {
  const definition = maps.interior;
  const { cell, rows } = definition.terrain!;
  const codeAt = (x: number, y: number) => rows[Math.floor(y / cell)]![Math.floor(x / cell)]!;

  it('puts every piece of furniture on the floor and the door in the front wall', () => {
    const scene = buildInteriorScene(definition);
    expect(scene.pieces).toHaveLength(definition.objects.filter((item) => item.kind === 'prop').length);
    for (const piece of scene.pieces) {
      for (let x = piece.x + cell / 2; x < piece.x + piece.width; x += cell) {
        for (let y = piece.y + cell / 2; y < piece.y + piece.height; y += cell) expect('.,').toContain(codeAt(x, y));
      }
    }
    expect(scene.door).not.toBeNull();
    expect(codeAt(scene.door!.x + cell / 2, scene.door!.y + cell / 2)).toBe('.');
    expect(codeAt(scene.door!.x - cell / 2, scene.door!.y + cell / 2)).toBe('#');
    expect(scene.walls).toMatch(/^M/);
    expect(scene.floors.map((floor) => floor.code)).toEqual(['.', ',']);
  });

  it.each(PACKS)('draws its rooms and furniture in the %s pack', (pack) => {
    const view = drawn(definition, pack);
    expect(view.container.querySelector(`[data-map-art-pack="${pack}"]`)).toBeInTheDocument();
    expect(view.container.querySelector('[data-interior-walls]')).toBeInTheDocument();
    expect(view.container.querySelector('[data-interior-door]')).toBeInTheDocument();
    for (const kind of ['counter', 'hearth', 'table', 'stairs', 'barrel', 'stove', 'shelf']) {
      expect(view.container.querySelector(`[data-interior-piece="${kind}"]`)).toBeInTheDocument();
    }
    // The hearth and stove light the floor around them.
    expect(view.container.querySelectorAll('[data-interior-lights] circle').length).toBeGreaterThanOrEqual(2);
  });

  it('draws furniture of a kind it does not know, even one named like an object built-in, as a plain piece', () => {
    const odd = definition.objects.map((item, index) => (item.kind === 'prop'
      ? { ...item, tags: ['furniture', ['valueOf', 'constructor', 'toString', 'spaceship'][index % 4]!, 'cells:1x1'] }
      : item));
    const view = drawn({ ...definition, objects: odd }, 'cyber');
    expect(view.container.querySelector('[data-interior-piece="constructor"]')).toBeInTheDocument();
    expect(view.container.querySelector('[data-interior-lights] circle[r="NaN"]')).toBeNull();
  });

  it('cracks only its hard floors, weathers only its walls, and sets every piece on a shadow at its foot', () => {
    const scene = buildInteriorScene(definition);
    expect(scene.crackCells.length).toBeGreaterThan(0);
    expect(scene.crackCells.every(([x, y]) => codeAt(x, y) === ',')).toBe(true);
    expect(scene.wallCells.length).toBe(rows.join('').split('#').length - 1);
    expect(scene.wallCells.every(([x, y]) => codeAt(x, y) === '#')).toBe(true);
    const view = drawn(definition, 'village');
    expect(view.container.querySelectorAll('[data-interior-ambient] path').length).toBeGreaterThan(0);
    expect(view.container.querySelectorAll('[data-interior-contact]')).toHaveLength(scene.pieces.filter((piece) => !OPEN_PIECES.has(piece.kind)).length);
    expect(view.container.querySelectorAll('[data-interior-weathering] ellipse').length).toBeGreaterThan(0);
    // Every wear patch fades through a gradient the drawing defines.
    const fills = [...view.container.querySelectorAll('[data-interior-wear] ellipse, [data-interior-weathering] ellipse')]
      .map((patch) => patch.getAttribute('fill')!).filter((fill) => fill.startsWith('url('));
    expect(fills.length).toBeGreaterThan(0);
    for (const fill of new Set(fills)) expect(view.container.querySelector(`radialGradient#${fill.slice(5, -1)}`)).toBeInTheDocument();
  });

  it('finds the front room the door opens into and the back rooms behind it, and darkens each by its place', () => {
    const scene = buildInteriorScene(definition);
    // The tavern: a common room the door opens into, and two back rooms (a kitchen and a cellar) behind its inner wall.
    expect(scene.rooms.map((room) => room.depth).sort()).toEqual([0, 1, 1]);
    const front = scene.rooms.find((room) => room.depth === 0)!;
    expect(front.kinds).toEqual(expect.arrayContaining(['counter', 'hearth', 'table']));
    const floorCells = rows.join('').split('').filter((code) => code === '.' || code === ',').length;
    expect(scene.rooms.reduce((sum, room) => sum + room.floorCount, 0)).toBe(floorCells);
    const back = scene.rooms.filter((room) => room.depth > 0);
    for (const room of back) expect(roomDarkness(scene, room)).toBeGreaterThan(roomDarkness(scene, front));
    expect(roomDarkness(scene, front)).toBeGreaterThan(0);
    expect(roomDarkness(scene, { ...front, kinds: [...front.kinds, 'forge'] })).toBeGreaterThan(roomDarkness(scene, back[0]!));
    // Open ground is under the sky; a cave, ground closed in by rock, is darker than any room.
    const port = buildInteriorScene(sites.port);
    const cave = buildInteriorScene(sites.cave);
    expect(port.enclosed).toBe(false);
    expect(cave.enclosed).toBe(true);
    expect(roomDarkness(port, port.rooms[0]!)).toBe(0);
    expect(roomDarkness(cave, cave.rooms[0]!)).toBeGreaterThan(roomDarkness(scene, back[0]!));
  });

  it('lifts the dark at every light, and hangs a lamp only in a dark room with no light of its own', () => {
    const view = drawn(definition, 'village');
    const darkness = view.container.querySelector('[data-interior-darkness]')!;
    expect(darkness.querySelectorAll('path')).toHaveLength(3);
    const mask = view.container.querySelector(`mask#${darkness.getAttribute('mask')!.slice(5, -1)}`)!;
    const lights = view.container.querySelectorAll('[data-interior-lights] circle').length;
    expect(mask.querySelectorAll('circle')).toHaveLength(lights);
    // The kitchen has its stove; the cellar has none, so it gets a lamp.
    const lamps = view.container.querySelectorAll('[data-interior-lamps] > g').length;
    expect(lamps).toBeGreaterThanOrEqual(1);
    expect(lights).toBe(2 + lamps);
    const open = drawn(sites.port, 'village');
    expect(open.container.querySelector('[data-interior-darkness]')).toBeNull();
    expect(open.container.querySelector('[data-interior-lamps]')).toBeNull();
  });

  it('wears the same way every time it is drawn', () => {
    const wear = () => drawn(definition, 'village').container.querySelector('[data-interior-wear]')?.innerHTML;
    expect(wear()).toBe(wear());
  });

  it('is viewed as its building and one cell around it, not the ground the grid has besides', () => {
    const view = interiorViewBounds(definition)!;
    const inside = rows.flatMap((row, y) => [...row].flatMap((code, x) => (code === 'x' ? [] : [[x, y] as const])));
    const columns = inside.map(([x]) => x);
    const lines = inside.map(([, y]) => y);
    const { bounds } = definition;
    expect(view).toEqual({
      x: Math.max(bounds.x, (Math.min(...columns) - 1) * cell),
      y: Math.max(bounds.y, (Math.min(...lines) - 1) * cell),
      width: Math.min(bounds.x + bounds.width, (Math.max(...columns) + 2) * cell) - Math.max(bounds.x, (Math.min(...columns) - 1) * cell),
      height: Math.min(bounds.y + bounds.height, (Math.max(...lines) + 2) * cell) - Math.max(bounds.y, (Math.min(...lines) - 1) * cell),
    });
    expect(view.width * view.height).toBeLessThan(bounds.width * bounds.height);
    expect(interiorViewBounds({ ...definition, terrain: { ...definition.terrain!, rows: rows.map((row) => 'x'.repeat(row.length)) } })).toBeNull();
    expect(interiorViewBounds(maps.region)).toBeNull();
  });

  it('opens the drawn interior framed on its building, and a map drawn from a picture on its bounds', () => {
    const overlay = { map_id: definition.map_id, availability: 'unavailable', capabilities: [], routes: [], markers: [],
      object_states: [], visible_object_ids: [], discovered_object_ids: [], environment: {} } as unknown as RpgMapOverlay;
    const viewBox = (map: RpgMapDefinition) => render(
      <RpgMapViewportSurface activeObjectId={null} definition={map} onActiveObjectChange={() => {}}
        onSelectObject={() => {}} overlay={overlay} selectedObjectId={null} />,
    ).container.querySelector('svg.rpg-map-canvas')!.getAttribute('viewBox');
    const view = interiorViewBounds(definition)!;
    expect(viewBox({ ...definition, art_style: 'cyber' })).toBe(`${view.x} ${view.y} ${view.width} ${view.height}`);
    const { bounds } = definition;
    expect(viewBox({ ...definition, art_style: '' })).toBe(`${bounds.x} ${bounds.y} ${bounds.width} ${bounds.height}`);
  });

  it('keeps its zoom when redrawn the same size, and opens whole when a redesign resizes the building', () => {
    const overlay = { map_id: definition.map_id, availability: 'unavailable', capabilities: [], routes: [], markers: [],
      object_states: [], visible_object_ids: [], discovered_object_ids: [], environment: {} } as unknown as RpgMapOverlay;
    const first = { ...definition, art_style: 'cyber', map_id: `${definition.map_id}:resized` };
    const top = rows.findIndex((row) => /[^x]/.test(row));
    const resized = { ...first, terrain: { ...first.terrain!, rows: rows.map((row, index) => (index === top ? 'x'.repeat(row.length) : row)) } };
    expect(interiorViewBounds(resized)).not.toEqual(interiorViewBounds(first));
    const surface = (map: RpgMapDefinition) => (
      <RpgMapViewportSurface activeObjectId={null} definition={map} onActiveObjectChange={() => {}}
        onSelectObject={() => {}} overlay={overlay} selectedObjectId={null} />
    );
    const view = render(surface(first));
    fireEvent.click(view.getByRole('button', { name: 'Zoom in' }));
    expect(view.getByText('125%')).toBeInTheDocument();
    view.rerender(surface({ ...first }));
    expect(view.getByText('125%')).toBeInTheDocument();
    view.rerender(surface(resized));
    expect(view.getByText('100%')).toBeInTheDocument();
  });
});

describe('a designed interior (maps.md, Q-16)', () => {
  const definition = maps.interior;
  const first = definition.objects.find((item) => item.kind === 'prop')!;
  const [width, height] = first.tags.find((tag) => tag.startsWith('cells:'))!.slice(6).split('x').map(Number) as [number, number];
  const shape = (type: string, values: number[], fill = 'wood.base', extra: Record<string, unknown> = {}) => (
    { closed: true, fill, opacity: 1, points: [], stroke: 'wood.line', type, values, width: 0.05, ...extra }
  );
  const drawing = {
    height,
    kind: 'piece:jukebox',
    label: 'Jukebox',
    light_paint: 'glow',
    light_reach: 2.5,
    shapes: [
      shape('rect', [0.1, 0.1, width - 0.2, height - 0.2, 0.1]),
      shape('circle', [width / 2, height / 2, 0.3], 'glow'),
      shape('ellipse', [width / 2, height / 2, 0.4, 0.2, 30], 'cloth.2'),
      shape('line', [0, 0, width, height], ''),
      shape('poly', [], 'metal.dark', { points: [[0, 0], [width, 0], [width / 2, height]] }),
      shape('rect', [0, 0, 99, -5, 0], 'metal.base'),
      shape('rect', [width - 0.1, height - 0.1, 6, 6, 0], 'stone.base'),
      shape('circle', [0.2, height / 2, 6], 'cloth.1'),
      shape('ellipse', [width - 0.2, 0.2, 6, 6, 45], 'glass.0'),
      shape('circle', [0, 0, 1], 'gold.base', { stroke: 'javascript:alert(1)' }),
      shape('circle', [Number.NaN, 0, 1]),
    ],
    width,
  };
  const designed: RpgMapDefinition = {
    ...definition,
    design: 'designed',
    objects: definition.objects.map((item) => (item.id === first.id ? { ...item, tags: ['furniture', 'piece:jukebox', `cells:${width}x${height}`] } : item)),
    pieces: [drawing],
    terrain: { ...definition.terrain!, rows: definition.terrain!.rows.map((row) => row.replaceAll(',', 'n')) },
  };

  it.each(PACKS)('draws a designed piece from its shapes in the %s pack, inside its box and in known paints only', (pack) => {
    const view = drawn(designed, pack);
    const piece = view.container.querySelector('[data-interior-piece="piece:jukebox"]')!;
    expect(piece).toBeInTheDocument();
    // Five good shapes and four out of range, clamped; the unknown paints and the NaN are left out.
    expect(piece.querySelectorAll('rect, circle, ellipse, line, polygon')).toHaveLength(9);
    expect(piece.innerHTML).not.toContain('javascript');
    expect(piece.innerHTML).not.toContain('NaN');
    const scene = buildInteriorScene(designed);
    const placed = scene.pieces.find((item) => item.kind === 'piece:jukebox')!;
    const inside = (low: number, high: number, start: number, span: number) => {
      expect(low).toBeGreaterThanOrEqual(start - 1e-6);
      expect(high).toBeLessThanOrEqual(start + span + 1e-6);
    };
    const at = (element: Element, name: string) => Number(element.getAttribute(name));
    for (const rect of piece.querySelectorAll('rect')) {
      expect(at(rect, 'height')).toBeGreaterThanOrEqual(0);
      inside(at(rect, 'x'), at(rect, 'x') + at(rect, 'width'), placed.x, placed.width);
      inside(at(rect, 'y'), at(rect, 'y') + at(rect, 'height'), placed.y, placed.height);
    }
    for (const round of piece.querySelectorAll('circle, ellipse')) {
      const reach = Math.max(at(round, 'r') || 0, at(round, 'rx') || 0, at(round, 'ry') || 0);
      inside(at(round, 'cx') - reach, at(round, 'cx') + reach, placed.x, placed.width);
      inside(at(round, 'cy') - reach, at(round, 'cy') + reach, placed.y, placed.height);
    }
    // Its own light pool on the floor, and the dance floor in place of the tiles.
    expect(view.container.querySelectorAll('[data-interior-lights] circle').length).toBeGreaterThanOrEqual(1);
    const floor = view.container.querySelector('[data-interior-floor="n"]')!;
    expect(floor.getAttribute('fill')).toMatch(/-(dance|polished)\)$/);
    expect(view.container.querySelector('[data-interior-floor=","]')).toBeNull();
  });

  it('draws a piece whose drawing is missing by its kind, and a design without pieces like before', () => {
    const view = drawn({ ...designed, pieces: [] }, 'village');
    expect(view.container.querySelector('[data-interior-piece="piece:jukebox"]')).toBeInTheDocument();
    expect(buildInteriorScene({ ...definition }).pieces.every((piece) => piece.drawing === undefined)).toBe(true);
  });
});

describe('a town hall', () => {
  it.each(PACKS)('has its own building in the %s pack', (pack) => {
    const settlement = settlementFixture as unknown as RpgMapDefinition;
    const objects = settlement.objects.map((item) => (item.id.endsWith(':00:house') ? { ...item, tags: ['named', 'hall'] } : item));
    const hall = objects.find((item) => item.tags.includes('hall'))!;
    expect(mapArtRoleOf(hall)).toBe('hall');
    expect(buildMapArtScene({ ...settlement, objects }, VILLAGE_STYLE).sprites.some((sprite) => sprite.building?.role === 'hall')).toBe(true);
    const view = drawn({ ...settlement, objects }, pack);
    expect(view.container.querySelector(`[data-${pack}-building="hall"]`)).toBeInTheDocument();
  });
});

describe('what the hero knows on a drawn map', () => {
  const overlay = (mapId: string, availability: RpgMapOverlay['availability'], visible: string[] = [], routes: string[] = []) => ({
    map_id: mapId, availability, visible_object_ids: visible,
    routes: routes.map((route_id) => ({ route_id, known: true })),
  }) as unknown as RpgMapOverlay;

  it('keeps what the last ready overlay said while the overlay is stale, and knows nothing of a map it never saw', () => {
    const { rerender, result } = renderHook(({ value }) => useKnownOnMap(value), {
      initialProps: { value: overlay('region:a', 'ready', ['place:inn'], ['route:north']) },
    });
    expect([...result.current.visible]).toEqual(['place:inn']);
    rerender({ value: overlay('region:a', 'stale') });
    expect([...result.current.visible]).toEqual(['place:inn']);
    expect([...result.current.routes]).toEqual(['route:north']);
    rerender({ value: overlay('region:b', 'unavailable') });
    expect(result.current.visible.size).toBe(0);
    expect(result.current.routes.size).toBe(0);
  });
});

describe('a drawn region whose overlay cannot say what the hero knows', () => {
  it('shows none of its places rather than every one', () => {
    const region = { ...maps.region, art_style: 'village' };
    expect(region.objects.length).toBeGreaterThan(0);
    const overlay = { map_id: region.map_id, availability: 'unavailable', capabilities: [], routes: [], markers: [],
      object_states: [], visible_object_ids: [], discovered_object_ids: [], environment: {} } as unknown as RpgMapOverlay;
    const { container } = render(
      <RpgMapViewportSurface activeObjectId={null} definition={region} onActiveObjectChange={() => {}}
        onSelectObject={() => {}} overlay={overlay} selectedObjectId={null} />,
    );
    expect(container.querySelectorAll('[data-map-object-id]')).toHaveLength(0);
  });
});

// The engine's own ground of a port and of a cave (map_site_plans.py; roadmap §7 Q-67).
const sites = sitesFixture as unknown as Record<'cave' | 'port', RpgMapDefinition>;

describe('a site drawn on its own ground', () => {
  it('lays a port out in the open: the sea along its far side, its boats in it, no walls and no door frame', () => {
    const scene = buildInteriorScene(sites.port);
    expect(scene.walls).toBe('');
    expect(scene.water).toMatch(/^M/);
    expect(scene.rock).toBe('');
    expect(scene.door).toBeNull();  // the way in is open ground
    const { cell, rows } = sites.port.terrain!;
    const boats = scene.pieces.filter((piece) => piece.kind === 'boat');
    expect(boats.length).toBeGreaterThan(0);
    for (const boat of boats) expect(rows[Math.floor((boat.y + cell / 2) / cell)]![Math.floor((boat.x + cell / 2) / cell)]).toBe('=');
  });

  it.each(PACKS)('draws its water, ground and pieces in the %s pack', (pack) => {
    const view = drawn(sites.port, pack);
    expect(view.container.querySelector('[data-interior-water]')).toBeInTheDocument();
    expect(view.container.querySelector('[data-interior-walls]')?.getAttribute('d')).toBe('');
    expect(view.container.querySelector('[data-interior-door]')).toBeNull();
    for (const kind of ['boat', 'crane', 'crate', 'cart', 'barrel']) {
      expect(view.container.querySelector(`[data-interior-piece="${kind}"] *`)).toBeInTheDocument();
    }
  });

  it('closes a cave in with rock drawn as boulders, the same every time', () => {
    const scene = buildInteriorScene(sites.cave);
    expect(scene.rockCells.length).toBeGreaterThan(40);
    const rock = () => drawn(sites.cave, 'village').container.querySelector('[data-interior-rock]')?.innerHTML;
    expect(rock()).toContain('<circle');
    expect(rock()).toBe(rock());
    expect(drawn(sites.cave, 'village').container.querySelector('[data-interior-piece="boulder"] path')).toBeInTheDocument();
  });
});

describe('a site drawn from its authored map (Q-77)', () => {
  // A small authored ground as map_grid_ground draws it: walls with an arrival between them, a river across the
  // middle, a drop, grass and paving.
  const ground = (): RpgMapDefinition => ({
    ...sites.port, map_id: 'interior:generated:loc:ruin', objects: [{
      ...sites.port.objects.find((item) => item.kind === 'entrance')!, id: 'entrance:loc:ruin', x: 500, y: 790,
      tags: ['entry', 'arrival'],
    }], labels: [], pieces: [],
    bounds: { x: 0, y: 0, width: 5 * 200, height: 4 * 200 },
    terrain: { cell: 200, rows: ['gg_gg', '=====', 'grrrg', '#g.g#'.replace('.', 'r')] },
  });

  it('draws no door at an arrival, though the world’s walls stand beside it', () => {
    const definition = ground();
    definition.terrain!.rows[3] = 'g#r#g';
    expect(buildInteriorScene(definition).door).toBeNull();
    const building = { ...definition, objects: [{ ...definition.objects[0]!, tags: ['entry', 'door'] }] };
    expect(buildInteriorScene(building).door).not.toBeNull();  // a building's door in its wall still is one
  });

  it('draws a drop and water wherever they lie, and no wear on grass', () => {
    const scene = buildInteriorScene(ground());
    expect(scene.drop).toMatch(/^M/);
    expect(scene.waterCells.map(([x, y]) => [x / 200, y / 200])).toEqual([[0, 1], [1, 1], [2, 1], [3, 1], [4, 1]]);
    expect(scene.floorCells.map(([x, y]) => [x / 200, y / 200])).toEqual([[1, 2], [2, 2], [3, 2], [2, 3]]);  // paving only
    for (const pack of PACKS) {
      const view = drawn(ground(), pack);
      expect(view.container.querySelector('[data-interior-drop]')).toBeInTheDocument();
      expect(view.container.querySelector('[data-interior-water]')).toBeInTheDocument();
      expect(view.container.querySelector('[data-interior-door]')).toBeNull();
    }
  });
});
