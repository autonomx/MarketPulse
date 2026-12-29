import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTestQueryClient } from '../../test/renderWithProviders';
import type { RpgMapDefinition } from './api/rpgMapClient';
import fixture from './mapArt/drawnMaps.fixture.json';
import { RpgWorldDrawnMaps } from './RpgWorldDrawnMaps';

const maps = fixture as unknown as Record<'interior' | 'region' | 'world', RpgMapDefinition>;
const BASE = '/api/rpg/worlds/world%3Atest/map-atlas';
const ATLAS = { art_style: 'village', places: [], regions: [{ id: 'reg:march', position: 'west', terrain: 'plain' }], sea: 'west' };

const SCENERY = { failed: false, grounds: {}, ok: true, places: {}, state: 'none' };
const MUSIC = { bytes: 0, can_choose: false, can_make: false, cues: [], limits: { bytes: 1, of_a_cue: 3, pieces: 16, seconds: 240 }, ok: true, reason: '' };

interface Call { method: string; url: string }

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' }, status });
}

function serve(initial: Record<string, unknown>, proposeStatus = 200) {
  const calls: Call[] = [];
  let state: Record<string, unknown> = { adopted: null, derived: ATLAS, ok: true, proposal: null, world_id: 'world:test', ...initial };
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : String(input), 'http://localhost');
    const method = input instanceof Request ? input.method : init?.method ?? 'GET';
    calls.push({ method, url: `${url.pathname}${url.search}` });
    if (url.pathname.startsWith(`${BASE}/maps/`)) {
      const mapId = decodeURIComponent(url.pathname.slice(`${BASE}/maps/`.length));
      const definition = Object.values(maps).find((item) => item.map_id === mapId);
      if (!definition) return json({ detail: { error: 'map_definition_not_found' } }, 404);
      return json({ definition, definition_revision: definition.definition_revision, map_id: mapId, ok: true });
    }
    if (url.pathname === `${BASE}/proposal`) {
      if (proposeStatus !== 200) return json({ detail: { error: 'map_atlas_model_unavailable' } }, proposeStatus);
      state = { ...state, corrections: 2, proposal: { atlas: ATLAS, findings: ['art_style', 'unknown_place:loc:x'] } };
    } else if (url.pathname === `${BASE}/adopt`) {
      state = { ...state, adopted: ATLAS, corrections: undefined, proposal: null };
    } else if (url.pathname === `${BASE}/discard`) {
      state = { ...state, corrections: undefined, proposal: null };
    } else if (url.pathname.endsWith('/music')) {
      return json(MUSIC);
    } else if (url.pathname.endsWith('/scenery')) {
      return json(SCENERY);
    } else if (url.pathname !== BASE) {
      return json({ detail: 'not found' }, 404);
    }
    return json(state);
  }));
  return calls;
}

/** A world whose March opens the tavern's inside, designed as ``design`` says; a redesign starts redesigning it. */
function serveDesign(initial: string) {
  const calls: Array<Call & { body: unknown }> = [];
  let design = initial;
  const world = { ...maps.world, objects: maps.world.objects.map((item) => (
    item.child_map_id === 'region:generated:reg:march' ? { ...item, child_map_id: maps.interior.map_id } : item)) };
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : null;
    const url = new URL(request ? request.url : String(input), 'http://localhost');
    const method = request ? request.method : init?.method ?? 'GET';
    const text = request ? await request.text() : String(init?.body ?? '');
    calls.push({ body: text ? JSON.parse(text) : null, method, url: `${url.pathname}${url.search}` });
    const interior = `${BASE}/maps/${encodeURIComponent(maps.interior.map_id)}`;
    if (url.pathname === `${interior}/interior-design/redesign`) {
      design = 'redesigning';
      return json({ design, location_id: 'loc:tavern', map_id: maps.interior.map_id, ok: true, world_id: 'world:test' });
    }
    if (url.pathname === interior) {
      const definition = { ...maps.interior, design };
      return json({ definition, definition_revision: design, map_id: definition.map_id, ok: true });
    }
    if (url.pathname.endsWith('/scenery')) return json(SCENERY);
    if (url.pathname.endsWith('/music')) return json(MUSIC);
    if (url.pathname.startsWith(`${BASE}/maps/`)) return json({ definition: world, definition_revision: 'w', map_id: world.map_id, ok: true });
    return json({ adopted: null, derived: ATLAS, ok: true, proposal: null, world_id: 'world:test' });
  }));
  return calls;
}

function renderMaps() {
  return render(<QueryClientProvider client={createTestQueryClient()}><RpgWorldDrawnMaps worldId="world:test" /></QueryClientProvider>);
}

describe('RpgWorldDrawnMaps', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('shows the world as its campaigns would draw it and opens a region from it', async () => {
    const calls = serve({});
    renderMaps();
    expect(await screen.findByText(/follow the plan read from the lore/)).toBeInTheDocument();
    expect(await screen.findByRole('img', { name: /world:generated:atlas interactive map/i })).toBeInTheDocument();
    expect(calls.some((call) => call.url.includes('/maps/world%3Agenerated%3Aatlas?which=adopted'))).toBe(true);

    fireEvent.click(await screen.findByRole('button', { name: 'The March map object' }));
    expect(await screen.findByRole('img', { name: /region:generated:reg:march interactive map/i })).toBeInTheDocument();
    const trail = screen.getByRole('navigation', { name: 'Preview map trail' });
    expect(within(trail).getByText('The March')).toHaveAttribute('aria-current', 'page');
    fireEvent.click(within(trail).getByRole('button', { name: 'World' }));
    expect(await screen.findByRole('img', { name: /world:generated:atlas interactive map/i })).toBeInTheDocument();
  });

  it('generates a proposal, previews it with its corrections, and adopts it', async () => {
    const calls = serve({});
    renderMaps();
    await screen.findByText(/follow the plan read from the lore/);
    fireEvent.click(screen.getByRole('button', { name: 'Generate maps from the lore' }));
    expect(await screen.findByText(/2 detail\(s\) were corrected/)).toBeInTheDocument();
    expect(screen.getByText('Corrected to fit the world (2)')).toBeInTheDocument();
    await waitFor(() => expect(calls.some((call) => call.url.endsWith('?which=proposal'))).toBe(true));

    fireEvent.click(screen.getByRole('button', { name: 'Adopt these maps' }));
    expect(await screen.findByText(/drawn from the adopted atlas/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Adopt these maps' })).not.toBeInTheDocument();
    expect(calls.filter((call) => call.method === 'POST').map((call) => call.url)).toEqual([`${BASE}/proposal`, `${BASE}/adopt`]);
  });

  it('says when there is no model to ask or the last attempt failed', async () => {
    serve({ proposal: { atlas: null, error: 'no_route', findings: [] } }, 503);
    renderMaps();
    expect(await screen.findByText(/did not finish \(no_route\)/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Generate maps from the lore' }));
    expect(await screen.findByText(/No model is set up for World Forge/)).toBeInTheDocument();
  });

  it('says when World Forge is still drawing the maps', async () => {
    serve({ proposal: { atlas: null, findings: [], pending: true } });
    renderMaps();
    expect(await screen.findByText(/World Forge is drawing the maps from the lore/)).toBeInTheDocument();
  });

  it('says a building is being designed the first time it is opened', async () => {
    serveDesign('pending');
    renderMaps();
    fireEvent.click(await screen.findByRole('button', { name: 'The March map object' }));
    expect(await screen.findByText(/Designing this place from its description/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Redesign…' })).toBeNull();
  });

  it('lets the author redesign a building for the world’s campaigns', async () => {
    const calls = serveDesign('designed');
    renderMaps();
    fireEvent.click(await screen.findByRole('button', { name: 'The March map object' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Redesign…' }));
    expect(screen.getByText(/Every campaign of this world draws the new design/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('What should change? (optional)'), { target: { value: 'A salt altar' } });
    fireEvent.click(screen.getByRole('button', { name: 'Redesign' }));
    expect(await screen.findByText(/the current design stays until the new one is ready/)).toBeInTheDocument();
    const posted = calls.filter((call) => call.method === 'POST');
    expect(posted).toEqual([{
      body: { instructions: 'A salt altar' }, method: 'POST',
      url: `${BASE}/maps/${encodeURIComponent(maps.interior.map_id)}/interior-design/redesign?which=adopted`,
    }]);
  });

  it('discards a waiting proposal', async () => {
    const calls = serve({ proposal: { atlas: ATLAS, findings: [] } });
    renderMaps();
    fireEvent.click(await screen.findByRole('button', { name: 'Discard' }));
    expect(await screen.findByText('The proposal was discarded.')).toBeInTheDocument();
    expect(calls.some((call) => call.method === 'POST' && call.url === `${BASE}/discard`)).toBe(true);
  });
});
