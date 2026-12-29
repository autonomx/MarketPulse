import { fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { RpgMapDefinition } from './api/rpgMapClient';
import drawnFixture from './mapArt/drawnMaps.fixture.json';
import { RpgMapThumbnail } from './RpgMapThumbnail';
import { renderWithProviders } from '../../test/renderWithProviders';

const drawn = drawnFixture as unknown as Record<'interior' | 'region' | 'world', RpgMapDefinition>;
const room = drawn.interior;

function overlay(map: RpgMapDefinition) {
  return {
    map_id: map.map_id, session_id: 'session:test', definition_revision: map.definition_revision, overlay_revision: 3,
    session_turn_index: 3, availability: 'ready', unavailable_reason: '', current_location_id: 'loc:here',
    discovered_object_ids: map.objects.map((item) => item.id), visible_object_ids: map.objects.map((item) => item.id),
    object_states: [], fog_polygons: [], routes: [], capabilities: [], environment: {},
    markers: [{ id: 'marker:player', kind: 'player', x: 200, y: 200, object_id: null, label: 'You' },
      { id: 'marker:npc:npc:mara', kind: 'npc', x: 500, y: 300, object_id: null, label: 'Mara' }],
  };
}

function serve(chain: string[] | null, map: RpgMapDefinition = room) {
  const fetch = vi.fn(async (input: RequestInfo | URL) => {
    const path = new URL(typeof input === 'string' ? input : input.toString(), 'http://localhost').pathname;
    if (path.endsWith('/map-chain')) {
      return chain ? Response.json({ ok: true, session_id: 'session:test', location_id: 'loc:here', chain }) : new Response('no', { status: 404 });
    }
    if (path.endsWith('/overlay')) return Response.json({ ok: true, map_id: map.map_id, definition_revision: map.definition_revision, overlay_revision: 3, session_turn_index: 3, overlay: overlay(map) });
    if (path.includes('/api/rpg/maps/')) return Response.json({ ok: true, map_id: map.map_id, definition_revision: map.definition_revision, definition: map });
    return new Response('not found', { status: 404 });
  });
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

afterEach(() => vi.unstubAllGlobals());

describe('RpgMapThumbnail', () => {
  it('draws the map of where the hero stands, with their marker and the people here', async () => {
    serve([drawn.world.map_id, drawn.region.map_id, room.map_id]);
    const card = (revision: number) => <RpgMapThumbnail fallback={<span>Map ready</span>} place="The Rust Club" revision={revision} sessionId="session:test" />;
    const view = renderWithProviders(card(1));
    const map = await screen.findByRole('img', { name: 'Map of The Rust Club' });
    expect(map).toHaveAttribute('data-map-id', room.map_id);
    expect(screen.getByTestId('rpg-map-thumbnail-hero')).toBeInTheDocument();
    const people = screen.getByTestId('rpg-map-thumbnail-people').querySelectorAll('circle');
    expect([...people].map((dot) => [dot.getAttribute('cx'), dot.getAttribute('cy'), dot.textContent])).toEqual([['500', '300', 'Mara']]);
    expect(screen.queryByText('Map ready')).not.toBeInTheDocument();
    view.rerender(card(2));  // a turn: the map is asked for again, and stays drawn meanwhile
    expect(screen.getByRole('img', { name: 'Map of The Rust Club' })).toBeInTheDocument();
    expect(screen.queryByText('Map ready')).not.toBeInTheDocument();
  });

  it('gives each drawing of a map its own clip, so another on the page never cuts it off', async () => {
    serve([drawn.world.map_id], drawn.world);
    const one = renderWithProviders(<RpgMapThumbnail fallback={null} place="A" revision={1} sessionId="session:test" />);
    const two = renderWithProviders(<RpgMapThumbnail fallback={null} place="B" revision={1} sessionId="session:test" />);
    await screen.findByRole('img', { name: 'Map of A' });
    await screen.findByRole('img', { name: 'Map of B' });
    const ids = [one, two].map((view) => view.container.querySelector('clipPath')?.id);
    expect(ids[0]).toBeTruthy();
    expect(ids[0]).not.toEqual(ids[1]);
  });

  it('never keeps the map of another campaign when the campaign changes', async () => {
    const fetch = serve([room.map_id]);
    const card = (sessionId: string) => <RpgMapThumbnail fallback={<span>Map ready</span>} place="Here" revision={1} sessionId={sessionId} />;
    const view = renderWithProviders(card('session:test'));
    await screen.findByRole('img', { name: 'Map of Here' });
    fetch.mockImplementation(async () => new Response('no', { status: 404 }));  // the next campaign has no drawn maps
    view.rerender(card('session:other'));
    expect(await screen.findByText('Map ready')).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: /Map of/ })).not.toBeInTheDocument();
  });

  it('never shows the last map under a new place when the new map cannot be read', async () => {
    const fetch = serve([room.map_id]);
    const card = (place: string, revision: number) => <RpgMapThumbnail fallback={<span>Map ready</span>} place={place} revision={revision} sessionId="session:test" />;
    const view = renderWithProviders(card('Here', 1));
    await screen.findByRole('img', { name: 'Map of Here' });
    fetch.mockImplementation(async (input: RequestInfo | URL) => {
      const path = new URL(typeof input === 'string' ? input : input.toString(), 'http://localhost').pathname;
      if (path.endsWith('/map-chain')) return Response.json({ ok: true, session_id: 'session:test', location_id: 'loc:next', chain: ['interior:generated:next'] });
      return new Response('no', { status: 403 });
    });
    view.rerender(card('Next door', 2));
    expect(await screen.findByText('Map ready')).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: /Map of/ })).not.toBeInTheDocument();
  });

  it('draws the map one level above where the hero stands, its places named under the pointer', async () => {
    serve([drawn.world.map_id, drawn.region.map_id, room.map_id], drawn.region);
    renderWithProviders(<RpgMapThumbnail fallback={<span>Map ready</span>} levelsUp={1} place="The Rust Club" revision={1} sessionId="session:test" />);
    const map = await screen.findByRole('img', { name: 'Map of the area around The Rust Club' });
    expect(map).toHaveAttribute('data-map-id', drawn.region.map_id);
    const place = screen.getByTestId('rpg-map-thumbnail-places').querySelector('polygon')!;
    fireEvent.pointerEnter(place);
    expect(screen.getByRole('status')).toHaveTextContent(place.textContent!);
  });

  it('keeps the card as it was when there is no map above where the hero stands', async () => {
    const fetch = serve([room.map_id]);
    renderWithProviders(<RpgMapThumbnail fallback={<span>Map ready</span>} levelsUp={1} place="The Rust Club" revision={1} sessionId="session:test" />);
    expect(await screen.findByText('Map ready')).toBeInTheDocument();
    await vi.waitFor(() => expect(fetch).toHaveBeenCalled());
    expect(screen.queryByRole('img', { name: /Map of/ })).not.toBeInTheDocument();
  });

  it('keeps the card as it was for a campaign without drawn maps', async () => {
    const fetch = serve(null);
    renderWithProviders(<RpgMapThumbnail fallback={<span>Map ready</span>} place="Somewhere" revision={1} sessionId="session:test" />);
    expect(await screen.findByText('Map ready')).toBeInTheDocument();
    await vi.waitFor(() => expect(fetch).toHaveBeenCalled());
    expect(screen.queryByRole('img', { name: /Map of/ })).not.toBeInTheDocument();
  });
});
