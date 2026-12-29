import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../../test/renderWithProviders';
import { latestNarration, RpgStoryScene } from './RpgStoryScene';
import { getRpgTurnUiEntries, resetRpgTurnUiStoreForTests, beginRpgTurnUiSubmission, completeRpgTurnUiSubmission } from './rpgTurnUiStore';
import { previewSessionSummary } from '../../test/rpgUiFixtures';

const TURN = 'interaction:4';
const PATH = `/api/rpg/sessions/live/turns/${TURN}/takes`;
const words = (narration: string) => ({ narration, messages: [], plain_text: narration });
const told = (take: number, narration: string, style = '') => (
  { take, status: 'ready', style, visible_response: words(narration) });

function view(changes: Record<string, unknown> = {}) {
  return { ok: true, session_id: 'live', turn_id: TURN, can_ask: true, reason: '', message: '', chosen: 1, left: 4,
    takes: [told(1, 'Rain on the mill.')], ...changes };
}

class FakeEventSource {
  static last: FakeEventSource | null = null;
  listeners = new Map<string, (event: MessageEvent<string>) => void>();
  closed = false;

  constructor(readonly url: string) {
    FakeEventSource.last = this;
  }

  addEventListener(name: string, listener: (event: MessageEvent<string>) => void) {
    this.listeners.set(name, listener);
  }

  close() {
    this.closed = true;
  }

  /** The server ended the response: a browser reports it as an error, unless the page closed the stream first. */
  end() {
    if (!this.closed) this.listeners.get('error')?.({} as MessageEvent<string>);
  }

  emit(name: string, data: unknown) {
    this.listeners.get(name)?.({ data: JSON.stringify(data) } as MessageEvent<string>);
  }
}

describe('RpgTakes', () => {
  let answers: Record<string, () => Response>;
  let sent: { method: string; path: string; body: unknown }[];

  beforeEach(() => {
    sent = [];
    answers = { GET: () => new Response(JSON.stringify(view())) };
    vi.stubGlobal('EventSource', FakeEventSource);
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = decodeURIComponent(new URL(String(typeof input === 'object' && 'url' in input ? input.url : input), 'http://localhost').pathname);
      if (!path.startsWith(PATH)) return new Response(JSON.stringify({ ok: true, entries: [] }));
      const method = init?.method ?? 'GET';
      sent.push({ method, path, body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined });
      return answers[method]();
    }));
    beginRpgTurnUiSubmission({ sessionId: 'live', submissionId: 'submit:4', command: 'look around' });
    completeRpgTurnUiSubmission({ sessionId: 'live', submissionId: 'submit:4', payload: {
      interaction_id: TURN, visible_response: words('Rain on the mill.'),
      outcome: { presentation: { facts: [{ kind: 'time', text: 'An hour passed' }] } } as never } });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
    resetRpgTurnUiStoreForTests();
  });

  const play = () => renderWithProviders(
    <RpgStoryScene recentEvents={[]}
      selectedSessionSummary={{ ...previewSessionSummary, id: 'live' }} storyMessages={[]}>
      <span />
    </RpgStoryScene>,
  );

  it('tells the latest turn again at a style and shows the new words in the story, the rest of the turn as it was', async () => {
    play();
    const takes = await screen.findByRole('group', { name: 'Tellings of this turn' });
    const style = within(takes).getByRole('combobox', { name: 'How much the new take says' });
    expect(within(style).getAllByRole('option').map((option) => option.textContent)).toEqual(['Vivid', 'Brief', 'Immersive']);
    fireEvent.change(style, { target: { value: 'brief' } });
    answers.POST = () => new Response(JSON.stringify({ ok: true, session_id: 'live', turn_id: TURN, take: 2, style: 'brief',
      submission_id: `take:${TURN}:2`, stream_path: `/api/rpg/sessions/live/submissions/take:${TURN}:2/stream` }));
    answers.PUT = () => new Response(JSON.stringify(view({ chosen: 2, left: 3,
      takes: [told(1, 'Rain on the mill.'), told(2, 'The mill drips.', 'brief')] })));
    fireEvent.click(within(takes).getByRole('button', { name: 'Another take' }));
    await waitFor(() => expect(FakeEventSource.last?.url).toContain(`take:${TURN}:2/stream`));
    expect(within(takes).getByRole('button', { name: 'Telling it again…' })).toBeDisabled();
    expect(sent.find((call) => call.method === 'POST')?.body).toEqual({ style: 'brief' });

    await act(async () => {
      FakeEventSource.last?.emit('take.final', { take: 2 });
      FakeEventSource.last?.end();
    });
    expect(within(takes).getByRole('status')).toBeEmptyDOMElement();
    const story = screen.getByRole('log', { name: 'Conversation' });
    await waitFor(() => expect(story).toHaveTextContent('The mill drips.'));
    expect(sent.find((call) => call.method === 'PUT')).toMatchObject({ path: `${PATH}/choice`, body: { take: 2 } });
    expect(story).not.toHaveTextContent('Rain on the mill.');
    expect(story).toHaveTextContent('look around');
    expect(story).toHaveTextContent('An hour passed');
    expect(FakeEventSource.last?.closed).toBe(true);
    expect(getRpgTurnUiEntries('live').filter((entry) => entry.messageKind === 'narration')).toHaveLength(1);
    expect(window.localStorage.getItem('omnix:rpg:narration-style')).toBeNull(); // the play screen's own style stays

    answers.PUT = () => new Response(JSON.stringify(view({ takes: [told(1, 'Rain on the mill.'), told(2, 'The mill drips.')] })));
    expect(screen.getByRole('button', { name: 'Telling 2' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Telling 1' }));
    await waitFor(() => expect(story).toHaveTextContent('Rain on the mill.'));
  });

  it('says in words why a take was refused, and keeps the words shown', async () => {
    play();
    const takes = await screen.findByRole('group', { name: 'Tellings of this turn' });
    answers.POST = () => new Response(JSON.stringify({ detail: { ok: false, error: 'rpg_take_turn_in_progress',
      message: 'A turn is being played; try again when it is done.' } }), { status: 409 });
    fireEvent.click(within(takes).getByRole('button', { name: 'Another take' }));
    await waitFor(() => expect(within(takes).getByRole('status')).toHaveTextContent('A turn is being played; try again when it is done.'));
    expect(screen.getByRole('log')).toHaveTextContent('Rain on the mill.');

    answers.POST = () => new Response(JSON.stringify({ ok: true, session_id: 'live', turn_id: TURN, take: 2, style: '',
      submission_id: 's', stream_path: '/stream' }));
    FakeEventSource.last = null;
    fireEvent.click(within(takes).getByRole('button', { name: 'Another take' }));
    await waitFor(() => expect(FakeEventSource.last).not.toBeNull());
    await act(async () => (FakeEventSource.last as FakeEventSource | null)?.emit('take.refused', { message: 'The turn keeps its words.' }));
    expect(within(takes).getByRole('status')).toHaveTextContent('The turn keeps its words.');
    expect(sent.some((call) => call.method === 'PUT')).toBe(false);
  });

  it('offers nothing for a turn whose words are part of the record', async () => {
    answers.GET = () => new Response(JSON.stringify(view({ can_ask: false, reason: 'words_of_record', takes: [] })));
    play();
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(screen.queryByRole('group', { name: 'Tellings of this turn' })).toBeNull();
  });

  it('is for the latest turn alone, once its narration is final', () => {
    const line = (interactionId: string, messageKind: string, status = 'complete') => (
      { id: `${interactionId}:${messageKind}`, interactionId, messageKind, status, avatar: 'O', speaker: 'Omnix', text: 'Words.', tone: 'narrator' as const });
    const first = line('interaction:1', 'narration');
    const second = line('interaction:2', 'narration');
    expect(latestNarration([first, second, line('interaction:2', 'outcome')])).toBe(second);
    expect(latestNarration([first, line('interaction:2', 'npc_dialogue')])).toBeUndefined();
    expect(latestNarration([first, line('interaction:2', 'narration', 'pending')])).toBeUndefined();
    expect(latestNarration([])).toBeUndefined();
  });
});
