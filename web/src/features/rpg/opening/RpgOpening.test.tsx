import { QueryClient } from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { omnixModules, type OmnixModuleDefinition } from '../../../app/modules';
import { renderWithProviders, stubGateway } from '../../../test/renderWithProviders';
import { titleAnswer, titleCard } from '../../../test/rpgTitleCards';
import type { RpgTitleCard } from '../api/rpgTitleClient';
import { RpgOpening } from './RpgOpening';
import { readFrontCard, readOpeningMemory, writeFrontCard, writeOpeningMemory } from './openingMemory';

const rpgModule = omnixModules.find((entry) => entry.id === 'rpg') as OmnixModuleDefinition;
const [one, two] = [titleCard('one'), titleCard('two')];

type Routes = Parameters<typeof stubGateway>[0];

/** The gateway with these campaigns: their cards, their recaps and their own reads. */
function stubCampaigns(cards: RpgTitleCard[], routes: Routes = {}) {
  const session = (id: string) => ({ ok: true, session: { session_id: id, title: `Campaign ${id}`, state: {} } });
  return stubGateway({
    '/api/rpg/title': ({ url }) => titleAnswer(cards, url.searchParams.get('campaign_id') ?? ''),
    '/api/rpg/sessions': () => ({ sessions: [], diagnostics: [] }),
    ...Object.fromEntries(cards.flatMap(({ id }) => [
      [`/api/rpg/title/${id}/recap`, () => ({ ok: true, campaign_id: id, recap: `What happened to ${id}.` })],
      [`/api/rpg/sessions/${id}`, () => session(id)],
      [`POST /api/rpg/sessions/${id}/resume`, () => ({ ok: true })],
    ])),
    ...routes,
  });
}

function requests(fetchMock: ReturnType<typeof stubGateway>, part: string) {
  return fetchMock.mock.calls.map(([input]) => new URL(input instanceof Request ? input.url : String(input), 'http://localhost').pathname)
    .filter((path) => path.includes(part));
}

const open = () => renderWithProviders(<RpgOpening module={rpgModule} />, { route: '/rpg' });
const front = () => screen.findByRole('button', { name: 'Enter the world' });
const playScreen = () => document.querySelector('.rpg-workstation');

// The play screen's code is a chunk of its own: loading it is not what these tests time.
beforeAll(async () => { await import('../RpgWorkspace'); await import('./RpgWorldsPage'); });

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  window.localStorage.clear();
  window.sessionStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  window.history.replaceState(null, '', '/');
});

describe('what the RPG opens with', () => {
  it('runs nothing of the campaign before it is entered, and resumes an absence once after', async () => {
    const fetchMock = stubCampaigns([one, two]);
    open();

    const enter = await front();
    expect(screen.getByRole('heading', { level: 1, name: 'Campaign one' })).toBeInTheDocument();
    expect(await screen.findByText('What happened to one.')).toBeInTheDocument();
    expect(screen.getByText('Place one · Day 4, evening')).toBeInTheDocument();
    expect(enter).toHaveFocus();
    expect(playScreen()).toBeNull();
    expect(requests(fetchMock, '/api/rpg/sessions')).toEqual([]);

    fireEvent.click(enter);
    await waitFor(() => expect(playScreen()).not.toBeNull());
    await waitFor(() => expect(requests(fetchMock, '/resume')).toEqual(['/api/rpg/sessions/one/resume']));
    expect(readOpeningMemory()).toMatchObject({ at: 'campaign', id: 'one' });
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Omnix RPG title screen' })).toBeNull(), { timeout: 4000 });
    expect(requests(fetchMock, '/resume')).toHaveLength(1);
  });

  it('changes everything together with another card, enters nothing, and keeps a late recap to its own card', async () => {
    let tellOne: (value: unknown) => void = () => undefined;
    const fetchMock = stubCampaigns([one, two], {
      '/api/rpg/title/one/recap': () => new Promise((resolve) => { tellOne = resolve; }),
    });
    open();
    await front();

    const cards = within(screen.getByRole('region', { name: 'Your campaigns' }));
    fireEvent.click(cards.getByRole('button', { name: /Hero two/ }));
    expect(screen.getByRole('heading', { level: 1, name: 'Campaign two' })).toBeInTheDocument();
    expect(cards.getByRole('button', { name: /Hero two/ })).toHaveAttribute('aria-pressed', 'true');
    expect(await screen.findByText('What happened to two.')).toBeInTheDocument();

    await act(async () => { tellOne({ ok: true, campaign_id: 'one', recap: 'What happened to one.' }); });
    expect(screen.queryByText('What happened to one.')).toBeNull();
    expect(readFrontCard()).toBe('two');
    expect(readOpeningMemory()).toBeNull();
    expect(requests(fetchMock, '/api/rpg/sessions')).toEqual([]);
  });

  it('goes back to the campaign a tab was in a moment ago, though it is beyond the newest cards', async () => {
    const older = titleCard('older', { last_played: new Date(Date.now() - 60_000).toISOString() });
    const fetchMock = stubCampaigns([1, 2, 3, 4, 5].map((n) => titleCard(`new-${n}`)).concat(older));
    writeOpeningMemory({ at: 'campaign', id: 'older', seen: Date.now() - 60_000 });
    open();

    await waitFor(() => expect(playScreen()).not.toBeNull());
    expect(requests(fetchMock, '/api/rpg/sessions/')).toContain('/api/rpg/sessions/older');
    expect(requests(fetchMock, '/resume')).toEqual([]);  // played a minute ago: no absence
    expect(screen.queryByRole('button', { name: 'Enter the world' })).toBeNull();
  });

  it('counts an absence once, though Omnix still has the answer from before the play', async () => {
    let played = one.last_played;
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const fetchMock = stubCampaigns([], {
      '/api/rpg/title': ({ url }) => titleAnswer([{ ...one, last_played: played }], url.searchParams.get('campaign_id') ?? ''),
      '/api/rpg/sessions/one': () => ({ ok: true, session: { session_id: 'one', title: 'Campaign one', state: {} } }),
      'POST /api/rpg/sessions/one/resume': () => { played = new Date().toISOString(); return { ok: true }; },
    });
    const visit = () => renderWithProviders(<RpgOpening module={rpgModule} />, { route: '/rpg', queryClient });
    const first = visit();
    fireEvent.click(await front());
    await waitFor(() => expect(requests(fetchMock, '/resume')).toHaveLength(1));
    first.unmount();

    visit();
    await waitFor(() => expect(playScreen()).not.toBeNull());
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 50)); });
    expect(requests(fetchMock, '/resume')).toHaveLength(1);
  });

  it('enters no campaign that is not this player\'s to enter, whatever the tab remembers', async () => {
    const fetchMock = stubCampaigns([one]);
    writeOpeningMemory({ at: 'campaign', id: 'somebody-elses', seen: Date.now() });
    writeFrontCard('somebody-elses');
    open();

    await front();
    expect(playScreen()).toBeNull();
    expect(readOpeningMemory()).toEqual({ at: 'title' });
    expect(requests(fetchMock, '/api/rpg/sessions')).toEqual([]);
  });

  it('stays on the title screen when that is what they chose, with their card in front', async () => {
    stubCampaigns([one, two]);
    writeOpeningMemory({ at: 'title' });
    writeFrontCard('two');
    open();

    await front();
    expect(screen.getByRole('heading', { level: 1, name: 'Campaign two' })).toBeInTheDocument();
    expect(playScreen()).toBeNull();
  });

  it('comes back to the title screen from play, and asks for the cards anew', async () => {
    const fetchMock = stubCampaigns([one]);
    open();
    fireEvent.click(await front());
    fireEvent.click(await screen.findByRole('button', { name: 'Title screen' }));

    await front();
    expect(playScreen()).toBeNull();
    expect(readOpeningMemory()).toEqual({ at: 'title' });
    expect(requests(fetchMock, '/api/rpg/title').filter((path) => path === '/api/rpg/title')).toHaveLength(2);
  });

  it('says why a campaign could not be opened, and gives the button back', async () => {
    stubCampaigns([one], { '/api/rpg/sessions/one': () => Response.json({ detail: 'session_not_found' }, { status: 404 }) });
    open();
    fireEvent.click(await front());

    expect(await screen.findByText(/You are still on the title screen\./)).toHaveAttribute('role', 'alert');
    expect(playScreen()).toBeNull();
    expect(await front()).toBeEnabled();
    expect(readOpeningMemory()).toEqual({ at: 'title' });
  });

  it('offers to try again when the title cannot be read, and enters nothing by itself', async () => {
    let isDown = true;
    stubCampaigns([one], {
      '/api/rpg/title': ({ url }) => (isDown
        ? Response.json({ detail: 'down' }, { status: 503 })
        : titleAnswer([one], url.searchParams.get('campaign_id') ?? '')),
    });
    writeOpeningMemory({ at: 'campaign', id: 'one', seen: Date.now() });
    open();

    expect(await screen.findByRole('alert')).toHaveTextContent('Your campaigns could not be read.');
    isDown = false;
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await front();
    expect(playScreen()).toBeNull();
  });

  it('does not take a player who deleted every campaign for a new one', async () => {
    stubCampaigns([], { '/api/rpg/title': () => ({ ...titleAnswer([]), state: 'only_deleted' }) });
    open();

    expect(await screen.findByText('You have no campaign open.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Enter the world' })).toBeNull();
    expect(screen.getByRole('button', { name: 'New campaign' })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: 'Quick start' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Who are you?' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Title screen' }));
    expect(await screen.findByText('You have no campaign open.')).toBeInTheDocument();
  });

  it('brings a deleted campaign back to the title screen', async () => {
    let isBack = false;
    const deleted = titleCard('one', { days_left: 3 });
    stubCampaigns([one], {
      '/api/rpg/title': () => (isBack ? titleAnswer([one], 'one') : { ...titleAnswer([]), state: 'only_deleted', cards: [deleted] }),
      'POST /api/rpg/sessions/one/restore': () => { isBack = true; return { ok: true, card: one }; },
    });
    open();
    expect(await screen.findByRole('list', { name: 'Deleted campaigns' })).toHaveTextContent('3 days left');
    fireEvent.click(screen.getByRole('button', { name: 'Bring back Campaign one' }));
    await front();
    expect(screen.getByRole('heading', { level: 1, name: 'Campaign one' })).toBeInTheDocument();
  });

  it('opens all campaigns, and plays one from there', async () => {
    // The list says it was played long ago; it was played a moment ago, in another tab.
    const listed = [one, titleCard('two', { last_played: new Date(Date.now() - 86_400_000).toISOString() })];
    const fetchMock = stubCampaigns([one, titleCard('two', { last_played: new Date().toISOString() })], {
      '/api/rpg/title/campaigns': ({ url }) => ({ ok: true, total: 2, next: '', cards: url.searchParams.get('deleted') === 'true' ? [] : listed }),
    });
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'All campaigns' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'All campaigns' })).toHaveFocus();
    fireEvent.click(screen.getByRole('button', { name: 'Title screen' }));
    fireEvent.click(await screen.findByRole('button', { name: 'All campaigns' }));
    fireEvent.click(await screen.findByRole('button', { name: /^Campaign two/ }));
    await waitFor(() => expect(playScreen()).not.toBeNull());
    expect(readFrontCard()).toBe('two');
    expect(requests(fetchMock, '/resume')).toEqual([]);
  });

  it('opens the worlds with no campaign, and a world being edited after a reload', async () => {
    stubCampaigns([], { '/api/rpg/worlds': () => ({ ok: true, worlds: [] }) });
    const first = open();
    fireEvent.click(await screen.findByRole('button', { name: 'Worlds' }));
    fireEvent.click(await screen.findByRole('button', { name: /Back to the title screen/ }));
    expect(await screen.findByRole('button', { name: 'Worlds' })).toBeInTheDocument();
    first.unmount();

    window.history.replaceState(null, '', '/rpg?rpg-world=world%3Aone&section=overview');
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Back to Worlds' }));
    expect(await screen.findByRole('button', { name: 'Back to the title screen' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Omnix RPG title screen' })).toBeNull();
  });
});
