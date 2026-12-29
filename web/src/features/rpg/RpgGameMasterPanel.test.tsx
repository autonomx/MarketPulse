import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../../test/renderWithProviders';
import { RpgGameMasterPanel } from './RpgGameMasterPanel';

vi.mock('./api/rpgDirectorClient', () => ({
  rpgDirectorClient: {
    campaign: async () => ({ ok: true, session_id: 'campaign:test', drafts: [], stories: {}, sizes: {} }),
  },
}));

type Call = { url: string; body: unknown };

/** The gateway as the panel sees it: the game master's log and standing wishes, its answers, and turns. */
function stubGateway(calls: Call[], wishes: Record<string, string> = {}, directions: unknown[] = []) {
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const isRequest = typeof input === 'object' && 'method' in input;
    const method = (isRequest ? (input as Request).method : init?.method) ?? 'GET';
    const raw = isRequest ? (input as Request).url : String(input);
    const url = decodeURIComponent(raw.replace(/^https?:\/\/[^/]+/, ''));
    const text = method === 'POST' ? (isRequest ? await (input as Request).clone().text() : String(init?.body ?? '')) : '';
    const body = text ? JSON.parse(text) : undefined;
    calls.push({ url: `${method} ${url}`, body });
    if (method === 'GET') {
      return new Response(JSON.stringify({ ok: true, session_id: 'campaign:test', entries: [], wishes, directions }), { status: 200 });
    }
    if (url.endsWith('/game-master')) {
      return new Response(JSON.stringify({
        ok: true, session_id: 'campaign:test',
        entry: { id: 1, question: 'I want more danger.', answer: 'Then the road will bite harder.', withheld: false,
                 wish: { kind: 'danger', value: 'more' } },
      }), { status: 200 });
    }
    if ((body as { direction?: { text?: string } } | undefined)?.direction?.text === 'A fourth.') {
      return new Response(JSON.stringify({ detail: { ok: false, error: 'direction_refused',
        detail: 'That direction no longer stands.' } }), { status: 409 });
    }
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  }));
}

describe('RpgGameMasterPanel', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it('asks the game master, shows its answer, and offers its wish as a card to confirm', async () => {
    const calls: Call[] = [];
    stubGateway(calls);

    renderWithProviders(<RpgGameMasterPanel sessionId="campaign:test" />);
    fireEvent.click(screen.getByRole('tab', { name: 'Ask' }));
    expect(screen.getByText('No questions yet.')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Ask the game master'), { target: { value: 'I want more danger.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Ask' }));

    await waitFor(() => expect(screen.getByText(/Then the road will bite harder/)).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'Note: more danger?' }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Noted: more danger.'));
    const turn = calls.find((call) => call.url === 'POST /api/rpg/sessions/campaign:test/turn');
    expect(turn?.body).toEqual({ command: 'Note: more danger.', preference: { kind: 'danger', value: 'more' } });
    // The wish now holds: its card says so and cannot note it twice.
    expect(screen.getByRole('button', { name: 'Noted: more danger' })).toBeDisabled();
  });

  it('opens on the tab last chosen, moves between tabs by arrow key, and counts what stands in each', async () => {
    window.localStorage.setItem('omnix:rpg:game-master-tab', 'ask');
    stubGateway([], {}, [
      { id: 'direction:1', text: 'A chase.', status: 'waiting' },
      { id: 'direction:2', text: 'Rain.', status: 'done', taken_turn: 3 },
    ]);
    renderWithProviders(<RpgGameMasterPanel sessionId="campaign:test" />);

    const ask = screen.getByRole('tab', { name: 'Ask' });
    expect(ask).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel', { name: 'Ask' })).toBeVisible();
    expect(screen.queryByRole('group', { name: 'Pace' })).not.toBeInTheDocument();  // hidden with its tab

    fireEvent.keyDown(ask, { key: 'ArrowRight' });  // past the last tab, back to the first
    const direct = screen.getByRole('tab', { name: 'Direct' });
    expect(direct).toHaveAttribute('aria-selected', 'true');
    expect(direct).toHaveFocus();
    expect(window.localStorage.getItem('omnix:rpg:game-master-tab')).toBe('direct');
    await waitFor(() => expect(direct.querySelector('.rpg-gm-tab-count')).toHaveTextContent('1'));  // only the one standing

    fireEvent.keyDown(direct, { key: 'End' });
    expect(screen.getByRole('tab', { name: 'Ask' })).toHaveFocus();
  });

  it('shows the wishes standing, takes one back as usual, and holds the quests the player writes', async () => {
    const calls: Call[] = [];
    stubGateway(calls, { pace: 'faster' });
    const onApplied = vi.fn();

    renderWithProviders(<RpgGameMasterPanel sessionId="campaign:test" onApplied={onApplied} />);

    const pace = screen.getByRole('group', { name: 'Pace' });
    await waitFor(() => expect(pace.querySelector('[aria-pressed="true"]')).toHaveTextContent('Faster'));
    expect(screen.getByRole('group', { name: 'Danger' }).querySelector('[aria-pressed="true"]')).toHaveTextContent('As usual');
    fireEvent.click(within(pace).getByRole('button', { name: 'Faster' }));  // already held: no turn
    expect(calls.some((call) => call.url.startsWith('POST'))).toBe(false);

    fireEvent.click(screen.getByRole('tab', { name: 'Your quests' }));
    expect(await screen.findByRole('button', { name: 'Write a quest' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Direct' }));

    fireEvent.click(within(pace).getByRole('button', { name: 'As usual' }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Noted: the usual pace.'));
    const turn = calls.find((call) => call.url === 'POST /api/rpg/sessions/campaign:test/turn');
    expect(turn?.body).toEqual({ command: 'Note: the usual pace.', preference: { kind: 'pace', value: 'usual' } });
    expect(pace.querySelector('[aria-pressed="true"]')).toHaveTextContent('As usual');
    expect(onApplied).toHaveBeenCalled();
  });

  it('gives the game master a direction, shows where each stands, and withdraws one', async () => {
    const calls: Call[] = [];
    stubGateway(calls, {}, [
      { id: 'direction:2', text: 'I want to meet Liora again.', status: 'could_not', reason: 'No one knows where she went.' },
      { id: 'direction:1', text: 'A chase.', status: 'done', taken_turn: 4 },
    ]);
    const onApplied = vi.fn();
    renderWithProviders(<RpgGameMasterPanel sessionId="campaign:test" onApplied={onApplied} />);

    const list = await screen.findByRole('list', { name: 'Your directions' });
    expect(within(list).getByText('Could not yet: No one knows where she went.')).toBeInTheDocument();
    expect(within(list).getByText('Done on turn 4')).toBeInTheDocument();
    expect(within(list).getAllByRole('button', { name: 'Withdraw' })).toHaveLength(1);  // only a standing one

    fireEvent.change(screen.getByRole('textbox', { name: 'Tell the game master what you want next' }), { target: { value: ' Make it rain. ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Give direction' }));
    await waitFor(() => expect(onApplied).toHaveBeenCalledTimes(1));
    const turns = calls.filter((call) => call.url === 'POST /api/rpg/sessions/campaign:test/turn').map((call) => call.body);
    expect(turns).toEqual([{ command: 'A direction for the game master.', direction: { text: 'Make it rain.' } }]);

    fireEvent.click(within(list).getByRole('button', { name: 'Withdraw' }));
    await waitFor(() => expect(onApplied).toHaveBeenCalledTimes(2));
    const posted = calls.filter((call) => call.url === 'POST /api/rpg/sessions/campaign:test/turn');
    expect(posted.at(-1)?.body).toEqual({ command: 'Withdraw that direction.', direction: { withdraw: 'direction:2' } });

    fireEvent.change(screen.getByRole('textbox', { name: 'Tell the game master what you want next' }), { target: { value: 'A fourth.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Give direction' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('That direction no longer stands.');
  });
});
