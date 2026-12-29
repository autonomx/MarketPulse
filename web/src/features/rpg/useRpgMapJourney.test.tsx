import { act, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../../test/renderWithProviders';
import type { RpgMapDefinition } from './api/rpgMapClient';
import { rpgTacticalGridClient } from './api/rpgTacticalGridClient';
import drawnFixture from './mapArt/drawnMaps.fixture.json';
import { RpgMapThumbnail } from './RpgMapThumbnail';
import { useRpgMapJourney } from './useRpgMapJourney';

const drawn = drawnFixture as unknown as Record<'interior' | 'region' | 'world', RpgMapDefinition>;
const { interior: room, region, world } = drawn;
const GROVE = { x: 4697, y: 1410 };
const VILLAGE = { x: 6260, y: 4222 };

/** Where the server says the hero is: read when a map or the chain is asked for. */
let now = { chain: [] as string[], spot: GROVE, turn: 1 };
let refused = '';
const goings: { onfinish?: () => void; playState: string }[] = [];
const animate = vi.fn<(frames: { translate: string }[], options: { duration: number }) => object>(() => {
  const going = { cancel: vi.fn(), playState: 'running' };
  goings.push(going);
  return going;
});

beforeEach(() => {
  now = { chain: [world.map_id, region.map_id, room.map_id], spot: GROVE, turn: 1 };
  refused = '';
  goings.length = 0;
  animate.mockClear();
  Object.defineProperty(Element.prototype, 'animate', { configurable: true, value: animate });
  vi.spyOn(rpgTacticalGridClient, 'observe').mockRejectedValue(new Error('no grid'));
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const path = decodeURIComponent(new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url, 'http://localhost').pathname);
    if (path.endsWith('/map-chain')) {
      const points = [{ map_id: world.map_id, x: 7000 + now.spot.x / 10, y: 4000 + now.spot.y / 10 }, { map_id: region.map_id, ...now.spot }];
      return Response.json({ ok: true, session_id: 's', location_id: 'loc', chain: now.chain, turn: now.turn, points });
    }
    const map = Object.values(drawn).find((one) => path.includes(one.map_id));
    if (!map || path.includes(refused || '\n')) return new Response('no', { status: 404 });
    const about = { ok: true, map_id: map.map_id, definition_revision: map.definition_revision };
    if (!path.endsWith('/overlay')) return Response.json({ ...about, definition: map });
    return Response.json({ ...about, overlay_revision: now.turn, session_turn_index: now.turn, overlay: {
      ...about, availability: 'ready', capabilities: [], current_location_id: 'loc', discovered_object_ids: [], environment: {},
      fog_polygons: [], markers: [{ id: 'marker:player', kind: 'player', label: 'You', object_id: null, ...now.spot }], object_states: [],
      overlay_revision: now.turn, routes: map.route_geometry.map((road) => ({ route_id: road.route_id, known: true })), session_id: 's',
      session_turn_index: now.turn, unavailable_reason: '', visible_object_ids: map.objects.map((item) => item.id),
    } });
  }));
});
afterEach(() => {
  Reflect.deleteProperty(Element.prototype, 'animate');
  document.documentElement.classList.remove('omnix-reduce-motion');
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function Card({ grid = '', name, revision, skip = false }: { grid?: string; name: string; revision: number; skip?: boolean }) {
  const { journey, leaving, place, revision: shown } = useRpgMapJourney({ place: { mapInstanceId: grid, playerActorId: 'player:s' }, revision, sessionId: 's', skip });
  return place.mapInstanceId && !journey ? <p>{`grid ${place.mapInstanceId}${leaving ? ' (left)' : ''}`}</p>
    : <RpgMapThumbnail fallback={<p>no map</p>} journey={journey} place={name} revision={shown} sessionId="s" />;
}

const toVillage = () => { now = { chain: [world.map_id, region.map_id], spot: VILLAGE, turn: 2 }; };

describe('a journey on the map card', () => {
  it('shows the hero walking the road there, then the place', async () => {
    const view = renderWithProviders(<Card name="Tavern" revision={1} />);
    expect(await screen.findByRole('img', { name: 'Map of Tavern' })).toHaveAttribute('data-map-id', room.map_id);
    toVillage();
    view.rerender(<Card name="Village" revision={2} />);
    const way = await screen.findByRole('img', { name: 'The way to Village' });
    expect(way).toHaveAttribute('data-map-id', region.map_id);
    const [frames, { duration }] = animate.mock.calls.at(-1)!;
    expect(frames[0]!.translate).toBe(`${GROVE.x - VILLAGE.x}px ${GROVE.y - VILLAGE.y}px`);
    expect(frames.length).toBeGreaterThan(2);  // by the road, not straight across
    expect(duration).toBeGreaterThanOrEqual(1200);
    act(() => goings.at(-1)!.onfinish!());
    expect(await screen.findByRole('img', { name: 'Map of Village' })).toHaveAttribute('data-map-id', region.map_id);
  });

  it('keeps the grid of the place they left until the road is drawn', async () => {
    const view = renderWithProviders(<Card grid="tavern" name="Tavern" revision={1} />);
    await waitFor(() => expect(fetch).toHaveBeenCalled());
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)); });
    toVillage();
    view.rerender(<Card grid="village" name="Village" revision={2} />);
    expect(screen.getByText('grid tavern (left)')).toBeInTheDocument();
    expect(await screen.findByRole('img', { name: 'The way to Village' })).toBeInTheDocument();
    expect(rpgTacticalGridClient.observe).toHaveBeenCalledWith('village', 'player:s');
    act(() => goings.at(-1)!.onfinish!());
    expect(await screen.findByText('grid village')).toBeInTheDocument();
  });

  const settle = async (after: { skip?: boolean } = {}, before = () => toVillage()) => {
    const view = renderWithProviders(<Card grid="tavern" name="Tavern" revision={1} />);
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)); });
    before();
    view.rerender(<Card grid="village" name="Village" revision={2} {...after} />);
    expect(await screen.findByText('grid village')).toBeInTheDocument();
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)); });
    expect(screen.getByText('grid village')).toBeInTheDocument();
    expect(animate).not.toHaveBeenCalled();
  };

  it('goes straight to the place when a turn is taken back', async () => {
    await settle({}, () => { toVillage(); now.turn = 0; });
  });
  it('goes straight to the place when the hero is at the same spot of the map around', () => settle({}, () => { now.turn = 2; }));
  it('goes straight to the place when the card shows something else', () => settle({ skip: true }));
  it('goes straight to the place with motion reduced', async () => {
    document.documentElement.classList.add('omnix-reduce-motion');
    await settle();
  });
  it('goes straight to the place when the map between cannot be read', async () => {
    refused = region.map_id;
    await settle();
  });
});
