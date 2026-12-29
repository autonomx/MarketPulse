import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RpgWorldCampaignPictures } from './RpgWorldCampaignPictures';
import { renderWithProviders } from '../../test/renderWithProviders';
import type { RpgImageModel } from './useRpgImageModel';

/** The image model, loaded and able to paint after a drawing. */
const loaded: RpgImageModel = {
  state: 'loaded', provider: '', name: 'FLUX.2 klein', choices: [], isReady: true, followsDrawings: true, isFreeing: false, problem: '',
  choose: () => undefined, load: () => undefined, free: () => undefined,
};

const target = (entity: string, type: string, name: string, status: string, asset: string | null = null) => ({
  target_id: `campaign:rpg_1:${entity}`, campaign_id: 'rpg_1', target_type: type, entity_id: entity,
  role: type === 'item' ? 'icon' : 'portrait', status, review_state: asset ? 'approved' : 'pending',
  suggested_prompt: `A picture of ${name}`, active_asset_id: asset, latest_job_id: null,
  metadata: { entity_name: name, campaign_title: "Ash's road" },
  error: status === 'failed' ? { code: 'image_generation_failed', message: 'image_service_http_503:{"error":"model_unavailable"}' } : {},
});

function stub(mode: 'drawn' | 'painted') {
  const sent: Array<{ method: string; url: string; body: unknown }> = [];
  let current = mode;
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(new URL(String(input), 'http://localhost'), init);
    const json = (value: unknown) => new Response(JSON.stringify(value), { status: 200, headers: { 'content-type': 'application/json' } });
    if (request.method !== 'GET') {
      const body = JSON.parse(await request.text());
      sent.push({ method: request.method, url: decodeURIComponent(new URL(request.url).pathname), body });
      if (request.method === 'PUT') {
        current = body.mode;
        return json({ ok: true, world_id: 'world:w', mode: current });
      }
      return json({ ok: true, world_id: 'world:w', jobs: [{ job_id: 'job:1', target_id: 't', status: 'queued' }] });
    }
    return json({ ok: true, world_id: 'world:w', mode: current, waiting: 2, campaigns: [{ id: 'rpg_1', title: "Ash's road" }],
      targets: [target('creature:creature:wolf', 'creature', 'Grey Wolf', 'failed'),
        target('person:npc:tam', 'person', 'Tamsin', 'ready', 'asset:tam'),
        target('item:blade:steel', 'item', 'steel blade', 'stale', 'asset:old')] });
  }));
  return sent;
}

describe('RpgWorldCampaignPictures', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('lists what the campaigns met, says how many wait, and paints them only when asked', async () => {
    const sent = stub('painted');
    renderWithProviders(<RpgWorldCampaignPictures model={loaded} worldId="world:w" />);

    const list = await screen.findByRole('list', { name: 'Met in your campaigns' });
    const rows = within(list).getAllByRole('listitem');
    expect(within(rows[0]).getByText("Creature · Ash's road")).toBeInTheDocument();
    expect(within(rows[0]).getByText('The image model wasn’t loaded.')).toBeInTheDocument(); // why, not only "Failed"
    expect(within(rows[1]).getByText('Ready')).toBeInTheDocument();
    expect(within(rows[2]).getByRole('heading', { name: 'Steel blade' })).toBeInTheDocument();
    expect(rows[1].querySelector('img')).toHaveAttribute('src', '/api/assets/asset%3Atam/file');
    expect(screen.getByText('1 of 3 ready')).toBeInTheDocument();
    expect(sent).toEqual([]); // nothing is painted on reading

    fireEvent.click(screen.getByRole('button', { name: 'Generate 2 images' }));
    await waitFor(() => expect(sent).toEqual([{ method: 'POST', url: '/api/rpg/worlds/world:w/campaign-images/generate',
      body: { target_ids: ['campaign:rpg_1:creature:creature:wolf', 'campaign:rpg_1:item:blade:steel'] } }]));
    expect(await screen.findByText('1 image in line to be painted.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Try again: Grey Wolf' })); // or only the one
    await waitFor(() => expect(sent[1]?.body).toEqual({ target_ids: ['campaign:rpg_1:creature:creature:wolf'] }));
  });

  it('paints with the chosen model, and offers to load it while it cannot paint', async () => {
    const sent = stub('painted');
    const load = vi.fn();
    const flux = { ...loaded, provider: 'flux_klein' };
    const { rerender } = renderWithProviders(<RpgWorldCampaignPictures model={{ ...flux, state: 'unloaded', isReady: false, load }} worldId="world:w" />);

    expect(await screen.findByRole('button', { name: 'Generate 2 images' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Try again: Grey Wolf' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Load it now' }));
    expect(load).toHaveBeenCalledTimes(1);

    rerender(<RpgWorldCampaignPictures model={flux} worldId="world:w" />);
    fireEvent.click(screen.getByRole('button', { name: 'Generate 2 images' }));
    await waitFor(() => expect(sent[0]?.body).toMatchObject({ provider_id: 'flux_klein' }));
  });

  it('says when play shows drawings, and changes it there', async () => {
    const sent = stub('drawn');
    renderWithProviders(<RpgWorldCampaignPictures model={loaded} worldId="world:w" />);

    fireEvent.click(await screen.findByRole('button', { name: 'Show painted pictures' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Show painted pictures' })).toBeNull());
    expect(sent).toEqual([{ method: 'PUT', url: '/api/rpg/worlds/world:w/pictures', body: { mode: 'painted' } }]);
  });
});
