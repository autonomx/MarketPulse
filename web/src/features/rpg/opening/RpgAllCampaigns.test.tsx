import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders, stubGateway } from '../../../test/renderWithProviders';
import { titleCard } from '../../../test/rpgTitleCards';
import type { RpgTitleCard } from '../api/rpgTitleClient';
import { INN_AT_NIGHT } from '../sceneArt/sceneView';
import { RpgAllCampaigns } from './RpgAllCampaigns';

const PAGE = 12;

/** A gateway that keeps these campaigns: deleted ones apart, searched by title, renamed, archived and restored. */
function stubLibrary(ids: string[], deletedIds: string[] = [], routes: Parameters<typeof stubGateway>[0] = {}) {
  const kept = new Map(ids.map((id) => [id, titleCard(id)]));
  const gone = new Map(deletedIds.map((id) => [id, titleCard(id, { days_left: 1 })]));
  const all = [...ids, ...deletedIds];
  const move = (id: string, from: Map<string, RpgTitleCard>, to: Map<string, RpgTitleCard>, daysLeft: number | null) => {
    const card = { ...(from.get(id) ?? titleCard(id)), days_left: daysLeft };
    from.delete(id);
    to.set(id, card);
    return card;
  };
  return stubGateway({
    'GET /api/rpg/title/campaigns': ({ url }) => {
      const cards = [...(url.searchParams.get('deleted') === 'true' ? gone : kept).values()];
      const found = cards.filter((card) => card.title.includes(url.searchParams.get('search') ?? ''));
      const start = Number(url.searchParams.get('after') || 0);
      return { ok: true, total: cards.length, next: start + PAGE < found.length ? String(start + PAGE) : '', cards: found.slice(start, start + PAGE) };
    },
    ...Object.fromEntries(all.flatMap((id) => [
      [`POST /api/rpg/sessions/${id}/delete`, () => { move(id, kept, gone, 30); return { ok: true }; }],
      [`POST /api/rpg/sessions/${id}/restore`, () => ({ ok: true, card: move(id, gone, kept, null) })],
      [`POST /api/rpg/sessions/${id}/rename`, ({ body }: { body: unknown }) => {
        kept.set(id, { ...(kept.get(id) as RpgTitleCard), title: String((body as { name: string }).name) });
        return { ok: true };
      }],
    ])),
    ...routes,
  });
}

function openAll() {
  const calls = { onBack: vi.fn(), onEnterCampaign: vi.fn(), onNewCampaign: vi.fn(), onWorlds: vi.fn() };
  renderWithProviders(<RpgAllCampaigns view={INN_AT_NIGHT} {...calls} />);
  return calls;
}
const campaigns = () => screen.findByRole('list', { name: 'Your campaigns' });
const choose = (title: string, what: string) => {
  fireEvent.click(screen.getByRole('button', { name: `More for ${title}` }));
  fireEvent.click(screen.getByRole('button', { name: what }));
};

beforeEach(() => { vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null); });
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('All campaigns', () => {
  it('plays a campaign from its card, and shows the rest on asking', async () => {
    stubLibrary(Array.from({ length: 14 }, (_, index) => `n${index}`));
    const { onEnterCampaign } = openAll();
    expect(within(await campaigns()).getAllByRole('listitem')).toHaveLength(12);
    fireEvent.click(screen.getByRole('button', { name: 'Show more' }));
    await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(14));
    expect(screen.queryByRole('button', { name: 'Show more' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^Campaign n13/ }));
    expect(onEnterCampaign).toHaveBeenCalledWith(expect.objectContaining({ id: 'n13', title: 'Campaign n13' }));
  });

  it('has a search from ten campaigns on, which stays while it finds fewer', async () => {
    stubLibrary(Array.from({ length: 10 }, (_, index) => `n${index}`));
    openAll();
    const field = await screen.findByRole('searchbox', { name: 'Search by title, hero or place' });
    fireEvent.change(field, { target: { value: 'n7' } });
    await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(1));
    fireEvent.change(field, { target: { value: 'nowhere' } });
    expect(await screen.findByText('No campaign has “nowhere” in its title, hero or place.')).toBeInTheDocument();
    expect(field).toBeInTheDocument();
  });

  it('has no search for a few', async () => {
    stubLibrary(['one', 'two']);
    openAll();
    await campaigns();
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
  });

  it('renames in place', async () => {
    stubLibrary(['one']);
    openAll();
    await campaigns();
    choose('Campaign one', 'Rename');
    const field = screen.getByRole('textbox', { name: 'New name for Campaign one' });
    expect(field).toHaveFocus();
    fireEvent.change(field, { target: { value: ' The Long Road ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('button', { name: 'More for The Long Road' })).toBeInTheDocument();
    expect(await screen.findByText('Renamed to The Long Road.')).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: 'More for The Long Road' })).toHaveFocus());
  });

  it('says why a name was not kept', async () => {
    stubLibrary(['one'], [], { 'POST /api/rpg/sessions/one/rename': () => new Response(JSON.stringify({ detail: { message: 'A turn is being taken.' } }), { status: 409 }) });
    openAll();
    await campaigns();
    choose('Campaign one', 'Rename');
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Other' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('A turn is being taken.');
  });

  it('deletes without a question, and Undo brings it back', async () => {
    const fetchMock = stubLibrary(['one', 'two']);
    openAll();
    await campaigns();
    choose('Campaign one', 'Delete');
    expect(screen.queryByRole('button', { name: /^Campaign one/ })).not.toBeInTheDocument();
    const undo = await screen.findByRole('button', { name: 'Undo' });
    expect(undo).toHaveFocus();
    expect(await screen.findByRole('list', { name: 'Deleted campaigns' })).toHaveTextContent('30 days left');

    fireEvent.click(undo);
    expect(await screen.findByRole('button', { name: /^Campaign one/ })).toBeInTheDocument();
    expect(await screen.findByText('Campaign one is back.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Recently deleted' })).not.toBeInTheDocument());
    const restores = fetchMock.mock.calls.filter(([input]) => String(input instanceof Request ? input.url : input).includes('/restore'));
    expect(restores).toHaveLength(1);
  });

  it('keeps the card when the gateway would not delete it', async () => {
    stubLibrary(['one'], [], { 'POST /api/rpg/sessions/one/delete': () => new Response('{}', { status: 500 }) });
    openAll();
    await campaigns();
    choose('Campaign one', 'Delete');
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Campaign one/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument();
  });

  it('brings back a recently deleted one, and says so when it is gone for good', async () => {
    stubLibrary(['one'], ['old', 'older'], {
      'POST /api/rpg/sessions/older/restore': () => new Response(JSON.stringify({ detail: { message: 'This campaign is gone for good. It was deleted too long ago.' } }), { status: 404 }),
    });
    openAll();
    expect(await screen.findByRole('list', { name: 'Deleted campaigns' })).toHaveTextContent('Gone for good tomorrow');
    fireEvent.click(screen.getByRole('button', { name: 'Bring back Campaign older' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('This campaign is gone for good.');
    fireEvent.click(screen.getByRole('button', { name: 'Bring back Campaign old' }));
    expect(await screen.findByRole('button', { name: 'More for Campaign old' })).toBeInTheDocument();
  });

  it('saves a campaign to a file, and enters one it imports', async () => {
    const saved = { package_type: 'rpg_save_package', campaign: {}, transfer: {} };
    const fetchMock = stubLibrary(['one'], [], {
      'GET /api/rpg/sessions/one/export': () => saved,
      'POST /api/rpg/sessions/import': () => ({ ok: true, session_id: 'imported', session: {} }),
    });
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:campaign'), revokeObjectURL: vi.fn() }));
    const clicked = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    const { onEnterCampaign } = openAll();
    await campaigns();
    choose('Campaign one', 'Save to a file');
    expect(await screen.findByText('Campaign one is saved to a file.')).toBeInTheDocument();
    expect(clicked).toHaveBeenCalledTimes(1);

    fireEvent.change(screen.getByLabelText('Import a campaign file'), {
      target: { files: [new File([JSON.stringify(saved)], 'one.omnix-campaign.json', { type: 'application/json' })] },
    });
    await waitFor(() => expect(onEnterCampaign).toHaveBeenCalledWith({ id: 'imported' }));
    expect(fetchMock).toHaveBeenCalled();
  });

  it('closes a card’s menu on Escape', async () => {
    stubLibrary(['one']);
    openAll();
    await campaigns();
    const more = screen.getByRole('button', { name: 'More for Campaign one' });
    fireEvent.click(more);
    fireEvent.keyDown(screen.getByRole('button', { name: 'Rename' }), { key: 'Escape' });
    expect(screen.queryByRole('button', { name: 'Rename' })).not.toBeInTheDocument();
    expect(more).toHaveFocus();
  });
});
