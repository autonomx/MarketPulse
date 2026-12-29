import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RpgMapSurface } from './RpgMapSurface';
import { createTestQueryClient } from '../../test/renderWithProviders';
import type { RpgMapDefinition } from './api/rpgMapClient';
import drawnFixture from './mapArt/drawnMaps.fixture.json';

const polygon = { kind: 'polygon' as const, points: [[-80, -80], [80, -80], [80, 20], [-80, 20]] as [number, number][] };
const parentDefinition = {
  schema_version: 1, map_id: 'settlement:frost_haven', level: 'settlement', definition_revision: 'sha256:parent', seed: 1,
  parent_map_id: 'region:northern_pass', bounds: { x: 0, y: 0, width: 1000, height: 600 }, background: null,
  route_geometry: [], labels: [],
  objects: [{
    id: 'building:inn', kind: 'building', x: 300, y: 420, anchor: 'bottom_center' as const,
    location_id: 'rusty_flagon_tavern', child_map_id: 'interior:frosted_flagon', label: 'The Frosted Flagon',
    description: 'A warm inn.', tags: ['inn'], render_order: { layer: 'structures' as const, sort_y: 420, offset: 0 },
    sprite: { asset_id: 'asset:inn', width: 220, height: 180 }, footprint: polygon, hitbox: polygon,
  }],
};
const childDefinition = {
  schema_version: 1, map_id: 'interior:frosted_flagon', level: 'interior', definition_revision: 'sha256:child', seed: 2,
  parent_map_id: 'settlement:frost_haven', bounds: { x: 0, y: 0, width: 800, height: 500 }, background: null,
  route_geometry: [], labels: [],
  objects: [{
    id: 'interior:counter', kind: 'prop', x: 420, y: 340, anchor: 'bottom_center' as const,
    location_id: 'rusty_flagon_counter', child_map_id: null, label: 'Service Counter', description: 'The inn counter.', tags: ['trade'],
    render_order: { layer: 'structures' as const, sort_y: 340, offset: 0 }, sprite: { asset_id: 'asset:counter', width: 180, height: 120 },
    footprint: polygon, hitbox: polygon,
  }],
};

function mapOverlay(mapId: string, revision: string, availability: 'ready' | 'unavailable') {
  const isParent = mapId === parentDefinition.map_id;
  return {
    map_id: mapId, session_id: 'session:test', definition_revision: revision, overlay_revision: 0, session_turn_index: 1,
    availability, unavailable_reason: availability === 'ready' ? '' : 'map_not_active',
    current_location_id: availability === 'ready' ? 'rusty_flagon_tavern' : null,
    discovered_object_ids: isParent ? ['building:inn'] : ['interior:counter'],
    visible_object_ids: isParent ? ['building:inn'] : ['interior:counter'],
    object_states: [], fog_polygons: [], routes: [], markers: availability === 'ready' ? [{ id: 'marker:player', kind: 'player', x: 300, y: 420, object_id: 'building:inn', label: 'You' }] : [],
    capabilities: isParent && availability === 'ready' ? [{ type: 'inspect', enabled: true, target_object_id: 'building:inn', target_location_id: 'rusty_flagon_tavern', route_id: null, disabled_reason: '' }] : [],
    environment: {},
  };
}

function renderMap() {
  const client = createTestQueryClient();
  return render(<QueryClientProvider client={client}><RpgMapSurface mapId={parentDefinition.map_id} sessionId="session:test" /></QueryClientProvider>);
}

function pathOf(input: RequestInfo | URL): string {
  return typeof input === 'string' ? new URL(input, 'http://localhost').pathname : new URL(input.toString()).pathname;
}

afterEach(() => vi.unstubAllGlobals());

describe('RpgMapSurface hierarchy', () => {
  it('peeks into a child with the same renderer and restores the parent view', async () => {
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const path = pathOf(input);
      if (path.includes('/api/rpg/maps/interior%3Afrosted_flagon')) return Response.json({ ok: true, map_id: childDefinition.map_id, definition_revision: childDefinition.definition_revision, definition: childDefinition });
      if (path.includes('/api/rpg/maps/settlement%3Afrost_haven')) return Response.json({ ok: true, map_id: parentDefinition.map_id, definition_revision: parentDefinition.definition_revision, definition: parentDefinition });
      if (path.includes('/maps/interior%3Afrosted_flagon/overlay')) return Response.json({ ok: true, map_id: childDefinition.map_id, definition_revision: childDefinition.definition_revision, overlay_revision: 0, session_turn_index: 1, overlay: mapOverlay(childDefinition.map_id, childDefinition.definition_revision, 'unavailable') });
      if (path.includes('/maps/settlement%3Afrost_haven/overlay')) return Response.json({ ok: true, map_id: parentDefinition.map_id, definition_revision: parentDefinition.definition_revision, overlay_revision: 0, session_turn_index: 1, overlay: mapOverlay(parentDefinition.map_id, parentDefinition.definition_revision, 'ready') });
      return new Response('not found', { status: 404 });
    }));

    renderMap();
    fireEvent.click(await screen.findByRole('button', { name: 'The Frosted Flagon map object' }));
    fireEvent.click(screen.getByRole('button', { name: 'Peek inside' }));

    expect(await screen.findByRole('button', { name: 'Service Counter map object' })).toBeInTheDocument();
    const trail = screen.getByRole('navigation', { name: 'Map hierarchy' });
    expect(within(trail).getByRole('button', { name: 'Frost Haven' })).toBeInTheDocument();
    expect(await within(trail).findByText('The Frosted Flagon')).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('img', { name: /interior:frosted_flagon interactive map/i })).toBeInTheDocument();

    fireEvent.click(within(trail).getByRole('button', { name: 'Frost Haven' }));
    expect(await screen.findByRole('button', { name: 'The Frosted Flagon map object' })).toBeInTheDocument();
  });
});

describe('RpgMapSurface drawn maps', () => {
  const drawn = drawnFixture as unknown as Record<'interior' | 'region' | 'world', RpgMapDefinition>;
  const browse = (definition: RpgMapDefinition) => ({
    map_id: definition.map_id, session_id: 'session:test', definition_revision: definition.definition_revision,
    overlay_revision: 3, session_turn_index: 3, availability: 'ready', unavailable_reason: '', current_location_id: 'loc:village',
    discovered_object_ids: definition.objects.map((item) => item.id), visible_object_ids: definition.objects.map((item) => item.id),
    object_states: [], fog_polygons: [], routes: [], markers: [], capabilities: [], environment: {},
  });

  it('opens at the deepest map that holds the hero, names the trail, and only browses a child map', async () => {
    const requests: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = decodeURIComponent(pathOf(input));
      requests.push(`${init?.method ?? 'GET'} ${path}`);
      if (path.endsWith('/map-chain')) return Response.json({ ok: true, session_id: 'session:test', location_id: 'loc:village', chain: [drawn.world.map_id, drawn.region.map_id] });
      for (const definition of [drawn.world, drawn.region]) {
        if (path.endsWith(`/maps/${definition.map_id}/overlay`)) return Response.json({ ok: true, map_id: definition.map_id, definition_revision: definition.definition_revision, overlay_revision: 3, session_turn_index: 3, overlay: browse(definition) });
        if (path.endsWith(`/api/rpg/maps/${definition.map_id}`)) return Response.json({ ok: true, map_id: definition.map_id, definition_revision: definition.definition_revision, definition });
      }
      if (path.includes('settlement:generated:loc:village')) return Response.json({ detail: { ok: false, error: 'map_not_known' } }, { status: 403 });
      return new Response('not found', { status: 404 });
    }));

    const view = render(<QueryClientProvider client={createTestQueryClient()}><RpgMapSurface mapId="region:legacy" sessionId="session:test" /></QueryClientProvider>);
    expect(await screen.findByRole('img', { name: /region:generated:reg:march interactive map/i })).toBeInTheDocument();
    expect(view.container.querySelector('[data-map-art-pack="village"] [data-terrain="land"]')).toBeInTheDocument();
    const trail = screen.getByRole('navigation', { name: 'Map hierarchy' });
    expect(await within(trail).findByText('The March')).toHaveAttribute('aria-current', 'page');
    expect(within(trail).getByRole('button', { name: 'World' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Brook Village map object' }));
    expect(screen.queryByRole('button', { name: /^Enter/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Open map' }));
    expect(await screen.findByText('Not known yet')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Back to where you are' }));
    expect(await screen.findByRole('img', { name: /region:generated:reg:march interactive map/i })).toBeInTheDocument();

    fireEvent.click(within(screen.getByRole('navigation', { name: 'Map hierarchy' })).getByRole('button', { name: 'World' }));
    expect(await screen.findByRole('img', { name: /world:generated:atlas interactive map/i })).toBeInTheDocument();
    expect(requests.filter((request) => !request.startsWith('GET'))).toEqual([]);
  });

  it('zooms out a level and back in toward the hero with buttons', async () => {
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const path = decodeURIComponent(pathOf(input));
      if (path.endsWith('/map-chain')) return Response.json({ ok: true, session_id: 'session:test', location_id: 'loc:village', chain: [drawn.world.map_id, drawn.region.map_id] });
      for (const definition of [drawn.world, drawn.region]) {
        if (path.endsWith(`/maps/${definition.map_id}/overlay`)) return Response.json({ ok: true, map_id: definition.map_id, definition_revision: definition.definition_revision, overlay_revision: 3, session_turn_index: 3, overlay: browse(definition) });
        if (path.endsWith(`/api/rpg/maps/${definition.map_id}`)) return Response.json({ ok: true, map_id: definition.map_id, definition_revision: definition.definition_revision, definition });
      }
      return new Response('not found', { status: 404 });
    }));

    render(<QueryClientProvider client={createTestQueryClient()}><RpgMapSurface mapId="region:legacy" sessionId="session:test" /></QueryClientProvider>);
    expect(await screen.findByRole('img', { name: /region:generated:reg:march interactive map/i })).toBeInTheDocument();
    const levels = () => within(screen.getByRole('group', { name: 'Map levels' }));
    expect(levels().getByRole('button', { name: 'Zoom in' })).toBeDisabled();  // the hero's own map: nothing closer
    fireEvent.click(await levels().findByRole('button', { name: 'Zoom out to World' }));
    expect(await screen.findByRole('img', { name: /world:generated:atlas interactive map/i })).toBeInTheDocument();
    expect(levels().getByRole('button', { name: 'Zoom out' })).toBeDisabled();  // the widest map
    fireEvent.click(levels().getByRole('button', { name: 'Zoom in to The March' }));
    expect(await screen.findByRole('img', { name: /region:generated:reg:march interactive map/i })).toBeInTheDocument();

    fireEvent.click(levels().getByRole('button', { name: 'Zoom out to World' }));
    expect(await screen.findByRole('img', { name: /world:generated:atlas interactive map/i })).toBeInTheDocument();
    fireEvent.doubleClick(await screen.findByRole('button', { name: 'The March map object' }));  // a place's own map
    expect(await screen.findByRole('img', { name: /region:generated:reg:march interactive map/i })).toBeInTheDocument();
  });

  it('zooms the map with the wheel and leaves the page behind it still', async () => {
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const path = decodeURIComponent(pathOf(input));
      if (path.endsWith('/map-chain')) return Response.json({ ok: true, session_id: 'session:test', location_id: 'loc:village', chain: [drawn.world.map_id] });
      if (path.endsWith('/overlay')) return Response.json({ ok: true, map_id: drawn.world.map_id, definition_revision: drawn.world.definition_revision, overlay_revision: 3, session_turn_index: 3, overlay: browse(drawn.world) });
      if (path.endsWith(`/api/rpg/maps/${drawn.world.map_id}`)) return Response.json({ ok: true, map_id: drawn.world.map_id, definition_revision: drawn.world.definition_revision, definition: drawn.world });
      return new Response('not found', { status: 404 });
    }));

    render(<QueryClientProvider client={createTestQueryClient()}><RpgMapSurface mapId="region:legacy" sessionId="session:test" /></QueryClientProvider>);
    await screen.findByRole('img', { name: /world:generated:atlas interactive map/i });
    const frame = screen.getByRole('region', { name: /Interactive map viewport/ });
    const before = frame.querySelector('[data-map-viewport]')?.getAttribute('transform');
    expect(fireEvent.wheel(frame, { deltaY: -200 })).toBe(false);  // the scroll is the map's: the page keeps still
    await waitFor(() => expect(frame.querySelector('[data-map-viewport]')?.getAttribute('transform')).not.toBe(before));
  });

  it('drags the map from anywhere, a place too, and a drag selects nothing', async () => {
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const path = decodeURIComponent(pathOf(input));
      if (path.endsWith('/map-chain')) return Response.json({ ok: true, session_id: 'session:test', location_id: 'loc:village', chain: [drawn.world.map_id] });
      if (path.endsWith('/overlay')) return Response.json({ ok: true, map_id: drawn.world.map_id, definition_revision: drawn.world.definition_revision, overlay_revision: 3, session_turn_index: 3, overlay: browse(drawn.world) });
      if (path.endsWith(`/api/rpg/maps/${drawn.world.map_id}`)) return Response.json({ ok: true, map_id: drawn.world.map_id, definition_revision: drawn.world.definition_revision, definition: drawn.world });
      return new Response('not found', { status: 404 });
    }));

    render(<QueryClientProvider client={createTestQueryClient()}><RpgMapSurface mapId="region:legacy" sessionId="session:test" /></QueryClientProvider>);
    const place = await screen.findByRole('button', { name: 'The March map object' });
    const frame = screen.getByRole('region', { name: /Interactive map viewport/ });
    vi.spyOn(frame, 'getBoundingClientRect').mockReturnValue({ bottom: 500, height: 500, left: 0, right: 800, top: 0, width: 800, x: 0, y: 0, toJSON: () => ({}) });
    const transform = () => frame.querySelector('[data-map-viewport]')?.getAttribute('transform');
    const before = transform();  // the fitted map: dragging works without zooming in first
    fireEvent.pointerDown(place, { button: 0, clientX: 100, clientY: 100, pointerId: 1 });
    fireEvent.pointerMove(frame, { clientX: 160, clientY: 130, pointerId: 1 });
    fireEvent.pointerUp(frame, { clientX: 160, clientY: 130, pointerId: 1 });
    fireEvent.click(place);
    await waitFor(() => expect(transform()).not.toBe(before));
    expect(screen.queryByRole('region', { name: 'Selected map object' })).not.toBeInTheDocument();

    fireEvent.pointerDown(place, { button: 0, clientX: 100, clientY: 100, pointerId: 2 });
    fireEvent.pointerUp(place, { clientX: 100, clientY: 100, pointerId: 2 });
    fireEvent.click(place);  // a press that stays put is a click
    expect(await screen.findByRole('region', { name: 'Selected map object' })).toBeInTheDocument();
  });

  it('draws a map again when its overlay names a newer definition (its world adopted an atlas)', async () => {
    let definitionReads = 0;
    const newer = { ...drawn.region, definition_revision: 'region-newer' };
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const path = decodeURIComponent(pathOf(input));
      if (path.endsWith('/map-chain')) return Response.json({ ok: true, session_id: 'session:test', location_id: 'loc:village', chain: [drawn.world.map_id, drawn.region.map_id] });
      if (path.endsWith(`/maps/${drawn.region.map_id}/overlay`)) return Response.json({ ok: true, map_id: newer.map_id, definition_revision: newer.definition_revision, overlay_revision: 3, session_turn_index: 3, overlay: browse(newer) });
      if (path.endsWith(`/api/rpg/maps/${drawn.region.map_id}`)) {
        definitionReads += 1;
        const definition = definitionReads === 1 ? drawn.region : newer;
        return Response.json({ ok: true, map_id: definition.map_id, definition_revision: definition.definition_revision, definition });
      }
      return new Response('not found', { status: 404 });
    }));

    render(<QueryClientProvider client={createTestQueryClient()}><RpgMapSurface mapId="region:legacy" sessionId="session:test" /></QueryClientProvider>);
    expect(await screen.findByRole('img', { name: /region:generated:reg:march interactive map/i })).toBeInTheDocument();
    await waitFor(() => expect(definitionReads).toBe(2));
    await waitFor(() => expect(screen.queryByText('Map definition changed')).not.toBeInTheDocument());
  });
  const serveDrawn = (sessions: Record<string, string[]>, requests: string[], options: { overlayRevision?: string } = {}) => {
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const raw = input instanceof Request ? input.url : String(input);
      const path = decodeURIComponent(pathOf(input));
      requests.push(decodeURIComponent(raw));
      const session = Object.keys(sessions).find((id) => raw.includes(encodeURIComponent(id)) || raw.includes(id)) ?? '';
      if (path.endsWith('/map-chain')) return Response.json({ ok: true, session_id: session, location_id: 'loc:village', chain: sessions[session] });
      if (path.includes('interior:generated:')) return Response.json({ detail: { ok: false, error: 'map_not_visited' } }, { status: 403 });
      for (const definition of [drawn.world, drawn.region]) {
        const revision = options.overlayRevision ?? definition.definition_revision;
        if (path.endsWith(`/maps/${definition.map_id}/overlay`)) return Response.json({ ok: true, map_id: definition.map_id, definition_revision: revision, overlay_revision: 3, session_turn_index: 3, overlay: { ...browse(definition), definition_revision: revision } });
        if (path.endsWith(`/api/rpg/maps/${definition.map_id}`)) return Response.json({ ok: true, map_id: definition.map_id, definition_revision: definition.definition_revision, definition });
      }
      return new Response('not found', { status: 404 });
    }));
  };

  it('says a room has not been visited when its map is refused', async () => {
    serveDrawn({ 'session:test': [drawn.world.map_id, drawn.region.map_id, 'interior:generated:loc:tavern'] }, []);
    render(<QueryClientProvider client={createTestQueryClient()}><RpgMapSurface mapId="region:legacy" sessionId="session:test" /></QueryClientProvider>);
    expect(await screen.findByText('Not been inside yet')).toBeInTheDocument();
    expect(screen.queryByText('Map definition unavailable')).not.toBeInTheDocument();
  });

  it('does not keep fetching a definition when its overlay keeps naming another', async () => {
    const requests: string[] = [];
    serveDrawn({ 'session:test': [drawn.world.map_id, drawn.region.map_id] }, requests, { overlayRevision: 'elsewhere' });
    render(<QueryClientProvider client={createTestQueryClient()}><RpgMapSurface mapId="region:legacy" sessionId="session:test" /></QueryClientProvider>);
    expect(await screen.findByText('Map definition changed')).toBeInTheDocument();
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(requests.filter((request) => request.includes(`/api/rpg/maps/${drawn.region.map_id}?`)).length).toBeLessThanOrEqual(2);
  });

  it('opens another campaign at its own map, never at the previous one', async () => {
    const requests: string[] = [];
    serveDrawn({ 'session:a': [drawn.world.map_id, drawn.region.map_id], 'session:b': [drawn.world.map_id] }, requests);
    const client = createTestQueryClient();
    const view = render(<QueryClientProvider client={client}><RpgMapSurface mapId="region:legacy" sessionId="session:a" /></QueryClientProvider>);
    expect(await screen.findByRole('img', { name: /region:generated:reg:march interactive map/i })).toBeInTheDocument();
    view.rerender(<QueryClientProvider client={client}><RpgMapSurface mapId="region:legacy" sessionId="session:b" /></QueryClientProvider>);
    expect(await screen.findByRole('img', { name: /world:generated:atlas interactive map/i })).toBeInTheDocument();
    expect(requests.some((request) => request.includes('session:b') && request.includes(drawn.region.map_id))).toBe(false);
  });
});
