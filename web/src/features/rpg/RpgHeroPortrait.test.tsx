import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../../test/renderWithProviders';
import type { PersonLook } from './figures/PersonFigure';
import { RpgPicturesProvider } from './figures/pictures';
import { RpgHeroPortrait } from './RpgHeroPortrait';
import { previewHeroSummary } from '../../test/rpgUiFixtures';

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn() }));

const look: PersonLook = { style: 'village', skin: 'tan', hair: 'tied', hairColour: 'auburn', beard: 'none', build: 'average',
  age: 'adult', outfit: 'rogue', colour: 'ink', trim: 'bone', headwear: 'none', accessory: 'none' };
const NAME = "Change your hero's picture";

describe("a picture of the player's own (looks.md, Q-1127)", () => {
  let picture: Record<string, unknown>;
  let world: Record<string, unknown>;
  let asked: Array<{ what: string; body: unknown }>;
  let refusal: string;

  beforeEach(() => {
    picture = { ok: true, state: 'none', shown: '', picture: '', face: {}, can_change: true, can_paint: true, reason: '' };
    world = { ok: true, mode: 'drawn', images: {} };
    asked = [];
    refusal = '';
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const request = input instanceof Request ? input : null;
      const url = new URL(request?.url ?? String(input), 'http://localhost').pathname;
      const method = request?.method ?? init?.method ?? 'GET';
      const answer = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status, headers: { 'content-type': 'application/json' } });
      if (url.endsWith('/images')) return answer(world);
      if (url.endsWith('/model/status')) return answer({ enabled: true, state: 'unloaded', loaded: false, downloaded: true, models: [] });
      if (url.endsWith('/references')) { asked.push({ what: `${method} upload`, body: null }); return answer({ asset: { id: 'asset:mine' } }); }
      if (method === 'GET') return answer(picture);
      const text = request ? await request.text() : String(init?.body ?? '');
      const body = text ? JSON.parse(text) as Record<string, unknown> : null;
      asked.push({ what: `${method} ${url.split('/rpg_1/')[1]}`, body });
      if (refusal) return answer({ detail: { message: refusal } }, 409);
      if (url.endsWith('/drawing')) picture = { ...picture, shown: 'drawing', face: body?.first ? {} : { hair_colour: 'white' } };
      else if (url.endsWith('/painting')) picture = { ...picture, state: 'queued' };
      else picture = { ...picture, state: 'ready', shown: body?.show, picture: body?.asset_id || picture.picture };
      return answer(picture);
    }));
  });
  afterEach(() => vi.unstubAllGlobals());

  const open = async () => {
    renderWithProviders(<RpgPicturesProvider sessionId="rpg_1"><RpgHeroPortrait hero={{ ...previewHeroSummary, look }} sessionId="rpg_1" /></RpgPicturesProvider>);
    fireEvent.click(await screen.findByRole('button', { name: NAME }));
    return screen.getByRole('dialog', { name: "Your hero's picture" });
  };
  const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

  it('draws the hero again, and the first drawing can be had back', async () => {
    const dialog = await open();
    const shown = () => dialog.querySelector('.rpg-hero-portrait')?.innerHTML;
    const first = shown();
    expect(screen.queryByRole('button', { name: 'The first drawing' })).not.toBeInTheDocument();

    press('Another drawing');
    expect(await screen.findByText('Here is another drawing.')).toBeInTheDocument();
    expect(shown()).not.toBe(first);
    press('The first drawing');
    await waitFor(() => expect(shown()).toBe(first));
    expect(asked).toEqual([{ what: 'POST hero-picture/drawing', body: { first: false } }, { what: 'POST hero-picture/drawing', body: { first: true } }]);

    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: NAME })).toHaveFocus();
  });

  it('says what painting takes before it is asked for, and shows that it is on its way', async () => {
    await open();
    expect(await screen.findByText(/needs about 14 GB of free video memory/)).toBeInTheDocument();
    expect(asked).toEqual([]);
    press('Load and paint');
    expect(await screen.findByText(/Waiting for its turn to be painted/)).toBeInTheDocument();
    expect(asked).toEqual([{ what: 'POST hero-picture/painting', body: null }]);
    press('Close');
    expect(screen.getByRole('button', { name: NAME })).toHaveTextContent('Being painted…');
  });

  it('shows an uploaded picture, and refuses a file that is no picture before sending it', async () => {
    const dialog = await open();
    const choose = (file: File) => fireEvent.change(screen.getByLabelText('Picture to upload'), { target: { files: [file] } });
    choose(new File(['words'], 'notes.txt', { type: 'text/plain' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Choose a JPEG, PNG or WebP picture');
    expect(asked).toEqual([]);

    choose(new File(['pixels'], 'mira.png', { type: 'image/png' }));
    await waitFor(() => expect(dialog.querySelector('.rpg-hero-portrait img')).toHaveAttribute('src', '/api/assets/asset%3Amine/file'));
    expect(asked).toEqual([{ what: 'POST upload', body: null }, { what: 'PUT hero-picture', body: { show: 'picture', asset_id: 'asset:mine' } }]);

    press('Use the drawing');
    await waitFor(() => expect(dialog.querySelector('.rpg-hero-portrait svg')).not.toBeNull());
    press('Use my last picture');
    await waitFor(() => expect(dialog.querySelector('.rpg-hero-portrait img')).not.toBeNull());
  });

  it("gives back the world's own painting", async () => {
    world = { ok: true, mode: 'painted', images: { 'person:player': 'asset:world' } };
    picture = { ...picture, shown: 'drawing' };
    const dialog = await open();
    fireEvent.click(await screen.findByRole('button', { name: "Use the world's painting" }));
    await waitFor(() => expect(dialog.querySelector('.rpg-hero-portrait img')).toHaveAttribute('src', '/api/assets/asset%3Aworld/file'));
    expect(asked).toEqual([{ what: 'PUT hero-picture', body: { show: '', asset_id: '' } }]);
  });

  it('says why nothing changed', async () => {
    refusal = 'This campaign has no hero yet.';
    await open();
    press('Another drawing');
    expect(await screen.findByRole('alert')).toHaveTextContent('This campaign has no hero yet.');
  });

  it('offers no painting where none can be made', async () => {
    picture = { ...picture, can_paint: false };
    const dialog = await open();
    expect(within(dialog).queryByRole('region', { name: 'Painting' })).not.toBeInTheDocument();
    press('Close');
  });

  it('is only a picture in a campaign that can keep none', async () => {
    picture = { ...picture, can_change: false };
    const { container } = renderWithProviders(<RpgPicturesProvider sessionId="rpg_1"><RpgHeroPortrait hero={{ ...previewHeroSummary, look }} sessionId="rpg_1" /></RpgPicturesProvider>);
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
    expect(container.querySelector('.rpg-hero-portrait svg')).not.toBeNull();
    expect(screen.queryByRole('button', { name: NAME })).not.toBeInTheDocument();
  });
});
