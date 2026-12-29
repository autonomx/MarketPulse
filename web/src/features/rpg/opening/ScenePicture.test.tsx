import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { omnixModules, type OmnixModuleDefinition } from '../../../app/modules';
import { renderWithProviders, stubGateway } from '../../../test/renderWithProviders';
import { titleAnswer, titleCard } from '../../../test/rpgTitleCards';
import type { RpgScenePicture, RpgTitleCard } from '../api/rpgTitleClient';
import { rasterize } from '../sceneArt/rasterize';
import { RpgOpening } from './RpgOpening';

vi.mock('../sceneArt/rasterize', async (original) => ({
  ...await original<typeof import('../sceneArt/rasterize')>(),
  canRasterize: () => false,
  rasterize: vi.fn(async () => new Blob(['drawn'])),
}));

const rpgModule = omnixModules.find((entry) => entry.id === 'rpg') as OmnixModuleDefinition;
const PAINTABLE = titleCard('one', { can_paint: true });
const KEY = 'place:one|room|night|summer|';
const MODEL = '/api/image-generation/model/status';
const PICTURE = '/api/rpg/title/one/picture';

type Routes = Parameters<typeof stubGateway>[0];

const pictureAnswer = (changes: Partial<RpgScenePicture> = {}): RpgScenePicture => (
  { ok: true, key: KEY, state: 'none', picture: '', can_paint: true, reason: '', ...changes });

/** What the image service says of FLUX.2 klein. */
const model = (changes: Record<string, unknown> = {}) => (
  { ok: true, provider: 'flux_klein', enabled: true, loaded: false, downloaded: true, state: 'unloaded', models: [], ...changes });

function openWith(cards: RpgTitleCard[], routes: Routes = {}) {
  const fetchMock = stubGateway({
    '/api/rpg/title': ({ url }) => titleAnswer(cards, url.searchParams.get('campaign_id') ?? ''),
    '/api/rpg/sessions': () => ({ sessions: [], diagnostics: [] }),
    ...Object.fromEntries(cards.flatMap(({ id }) => [
      [`/api/rpg/title/${id}/recap`, () => ({ ok: true, campaign_id: id, recap: '' })],
      [`/api/rpg/sessions/${id}`, () => ({ ok: true, session: { session_id: id, title: `Campaign ${id}`, state: {} } })],
      [`POST /api/rpg/sessions/${id}/resume`, () => ({ ok: true })],
    ])),
    [PICTURE]: () => pictureAnswer(),
    [MODEL]: () => model(),
    'POST /api/image-generation/references': () => ({ ok: true, asset: { id: 'asset:guide' } }),
    ...routes,
  });
  renderWithProviders(<RpgOpening module={rpgModule} />, { route: '/rpg' });
  return fetchMock;
}

const calls = (fetchMock: ReturnType<typeof stubGateway>, part: string) => fetchMock.mock.calls
  .map(([input, init]) => ({
    method: (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase(),
    url: new URL(input instanceof Request ? input.url : String(input), 'http://localhost'),
  }))
  .filter(({ url }) => url.pathname.includes(part));

const enter = () => screen.findByRole('button', { name: 'Enter the world' });
async function openPanel() {
  fireEvent.click(await screen.findByRole('button', { name: 'Picture' }));
  return within(await screen.findByRole('region', { name: 'Picture of this scene' }));
}
const painted = () => document.querySelector('.rpg-scene-painted img')?.getAttribute('src') ?? '';

beforeAll(async () => { await import('../RpgWorkspace'); });

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  // jsdom loads no picture; every painting here can be shown.
  Object.defineProperty(HTMLImageElement.prototype, 'decode', { configurable: true, value: async () => undefined });
});

afterEach(() => {
  Reflect.deleteProperty(HTMLImageElement.prototype, 'decode');
  vi.restoreAllMocks();
  vi.mocked(rasterize).mockImplementation(async () => new Blob(['drawn']));
  vi.unstubAllGlobals();
  vi.useRealTimers();
  window.history.replaceState(null, '', '/');
});

describe('the title screen with paintings', () => {
  it('asks the image service nothing until the panel is opened, painted scene or not', async () => {
    const fetchMock = openWith([titleCard('one', { can_paint: true, picture: 'asset:mill' }), titleCard('two', { can_paint: true })]);
    await enter();
    await waitFor(() => expect(painted()).toContain('asset%3Amill'));
    fireEvent.click(screen.getByRole('button', { name: /Campaign two/ }));
    await screen.findByRole('heading', { level: 1, name: 'Campaign two' });

    expect(calls(fetchMock, '/api/image-generation')).toEqual([]);
    expect(calls(fetchMock, '/picture')).toEqual([]);
    expect(rasterize).not.toHaveBeenCalled();
  });

  it('shows the painting in place of the drawing, and keeps what stands nearest drawn', async () => {
    openWith([titleCard('one', { can_paint: true, picture: 'asset:mill' })]);
    await waitFor(() => expect(painted()).toContain('asset%3Amill'));
    expect([...document.querySelectorAll('.rpg-scene-view')].at(-1)?.querySelectorAll('.rpg-scene-sky, .rpg-scene-far, .rpg-scene-middle')).toHaveLength(0);
    expect(document.querySelector('.rpg-scene-near img')).toBeInTheDocument();
  });

  it('keeps the drawing when the painting\'s file is gone', async () => {
    Object.defineProperty(HTMLImageElement.prototype, 'decode', { configurable: true, value: () => Promise.reject(new Error('gone')) });
    openWith([titleCard('one', { can_paint: true, picture: 'asset:gone' })]);
    await enter();
    await waitFor(() => expect(document.querySelector('.rpg-scene-middle img')).toBeInTheDocument());
    expect(painted()).toBe('');
  });

  it('has no such button where nothing can paint', async () => {
    openWith([titleCard('one')]);
    await enter();
    expect(screen.queryByRole('button', { name: 'Picture' })).not.toBeInTheDocument();
  });

  it('hangs a painting the server is still working on when it comes, with the panel closed', async () => {
    let answer = pictureAnswer({ state: 'painting' });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const fetchMock = openWith([{ ...PAINTABLE, painting: true }], { [PICTURE]: () => answer });
    await enter();
    await waitFor(() => expect(calls(fetchMock, '/picture').length).toBeGreaterThan(0));
    answer = pictureAnswer({ state: 'ready', picture: 'asset:mill' });
    await act(async () => { await vi.advanceTimersByTimeAsync(3_100); });
    await waitFor(() => expect(painted()).toContain('asset%3Amill'));
    expect(calls(fetchMock, '/api/image-generation')).toEqual([]);
  });
});

describe('what the panel says before it paints', () => {
  it('says that images are off, and offers nothing to press', async () => {
    openWith([PAINTABLE], { [MODEL]: () => model({ enabled: false, state: 'unavailable' }) });
    const panel = await openPanel();
    expect(await panel.findByText(/Image generation is off/)).toHaveTextContent('OMNIX_IMAGE_ENABLED=1');
    expect(panel.getAllByRole('button').map((button) => button.getAttribute('aria-label'))).toEqual(['Close']);
  });

  it('says that the service isn\'t running, and looks again when asked', async () => {
    let isUp = false;
    openWith([PAINTABLE], { [MODEL]: () => (isUp ? model() : Response.json({ detail: 'down' }, { status: 503 })) });
    const panel = await openPanel();
    expect(await panel.findByText('The image service isn\'t running.')).toBeInTheDocument();
    isUp = true;
    fireEvent.click(panel.getByRole('button', { name: 'Look again' }));
    expect(await panel.findByRole('button', { name: 'Load and paint' })).toBeInTheDocument();
  });

  it('sends the player to Image Generation for a model that isn\'t there', async () => {
    openWith([PAINTABLE], { [MODEL]: () => model({ downloaded: false }) });
    const panel = await openPanel();
    expect(await panel.findByText(/isn't downloaded yet/)).toBeInTheDocument();
    expect(panel.getByRole('button', { name: 'Go to Image Generation' })).toBeInTheDocument();
    expect(panel.queryByRole('button', { name: /paint/i })).not.toBeInTheDocument();
  });

  it.each([
    ['how far the download is', { state: 'downloading', downloaded: false, download_progress: { percent: 41.6 } }, 'The image model is being downloaded: 42%.'],
    ['that the model is being loaded', { state: 'loading' }, 'The image model is being loaded…'],
  ])('says %s', async (_what, changes, words) => {
    openWith([PAINTABLE], { [MODEL]: () => model(changes) });
    const panel = await openPanel();
    expect(await panel.findByText(words)).toBeInTheDocument();
    expect(panel.queryByRole('button', { name: /paint/i })).not.toBeInTheDocument();
  });

  it('says what loading takes, and which model has to go for it', async () => {
    openWith([PAINTABLE], { [MODEL]: () => model({ models: [{ provider: 'krea2', model: 'Krea 2', loaded: true }] }) });
    const panel = await openPanel();
    expect(await panel.findByText(/about 14 GB of free video memory/)).toHaveTextContent('Krea 2 is freed for it.');
    expect(panel.getByRole('button', { name: 'Load and paint' })).toBeInTheDocument();
  });

  it('only paints when the model is loaded already', async () => {
    openWith([PAINTABLE], { [MODEL]: () => model({ loaded: true, state: 'ready' }) });
    const panel = await openPanel();
    expect(await panel.findByRole('button', { name: 'Paint this scene' })).toBeInTheDocument();
    expect(panel.queryByText(/video memory/)).not.toBeInTheDocument();
  });

  it('closes with Escape and gives the button the focus back', async () => {
    openWith([PAINTABLE]);
    const panel = await openPanel();
    expect(panel.getByRole('heading')).toHaveFocus();
    fireEvent.keyDown(panel.getByRole('heading'), { key: 'Escape' });
    expect(screen.queryByRole('region', { name: 'Picture of this scene' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Picture' })).toHaveFocus();
  });
});

describe('painting a scene', () => {
  it('sends the drawn place as the guide, waits, and shows the picture that comes', async () => {
    let answer = pictureAnswer();
    let sent: unknown;
    vi.useFakeTimers({ shouldAdvanceTime: true });
    openWith([PAINTABLE], {
      [`GET ${PICTURE}`]: () => answer,
      [`POST ${PICTURE}`]: ({ body }) => { sent = body; answer = pictureAnswer({ state: 'queued' }); return answer; },
    });
    const panel = await openPanel();
    fireEvent.click(await panel.findByRole('button', { name: 'Load and paint' }));
    expect(await panel.findByText(/Waiting for its turn/)).toBeInTheDocument();
    expect(panel.getByRole('heading')).toHaveFocus();
    expect(sent).toEqual({ key: KEY, guide_asset_id: 'asset:guide' });
    expect(rasterize).toHaveBeenCalledWith(expect.any(Array), { width: 1344, height: 768, type: 'image/png' });
    expect(painted()).toBe('');

    answer = pictureAnswer({ state: 'painting' });
    await act(async () => { await vi.advanceTimersByTimeAsync(3_100); });
    expect(await panel.findByText(/Painting\. This takes/)).toBeInTheDocument();
    answer = pictureAnswer({ state: 'ready', picture: 'asset:mill' });
    await act(async () => { await vi.advanceTimersByTimeAsync(3_100); });
    expect(await panel.findByRole('button', { name: 'Paint again' })).toBeInTheDocument();
    await waitFor(() => expect(painted()).toContain('asset%3Amill'));
  });

  it('says why it failed and offers it once more, the picture before it still hanging', async () => {
    openWith([{ ...PAINTABLE, picture: 'asset:old' }], {
      [PICTURE]: () => pictureAnswer({ state: 'failed', picture: 'asset:old', reason: 'There is not enough free memory to load the image model.' }),
    });
    const panel = await openPanel();
    expect(await panel.findByText('There is not enough free memory to load the image model.')).toBeInTheDocument();
    expect(await panel.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
    await waitFor(() => expect(painted()).toContain('asset%3Aold'));
  });

  it('takes a picture away, and the drawing is back', async () => {
    let answer = pictureAnswer({ state: 'ready', picture: 'asset:mill' });
    const fetchMock = openWith([{ ...PAINTABLE, picture: 'asset:mill' }], {
      [`GET ${PICTURE}`]: () => answer,
      [`DELETE ${PICTURE}`]: () => { answer = pictureAnswer(); return answer; },
    });
    const panel = await openPanel();
    fireEvent.click(await panel.findByRole('button', { name: 'Remove picture' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Remove picture' })).not.toBeInTheDocument());
    const [removed] = calls(fetchMock, '/picture').filter(({ method }) => method === 'DELETE');
    expect(removed.url.searchParams.get('key')).toBe(KEY);
    await waitFor(() => expect([...document.querySelectorAll('.rpg-scene-view')].at(-1)?.querySelector('.rpg-scene-painted')).toBeNull());
  });

  it('reads the title anew when the campaign has gone on elsewhere', async () => {
    const fetchMock = openWith([PAINTABLE], {
      [`POST ${PICTURE}`]: () => Response.json({ detail: 'scene_changed' }, { status: 409 }),
    });
    const panel = await openPanel();
    const before = calls(fetchMock, '/api/rpg/title').filter(({ url }) => url.pathname === '/api/rpg/title').length;
    fireEvent.click(await panel.findByRole('button', { name: 'Load and paint' }));
    await waitFor(() => expect(calls(fetchMock, '/api/rpg/title').filter(({ url }) => url.pathname === '/api/rpg/title').length).toBeGreaterThan(before));
  });

  it('gives up a picture that waits when a world is entered, and only one that waits', async () => {
    const cards = [PAINTABLE, titleCard('two', { can_paint: true, painting: true }), titleCard('three', { can_paint: true, picture: 'asset:x' })];
    const fetchMock = openWith(cards, { '/api/rpg/title/two/picture': () => pictureAnswer({ key: 'place:two|room|night|summer|' }) });
    fireEvent.click(await enter());
    await waitFor(() => expect(calls(fetchMock, '/picture').filter(({ method }) => method === 'DELETE')).toHaveLength(1));
    const [given] = calls(fetchMock, '/picture').filter(({ method }) => method === 'DELETE');
    expect(given.url.pathname).toBe('/api/rpg/title/two/picture');
    expect(given.url.searchParams.get('waiting_only')).toBe('true');
    expect(calls(fetchMock, '/api/image-generation')).toEqual([]);
  });

  /** *Paint*, then into the world, with the answer to `slow` coming only after that. */
  async function enterWhilePainting(slow: 'guide' | 'job') {
    let answer: (value: unknown) => void = () => undefined;
    const later = new Promise((resolve) => { answer = resolve; });
    if (slow === 'guide') vi.mocked(rasterize).mockImplementationOnce(() => later.then(() => new Blob(['drawn'])));
    const fetchMock = openWith([PAINTABLE], {
      [`POST ${PICTURE}`]: async () => { if (slow === 'job') await later; return pictureAnswer({ state: 'queued' }); },
      [`DELETE ${PICTURE}`]: () => pictureAnswer(),
    });
    const drawnBefore = vi.mocked(rasterize).mock.calls.length;
    const asked = (method: string) => calls(fetchMock, PICTURE).filter((call) => call.method === method);
    const panel = await openPanel();
    fireEvent.click(await panel.findByRole('button', { name: 'Load and paint' }));
    await waitFor(() => expect(slow === 'guide' ? vi.mocked(rasterize).mock.calls.length - drawnBefore : asked('POST').length).toBe(1));
    fireEvent.click(await enter());
    await waitFor(() => expect(document.querySelector('.rpg-workstation')).not.toBeNull());
    await act(async () => { answer(undefined); await new Promise((resolve) => setTimeout(resolve, 50)); });
    return asked;
  }

  it('asks for no picture once a world is entered, though *Paint* was pressed before', async () => {
    const asked = await enterWhilePainting('guide');
    expect(asked('POST')).toEqual([]);
  });

  it('gives up a picture whose job answers only after a world is entered', async () => {
    const asked = await enterWhilePainting('job');
    await waitFor(() => expect(asked('DELETE')).toHaveLength(1));
    expect(asked('DELETE')[0].url.searchParams.get('waiting_only')).toBe('true');
  });
});
