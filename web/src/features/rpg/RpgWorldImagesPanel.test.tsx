import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RpgWorldImagesPanel } from './RpgWorldImagesPanel';
import { createTestQueryClient } from '../../test/renderWithProviders';

const targetResponse = {
  ok: true,
  world: {
    id: 'world:aurelia',
    title: 'Aurelia',
    description: '',
    status: 'draft',
    source_mode: 'ai',
    genre: 'fantasy',
    tone: 'heroic',
    seed: 4,
    draft_revision: 1,
    metadata: {},
    created_at: '2026-07-20T00:00:00Z',
    updated_at: '2026-07-20T00:00:00Z',
  },
  targets: [
    {
      world_id: 'world:aurelia',
      target_id: 'world:cover',
      target_type: 'world',
      entity_id: 'world:aurelia',
      role: 'cover',
      source_content_hash: 'sha256:cover',
      status: 'missing',
      review_state: 'pending',
      suggested_prompt: 'A cinematic cover for Aurelia',
      active_asset_id: null,
      latest_job_id: 'job:old',
      metadata: { entity_name: 'Aurelia cover' },
      attempts: [
        {
          job_id: 'job:old',
          prompt: 'An older cover',
          source_content_hash: 'sha256:cover',
          status: 'completed',
          asset_id: 'image:old-cover',
          error: {},
          created_at: '2026-07-20T00:00:00Z',
          updated_at: '2026-07-20T00:00:00Z',
        },
      ],
      created_at: '2026-07-20T00:00:00Z',
      updated_at: '2026-07-20T00:00:00Z',
    },
  ],
};

function jsonResponse(value: unknown): Response {
  return new Response(JSON.stringify(value), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

/** The image service's answer, with FLUX.2 klein `state` and Z-Image Turbo not downloaded. */
function modelStatus(state: string) {
  const model = (provider: string, label: string, own: Record<string, unknown>) => ({ key: provider, provider, label, ...own });
  return {
    ok: true, enabled: true, provider: 'flux_klein', state,
    models: [
      model('flux_klein', 'FLUX.2 klein', { state, loaded: state === 'loaded', downloaded: true }),
      model('z_image_turbo', 'Z-Image Turbo', { state: 'unloaded', loaded: false, downloaded: false, supports_image_to_image: false }),
    ],
  };
}

function renderPanel() {
  const queryClient = createTestQueryClient();
  return render(
    <QueryClientProvider client={queryClient}>
      <RpgWorldImagesPanel worldId="world:aurelia" />
    </QueryClientProvider>,
  );
}

describe('RpgWorldImagesPanel', () => {
  const requests: Array<{ url: string; init?: RequestInit }> = [];
  const modelCalls: Array<{ path: string; body: unknown }> = [];
  let modelState = 'loaded';
  let images: unknown = targetResponse;

  beforeEach(() => {
    requests.length = 0;
    modelCalls.length = 0;
    modelState = 'loaded';
    images = targetResponse;
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      // The section of pictures in play asks its own route (RpgWorldCampaignPictures.test.tsx covers it).
      if ((input instanceof Request ? input.url : String(input)).includes('/campaign-images')) {
        return jsonResponse({ ok: true, world_id: 'world:aurelia', mode: 'drawn', waiting: 0, campaigns: [], targets: [] });
      }
      // And so does the section of painted maps (RpgWorldMapPaint.test.tsx covers it).
      if ((input instanceof Request ? input.url : String(input)).includes('/map-paint')) {
        return jsonResponse({ ok: true, world_id: 'world:aurelia', mode: 'drawn', art_style: 'village', waiting: 0, targets: [], images: {} });
      }
      const url = String(input);
      if (url.includes('/image-generation/model/')) {
        if (init?.method === 'POST') {
          modelCalls.push({ path: url, body: JSON.parse(String(init.body)) });
          modelState = url.endsWith('/unload') ? 'unloaded' : 'loaded';
        }
        return jsonResponse(modelStatus(modelState));
      }
      requests.push({ url, init });
      if (init?.method === 'POST') {
        return jsonResponse({ ok: true, world_id: 'world:aurelia', jobs: [{ job_id: 'job:new' }] });
      }
      return jsonResponse(images);
    }));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const sentTo = (part: string) => requests.filter((request) => request.init?.method && request.url.includes(part));
  const bodyOf = (request: { init?: RequestInit } | undefined): unknown => JSON.parse(String(request?.init?.body));
  const [cover] = targetResponse.targets;
  const failedCover = { ...cover, status: 'failed', attempts: [{ ...cover.attempts[0], status: 'failed', asset_id: null,
    error: { code: 'image_generation_failed', message: 'image_service_http_503:{"error":"model_unavailable","request_id":"1"}' } }] };
  const readyHall = { ...cover, target_id: 'entity:loc:hall:scene', entity_id: 'loc:hall', target_type: 'location', role: 'scene', status: 'ready',
    review_state: 'approved', active_asset_id: 'image:hall', metadata: { entity_name: 'Old hall' },
    attempts: [{ ...cover.attempts[0], job_id: 'job:hall', asset_id: 'image:hall' }] };

  it('puts the model, the choice of pictures and the generate button before every image', async () => {
    renderPanel();
    const card = await screen.findByRole('article', { name: 'Aurelia cover' });
    for (const control of [
      await screen.findByRole('combobox', { name: 'Image model' }), screen.getByRole('radio', { name: 'Painted' }),
      screen.getByRole('button', { name: 'Generate 1 image' }),
    ]) {
      expect(control.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
    expect(screen.getByRole('progressbar', { name: '0 of 1 ready' })).toHaveAttribute('aria-valuenow', '0');
    // The other two kinds of picture are a tab away, not a scroll.
    expect(screen.queryByRole('region', { name: 'Painted maps' })).toBeNull();
    fireEvent.click(screen.getByRole('tab', { name: 'Painted maps (0)' }));
    expect(screen.getByRole('region', { name: 'Painted maps' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Met in campaigns (0)' }));
    expect(screen.getByRole('region', { name: 'Met in your campaigns' })).toBeInTheDocument();
  });

  it('sends nothing to be made until the image model is loaded, and loads it here', async () => {
    modelState = 'unloaded';
    renderPanel();

    const load = await screen.findByRole('button', { name: 'Load it now' });
    const generate = await screen.findByRole('button', { name: 'Generate 1 image' });
    expect(generate).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Make another: Aurelia cover' })).toBeDisabled();

    fireEvent.click(load);
    await waitFor(() => expect(generate).toBeEnabled());
    expect(modelCalls).toEqual([{ path: '/api/image-generation/model/ensure-loaded', body: { provider: 'flux_klein' } }]);
    fireEvent.click(generate);
    expect(await screen.findByText('1 image in line to be made.')).toBeInTheDocument();
    expect(sentTo('/image-generation')[0]?.url).toContain('/api/rpg/worlds/world%3Aaurelia/image-generation');
    expect(bodyOf(sentTo('/image-generation')[0])).toMatchObject({
      target_ids: ['world:cover'], provider_id: 'flux_klein', style: 'concept art', width: 768, height: 768, no_cache: false,
    });

    fireEvent.click(screen.getByRole('button', { name: 'Free its memory' }));
    await waitFor(() => expect(generate).toBeDisabled());
  });

  it('blocks a model that is not downloaded and says where to get it', async () => {
    renderPanel();

    fireEvent.change(await screen.findByRole('combobox', { name: 'Image model' }), { target: { value: 'z_image_turbo' } });
    expect(screen.getByRole('link', { name: 'Go to Image Generation' })).toHaveAttribute('href', '/image-generation');
    expect(await screen.findByRole('button', { name: 'Generate 1 image' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Load it now' })).toBeNull();
  });

  it('says why images failed, shows only those, and tries one again', async () => {
    images = { ...targetResponse, targets: [failedCover, readyHall] };
    renderPanel();

    expect(await screen.findByText('1 failed: The image model wasn’t loaded.')).toBeInTheDocument();
    expect(screen.getAllByRole('article')).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: 'Failed (1)' }));
    expect(screen.getAllByRole('article').map((card) => card.getAttribute('aria-label'))).toEqual(['Aurelia cover']);
    fireEvent.click(screen.getByRole('button', { name: 'Try again: Aurelia cover' }));
    await waitFor(() => expect(sentTo('world%3Acover/regenerate')).toHaveLength(1));
  });

  it('narrows to a kind of image, and generates what that kind is missing', async () => {
    images = { ...targetResponse, targets: [cover, { ...readyHall, status: 'stale' }] };
    renderPanel();

    expect(await screen.findByRole('button', { name: 'Generate 2 images' })).toBeInTheDocument();
    fireEvent.change(screen.getByRole('combobox', { name: 'Kind of image' }), { target: { value: 'location' } });
    fireEvent.click(screen.getByRole('button', { name: 'Generate 1 image' }));
    await waitFor(() => expect(bodyOf(sentTo('/image-generation')[0])).toMatchObject({ target_ids: ['entity:loc:hall:scene'] }));
  });

  it('leaves a ready image out of play, and takes it back', async () => {
    images = { ...targetResponse, targets: [readyHall] };
    const { unmount } = renderPanel();

    fireEvent.click(await screen.findByRole('button', { name: 'Don’t use it: Old hall' }));
    await waitFor(() => expect(sentTo('/image-targets/')).toHaveLength(1));
    expect(bodyOf(sentTo('/image-targets/')[0])).toEqual({ review_state: 'rejected' });
    unmount();

    // The server keeps the finished job's 'ready'; the page still says it isn't used.
    images = { ...targetResponse, targets: [{ ...readyHall, review_state: 'rejected' }] };
    renderPanel();
    expect(await screen.findByText('Not used')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Use it after all: Old hall' }));
    await waitFor(() => expect(sentTo('/image-targets/')).toHaveLength(2));
    expect(bodyOf(sentTo('/image-targets/')[1])).toEqual({ review_state: 'approved', active_asset_id: 'image:hall' });
  });

  it('can use an earlier version without making anything', async () => {
    renderPanel();

    fireEvent.click(await screen.findByText('Earlier versions (1)'));
    fireEvent.click(screen.getByRole('button', { name: 'Use this' }));
    await waitFor(() => expect(sentTo('/image-targets/world%3Acover')).toHaveLength(1));
    expect(bodyOf(sentTo('/image-targets/world%3Acover')[0])).toEqual({ review_state: 'approved', active_asset_id: 'image:old-cover' });
  });

  it('keeps an edited prompt when making the image', async () => {
    renderPanel();

    fireEvent.change(await screen.findByLabelText('Prompt for Aurelia cover'), { target: { value: 'A hand-painted moonlit cover for Aurelia' } });
    fireEvent.click(await screen.findByRole('button', { name: 'Make another: Aurelia cover' }));
    await waitFor(() => expect(sentTo('/regenerate')).toHaveLength(1));
    expect(bodyOf(sentTo('/regenerate')[0])).toMatchObject({ prompt: 'A hand-painted moonlit cover for Aurelia', no_cache: true });
  });

  it('acts on the selected images: makes them, or writes their prompts again', async () => {
    renderPanel();

    fireEvent.click(await screen.findByRole('checkbox', { name: 'Select Aurelia cover' }));
    const selection = screen.getByRole('group', { name: 'Selected images' });
    expect(within(selection).getByText('1 selected')).toBeInTheDocument();
    fireEvent.click(within(selection).getByRole('button', { name: 'Write their prompts again' }));
    await waitFor(() => expect(bodyOf(sentTo('/image-prompts/regenerate')[0])).toEqual({ target_ids: ['world:cover'] }));
    fireEvent.click(within(selection).getByRole('button', { name: 'Generate selected' }));
    await waitFor(() => expect(bodyOf(sentTo('/image-generation')[0])).toMatchObject({ target_ids: ['world:cover'], no_cache: true }));
    await waitFor(() => expect(screen.queryByRole('group', { name: 'Selected images' })).toBeNull());
  });

  it('starts every image or every prompt over', async () => {
    renderPanel();

    fireEvent.click(await screen.findByRole('button', { name: 'Write every prompt again' }));
    await waitFor(() => expect(bodyOf(sentTo('/image-prompts/regenerate')[0])).toEqual({ target_ids: ['world:cover'] }));
    fireEvent.click(screen.getByRole('button', { name: 'Make every image again' }));
    await waitFor(() => expect(bodyOf(sentTo('/image-generation')[0])).toMatchObject({
      target_ids: ['world:cover'], prompts: { 'world:cover': 'A cinematic cover for Aurelia' }, no_cache: true,
    }));
  });
});
