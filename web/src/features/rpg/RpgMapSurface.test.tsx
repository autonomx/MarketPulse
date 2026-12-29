import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RpgMapSurface } from './RpgMapSurface';
import { getRpgTurnUiEntries, resetRpgTurnUiStoreForTests } from './rpgTurnUiStore';
import { createTestQueryClient } from '../../test/renderWithProviders';

const polygon = { kind: 'polygon' as const, points: [[-110, -90], [110, -90], [110, 20], [-110, 20]] as [number, number][] };
const definition = {
  schema_version: 1,
  map_id: 'settlement:frost_haven',
  level: 'settlement',
  definition_revision: 'sha256:abc123',
  seed: 1,
  parent_map_id: 'region:northern_pass',
  bounds: { x: 0, y: 0, width: 1000, height: 600 },
  background: null,
  objects: [{
    id: 'building:inn', kind: 'building', x: 300, y: 420, anchor: 'bottom_center' as const,
    location_id: 'rusty_flagon_tavern', label: 'The Frosted Flagon', description: 'A warm inn.', tags: ['inn'],
    render_order: { layer: 'structures' as const, sort_y: 420, offset: 0 },
    sprite: { asset_id: 'asset:inn', width: 220, height: 180 }, footprint: polygon, hitbox: polygon, child_map_id: null,
  }],
  route_geometry: [{ route_id: 'route:frost_haven:inn_market', points: [[300, 420], [500, 360], [760, 330]] as [number, number][], style: 'street' }],
  labels: [{ id: 'label:frost_haven', text: 'FROST HAVEN', x: 500, y: 120, priority: 100 }],
};

function overlay(availability: 'ready' | 'unavailable' = 'ready') {
  return {
    map_id: definition.map_id,
    session_id: 'session:test',
    definition_revision: definition.definition_revision,
    overlay_revision: 2,
    session_turn_index: 5,
    availability,
    unavailable_reason: availability === 'ready' ? '' : 'current_location_unavailable',
    current_location_id: availability === 'ready' ? 'rusty_flagon_tavern' : null,
    discovered_object_ids: ['building:inn'],
    visible_object_ids: ['building:inn'],
    object_states: [{ object_id: 'building:inn', discovered: true, visible: true, status: 'occupied', presentation_hint: 'The common room is occupied.' }],
    fog_polygons: [{ id: 'fog:north', points: [[500, 0], [1000, 0], [1000, 300], [500, 300]] as [number, number][] }],
    routes: [{ route_id: 'route:frost_haven:inn_market', status: 'open', known: true, safe: true, reason: '' }],
    markers: availability === 'ready' ? [
      { id: 'marker:player', kind: 'player', x: 300, y: 420, object_id: 'building:inn', label: 'You' },
      { id: 'marker:quest:shipment', kind: 'quest', x: 760, y: 330, object_id: null, label: 'Missing shipment' },
    ] : [],
    capabilities: [{ type: 'inspect', enabled: true, target_object_id: 'building:inn', target_location_id: 'rusty_flagon_tavern', route_id: null, disabled_reason: '' }],
    environment: { weather: 'Snow', light: 'Moonlight', visibility: 'Low' },
  };
}

function renderMap() {
  const client = createTestQueryClient();
  return render(<QueryClientProvider client={client}><RpgMapSurface mapId={definition.map_id} sessionId="session:test" /></QueryClientProvider>);
}

function installDrawnFetch(artStyle: string) {
  const drawn = { ...definition, art_style: artStyle, parent_map_id: null };
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const path = requestPath(input);
    if (path.includes('/api/rpg/maps/')) return Response.json({ ok: true, map_id: drawn.map_id, definition_revision: drawn.definition_revision, definition: drawn });
    if (path.includes('/overlay')) return Response.json({ ok: true, map_id: drawn.map_id, definition_revision: drawn.definition_revision, overlay_revision: 2, session_turn_index: 5, overlay: overlay() });
    return new Response('not found', { status: 404 });
  }));
}

function requestPath(input: RequestInfo | URL): string {
  return typeof input === 'string' ? new URL(input, 'http://localhost').pathname : new URL(input.toString()).pathname;
}

function installFetch(availability: 'ready' | 'unavailable' = 'ready') {
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const path = requestPath(input);
    if (path.includes('/api/rpg/maps/')) return Response.json({ ok: true, map_id: definition.map_id, definition_revision: definition.definition_revision, definition });
    if (path.includes('/overlay')) return Response.json({ ok: true, map_id: definition.map_id, definition_revision: definition.definition_revision, overlay_revision: 2, session_turn_index: 5, overlay: overlay(availability) });
    return new Response('not found', { status: 404 });
  }));
}

afterEach(() => vi.unstubAllGlobals());

describe('RpgMapSurface', () => {
  it('renders objects, dynamic state, fog, environment, routes, labels, and markers', async () => {
    installFetch();
    const view = renderMap();
    expect(await screen.findByRole('img', { name: /interactive map/i })).toBeInTheDocument();
    const object = view.container.querySelector('[data-map-object-id="building:inn"]');
    expect(object).toHaveAttribute('data-map-object-status', 'occupied');
    expect(view.container.querySelector('[data-map-fog-id="fog:north"]')).toHaveAttribute('points', '500,0 1000,0 1000,300 500,300');
    expect(view.container.querySelector('[data-map-environment-weather="snow"]')).toHaveAttribute('data-map-environment-light', 'moonlight');
    expect(view.container.querySelector('[data-map-route-id="route:frost_haven:inn_market"]')).toHaveAttribute('points', '300,420 500,360 760,330');
    expect(view.container.querySelector('[data-map-label-id="label:frost_haven"]')).toHaveTextContent('FROST HAVEN');
    expect(view.container.querySelector('[data-map-marker-kind="player"]')).toBeInTheDocument();
  });

  it('draws a line between its stops and sends the means picked for a journey', async () => {
    const harbour = {
      ...definition.objects[0], id: 'building:harbour', x: 760, y: 330, location_id: 'harbour', label: 'The Harbour',
      description: 'Ferries leave here.', tags: [],
    };
    const drawn = { ...definition, objects: [...definition.objects, harbour] };
    const lined = {
      ...overlay(),
      discovered_object_ids: ['building:inn', 'building:harbour'],
      visible_object_ids: ['building:inn', 'building:harbour'],
      capabilities: [{ type: 'travel', enabled: true, target_object_id: 'building:harbour', target_location_id: 'harbour', route_id: null, disabled_reason: '' }],
      lines: [{ id: 'ferry', name: 'The ferry', role: 'ferry', way: 'water', stops: ['rusty_flagon_tavern', 'harbour', 'nowhere'] }],
    };
    const posted: Record<string, unknown>[] = [];
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = requestPath(input);
      if (path.includes('/api/rpg/maps/')) return Response.json({ ok: true, map_id: drawn.map_id, definition_revision: drawn.definition_revision, definition: drawn });
      if (path.includes('/overlay')) return Response.json({ ok: true, map_id: drawn.map_id, definition_revision: drawn.definition_revision, overlay_revision: 2, session_turn_index: 5, overlay: lined });
      if (path.includes('/travel-means/')) {
        return Response.json({ ok: true, session_id: 'session:test', location_id: 'harbour', means: [
          { label: 'Walk to The Harbour (about 2 hours)', means: 'walk', ride_id: '', ride_act: '', line_id: '', trip_act: '' },
          { label: 'Take The ferry to The Harbour (leaves 8:00, 3 copper)', means: 'line', ride_id: '', ride_act: '', line_id: 'ferry', trip_act: 'board' },
        ] });
      }
      if (path.includes('/map-actions')) {
        const body = init?.body ?? (input instanceof Request ? await input.clone().text() : '');
        posted.push(JSON.parse(String(body)) as Record<string, unknown>);
        return new Response(JSON.stringify({ detail: { error: 'map_travel_refused', detail: 'stopped here' } }), { status: 409 });
      }
      return new Response('not found', { status: 404 });
    }));
    const view = renderMap();
    await screen.findByRole('img', { name: /interactive map/i });
    // Drawn through the stops this map shows; the one it does not show is passed by.
    expect(view.container.querySelector('[data-map-line-id="ferry"]')).toHaveAttribute('points', '300,420 760,330');
    expect(view.container.querySelector('[data-map-line-id="ferry"]')).toHaveClass('rpg-map-line-way-water');
    fireEvent.click(await screen.findByRole('button', { name: 'The Harbour map object' }));
    fireEvent.click(await screen.findByRole('button', { name: /Take The ferry to The Harbour/ }));
    await waitFor(() => expect(posted).toHaveLength(1));
    expect(posted[0]).toMatchObject({ action: 'travel', target_object_id: 'building:harbour', means: 'line', line_id: 'ferry', trip_act: 'board' });
    expect(posted[0]).not.toHaveProperty('ride_id');
  });

  it('says in the story what a journey off the map changed of the hero’s character', async () => {
    resetRpgTurnUiStoreForTests();
    const ways = { ...overlay(), capabilities: [{ type: 'travel', enabled: true, target_object_id: 'building:inn', target_location_id: 'rusty_flagon_tavern', route_id: null, disabled_reason: '' }] };
    const read = { ok: true, map_id: definition.map_id, definition_revision: definition.definition_revision, overlay_revision: 2, session_turn_index: 5, overlay: ways };
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const path = requestPath(input);
      if (path.includes('/api/rpg/maps/')) return Response.json({ ok: true, map_id: definition.map_id, definition_revision: definition.definition_revision, definition });
      if (path.includes('/overlay')) return Response.json(read);
      if (path.includes('/travel-means/')) {
        return Response.json({ ok: true, session_id: 'session:test', location_id: 'rusty_flagon_tavern', means: [
          { label: 'Walk to The Frosted Flagon', means: 'walk', ride_id: '', ride_act: '', line_id: '', trip_act: '' },
        ] });
      }
      if (path.includes('/map-actions')) return Response.json({ ...read, session: {}, game: {}, your_character: { line: 'Your character: Shifty.' } });
      return new Response('not found', { status: 404 });
    }));
    renderMap();
    fireEvent.click(await screen.findByRole('button', { name: 'The Frosted Flagon map object' }));
    fireEvent.click(await screen.findByRole('button', { name: /travel|walk to/i }));
    await waitFor(() => expect(getRpgTurnUiEntries('session:test').map((entry) => entry.text)).toEqual(['Your character: Shifty.']));
  });

  it('toggles presentation layers without mutating map data', async () => {
    installFetch();
    const view = renderMap();
    await screen.findByRole('img', { name: /interactive map/i });
    fireEvent.click(screen.getByRole('checkbox', { name: 'fog' }));
    expect(view.container.querySelector('[data-map-layer="fog"]')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('checkbox', { name: 'routes' }));
    expect(view.container.querySelector('[data-map-layer="routes"]')).not.toBeInTheDocument();
    expect(view.container.querySelector('[data-map-object-id="building:inn"]')).toBeInTheDocument();
  });

  it('shows dynamic presentation details for hover and selection', async () => {
    installFetch();
    renderMap();
    const object = await screen.findByRole('button', { name: 'The Frosted Flagon map object' });
    fireEvent.mouseEnter(object);
    expect(screen.getByRole('tooltip')).toHaveTextContent('The common room is occupied.');
    fireEvent.click(object);
    expect(screen.getByRole('region', { name: 'Selected map object' })).toHaveTextContent('occupied');
    expect(screen.getByText('inspect')).toBeInTheDocument();
  });

  it('shows what the player knows of a person when their marker is hovered or focused', async () => {
    const people = [
      { id: 'marker:npc:npc:brindle', kind: 'npc', x: 500, y: 300, object_id: null, label: 'Brindle Gearwing' },
      { id: 'marker:npc:npc:stranger', kind: 'npc', x: 600, y: 300, object_id: null, label: 'Tamsin Rho' },
      { id: 'marker:crowd:0', kind: 'crowd', x: 650, y: 300, object_id: null, label: '' },
    ];
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const path = requestPath(input);
      if (path.includes('/api/rpg/maps/')) return Response.json({ ok: true, map_id: definition.map_id, definition_revision: definition.definition_revision, definition });
      if (path.includes('/overlay')) {
        return Response.json({ ok: true, map_id: definition.map_id, definition_revision: definition.definition_revision, overlay_revision: 2, session_turn_index: 5, overlay: { ...overlay(), markers: people } });
      }
      if (path.endsWith('/lore')) {
        return Response.json({ categories: [], dossiers: { locations: [], factions: [], characters: [
          { id: 'npc:brindle', kind: 'npc', name: 'Brindle Gearwing', status: 'known', role: 'Tinker', appearance: 'Soot to the elbows.', personality: 'Talks to her tools.' },
        ] } });
      }
      return new Response('not found', { status: 404 });
    }));
    const view = renderMap();
    const brindle = await screen.findByRole('img', { name: 'Brindle Gearwing npc marker' });
    await waitFor(() => {
      fireEvent.mouseEnter(brindle);
      expect(screen.getByRole('tooltip')).toHaveTextContent('Soot to the elbows.');
    expect(screen.getByRole('tooltip')).not.toHaveTextContent('Talks to her tools.');
    });
    expect(screen.getByRole('tooltip')).toHaveTextContent('Tinker');
    expect(brindle).toHaveAttribute('aria-describedby', screen.getByRole('tooltip').id);
    fireEvent.mouseLeave(brindle);
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
    // Someone the lore does not know yet: their name only, never a guess.
    fireEvent.focus(screen.getByRole('img', { name: 'Tamsin Rho npc marker' }));
    expect(screen.getByRole('tooltip')).toHaveTextContent('You have not learned much about them yet.');
    // The crowd's figures are never named or described.
    expect(view.container.querySelector('[data-map-marker-kind="crowd"]')).not.toHaveAttribute('tabindex');
  });

  it('marks a place the hero may not walk into with a padlock that says why', async () => {
    const shut = [{ id: 'marker:shut:obj:home', kind: 'shut', x: 500, y: 300, object_id: null, label: 'Private, locked' }];
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const path = requestPath(input);
      if (path.includes('/api/rpg/maps/')) return Response.json({ ok: true, map_id: definition.map_id, definition_revision: definition.definition_revision, definition });
      if (path.includes('/overlay')) {
        return Response.json({ ok: true, map_id: definition.map_id, definition_revision: definition.definition_revision, overlay_revision: 2, session_turn_index: 5, overlay: { ...overlay(), markers: shut } });
      }
      return new Response('not found', { status: 404 });
    }));
    const view = renderMap();
    await screen.findByRole('img', { name: 'Private, locked shut marker' });
    const marker = view.container.querySelector('[data-map-marker-kind="shut"]');
    expect(marker?.querySelector('rect')).toBeInTheDocument();
    expect(marker?.querySelector('.rpg-map-marker-shut-shackle')).toBeInTheDocument();
  });

  it('marks a building the hero knows is not whole, in words the mark carries', async () => {
    const burnt = [{ id: 'marker:damaged:obj:smithy', kind: 'damaged', x: 500, y: 300, object_id: null, label: 'In ruins' }];
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const path = requestPath(input);
      if (path.includes('/api/rpg/maps/')) return Response.json({ ok: true, map_id: definition.map_id, definition_revision: definition.definition_revision, definition });
      if (path.includes('/overlay')) {
        return Response.json({ ok: true, map_id: definition.map_id, definition_revision: definition.definition_revision, overlay_revision: 2, session_turn_index: 5, overlay: { ...overlay(), markers: burnt } });
      }
      return new Response('not found', { status: 404 });
    }));
    const view = renderMap();
    await screen.findByRole('img', { name: 'In ruins damaged marker' });
    expect(view.container.querySelector('.rpg-map-marker-damaged-crack')).toBeInTheDocument();
  });

  it('shows a map without an art style over its parchment, undrawn', async () => {
    installFetch();
    const view = renderMap();
    await screen.findByRole('img', { name: /interactive map/i });
    expect(view.container.querySelector('[data-map-layer="map-art"]')).not.toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: /drawn map/i })).not.toBeInTheDocument();
  });

  it('draws a settlement in code in its world art style, keeping its objects selectable and its markers', async () => {
    installDrawnFetch('village');
    const village = renderMap();
    await screen.findByRole('img', { name: /interactive map/i });
    expect(village.container.querySelector('[data-map-art-pack="village"]')).toBeInTheDocument();
    expect(village.container.querySelector('[data-village-building="inn"]')).toBeInTheDocument();
    village.unmount();
    installDrawnFetch('cyber');
    const view = renderMap();
    await screen.findByRole('img', { name: /interactive map/i });
    expect(view.container.querySelector('[data-map-art-pack="cyber"]')).toBeInTheDocument();
    expect(view.container.querySelector('[data-cyber-building="inn"]')).toBeInTheDocument();
    expect(view.container.querySelector('.rpg-map-canvas')).toHaveClass('rpg-map-canvas-illustrated', 'rpg-map-canvas-pack-cyber');
    expect(view.container.querySelector('[data-map-marker-kind="player"]')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'The Frosted Flagon map object' }));
    expect(screen.getByRole('region', { name: 'Selected map object' })).toHaveTextContent('occupied');
  });

  it('renders a truthful unavailable state without a player marker', async () => {
    installFetch('unavailable');
    const view = renderMap();
    expect(await screen.findByText('Live position unavailable')).toBeInTheDocument();
    await waitFor(() => expect(view.container.querySelector('[data-map-marker-kind="player"]')).not.toBeInTheDocument());
  });
});
