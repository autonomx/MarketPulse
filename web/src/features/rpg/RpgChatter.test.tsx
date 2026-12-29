import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../../test/renderWithProviders';
import type { RpgChatterConversation, RpgChatterView } from './api/rpgChatterClient';
import { RpgAroundYou } from './RpgAroundYou';
import { RpgChatterNow } from './RpgChatter';
import { resetRpgChatterSettingsForTests, setRpgChatterAnnounce, setRpgChatterEvery } from './rpgChatterSettings';
import { ARRIVING_MS } from './rpgChatterPlayer';
import { IDLE_MS, TYPING_MS } from './rpgPresence';
import { receiveFromRpgTab } from './rpgTabs';
import { chatterCost, ChatterSettings, chatterUsed } from './RpgTalkSettings';
import { chatterTrouble } from './rpgChatterView';
import { beginRpgTurnUiSubmission, completeRpgTurnUiSubmission, resetRpgTurnUiStoreForTests } from './rpgTurnUiStore';
import type { RpgChatterScene } from './useRpgChatter';

const client = vi.hoisted(() => ({ make: vi.fn(), now: vi.fn(), view: vi.fn() }));
const aroundYou = vi.hoisted(() => vi.fn());
const call = vi.hoisted(() => ({ open: false }));

vi.mock('./api/rpgChatterClient', () => ({ rpgChatterClient: client }));
vi.mock('./api/rpgTalkClient', () => ({ rpgTalkClient: { aroundYou } }));
vi.mock('../assistant', () => ({ useLiveCallOpen: () => call.open, liveCallOpen: () => call.open }));

const talk = (id: number, ...lines: string[]): RpgChatterConversation => ({
  id, revision: 7, place_id: 'inn', thread: 0,
  speakers: [{ npc_id: 'npc:liora', name: 'Liora' }, { npc_id: 'npc:orik', name: 'Orik' }],
  lines: lines.map((text, index) => (index % 2
    ? { npc_id: 'npc:orik', name: 'Orik', text } : { npc_id: 'npc:liora', name: 'Liora', text })),
});
const VIEW: RpgChatterView = {
  ok: true, recent: [], hour: { calls: 0, tokens: 0, estimated: false }, ceiling: null, pause: null,
  model: { ready: true, local: false, cannot_stop: false },
};
const SCENE: RpgChatterScene = { place: 'The Inn', moment: 't1', busy: false };
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const card = (scene = SCENE) => <RpgAroundYou scene={scene} sessionId="c1" />;

describe('chatter on the play screen', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: false });
    window.localStorage.clear();
    resetRpgChatterSettingsForTests();
    resetRpgTurnUiStoreForTests();
    call.open = false;
    aroundYou.mockReset().mockResolvedValue({ shown: false, threads: [] });
    client.view.mockReset().mockResolvedValue(VIEW);
    client.now.mockReset().mockResolvedValue({ ok: true, held: false, revision: 7 });
    client.make.mockReset().mockResolvedValue({ ok: true, conversation: talk(3, 'You snored again.', 'I never do.'), reason: '' });
  });
  afterEach(() => vi.useRealTimers());

  it('shows a conversation a line at a time, then keeps its last line, and the ones before under Earlier', async () => {
    client.view.mockResolvedValue({ ...VIEW, recent: [talk(2, 'Morning.', 'Is it?'), talk(3, 'You snored again.', 'I never do.')] });
    const { container } = renderWithProviders(card());
    await pass(ARRIVING_MS + 3000);
    const now = container.querySelector('.rpg-chatter-now') as HTMLElement;
    expect(client.make).toHaveBeenCalledTimes(1);
    expect(within(now).getByText(/You snored again|I never do/)).toBeTruthy();
    await pass(5000);
    expect(now).toHaveTextContent('I never do.');
    expect(now).not.toHaveTextContent('You snored again.');  // one at a time
    const earlier = container.querySelector('.rpg-chatter-earlier') as HTMLDetailsElement;
    expect(earlier.open).toBe(false);  // folded: nothing opens by itself
    expect(earlier).toHaveTextContent('Morning.');
    expect(earlier).not.toHaveTextContent('snored');  // what is on screen isn't there twice
    expect(document.activeElement).toBe(document.body);
  });

  it('is joined as far as it was shown, said to the one who spoke last, and waits while the player types', async () => {
    const onJoinChatter = vi.fn();
    const joined = (scene: RpgChatterScene) => <RpgAroundYou onJoinChatter={onJoinChatter} scene={scene} sessionId="c1" />;
    client.make.mockResolvedValue({ ok: true, conversation: talk(3, 'You snored again.', 'I never do.', 'Nightly.'), reason: '' });
    const { rerender } = renderWithProviders(joined(SCENE));
    expect(screen.queryByRole('button', { name: 'Join in' })).toBeNull();  // nothing to join yet
    await pass(ARRIVING_MS + 200);
    while (!document.querySelector('.rpg-chatter-now')?.textContent?.includes('I never do.')) await pass(500);
    fireEvent.click(screen.getByRole('button', { name: 'Join in' }));
    expect(onJoinChatter).toHaveBeenCalledWith('npc:orik', { id: 3, lines: 2 });

    rerender(joined({ ...SCENE, joining: true }));
    await pass(120_000);
    expect(document.querySelector('.rpg-chatter-now')).toHaveTextContent('I never do.');  // the third line never came
    expect(client.make).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: 'Join in' })).toBeNull();

    rerender(joined({ ...SCENE, moment: 't2' }));  // the hero spoke: what was said before can't be joined any more
    await pass(100);
    expect(screen.queryByRole('button', { name: 'Join in' })).toBeNull();
  });

  it('is off for a guest until they choose, and off when the player says so', async () => {
    client.view.mockResolvedValue({ ...VIEW, ceiling: { limit: 60, used: 0 } });
    renderWithProviders(card());
    await pass(120_000);
    expect(client.make).not.toHaveBeenCalled();
    expect(screen.queryByLabelText('Around you')).toBeNull();
    act(() => setRpgChatterEvery('10'));
    await pass(ARRIVING_MS + 2500);
    expect(client.make).toHaveBeenCalledTimes(1);
    act(() => setRpgChatterEvery('off'));
    await pass(120_000);
    expect(client.make).toHaveBeenCalledTimes(1);
  });

  it.each<[string, () => void]>([
    ['a live call', () => { call.open = true; }],
    ['a turn on its way', () => beginRpgTurnUiSubmission({ sessionId: 'c1', submissionId: 's1', command: 'Look' })],
    ['a roll offered', () => {
      beginRpgTurnUiSubmission({ sessionId: 'c1', submissionId: 's1', command: 'Sneak' });
      completeRpgTurnUiSubmission({ sessionId: 'c1', submissionId: 's1', payload: {
        turn_taken: false, roll_offer: { label: 'Sneak' } as never } });
    }],
    ['talk that matters being written', () => aroundYou.mockResolvedValue({ shown: true, threads: [{
      id: 'talk:1', place: 'inn', place_name: 'The Inn', minute: 1, kind: 'news', lead_speaker: 'a', gist: 'A tells B.',
      speakers: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }], learns: true, work: false, lead: '', state: 'pending', lines: [],
    }] })],
    ['a hidden tab', () => vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')],
  ])('waits for %s', async (_what, hold) => {
    hold();
    renderWithProviders(card());
    await pass(180_000);
    expect(client.make).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });

  it('waits for a fight or a turn the screen knows of, and cuts what is being said', async () => {
    const { container, rerender } = renderWithProviders(card());
    await pass(ARRIVING_MS + 500);
    const live = () => container.querySelector('.rpg-chatter')?.getAttribute('data-live');
    expect(live()).toBe('true');
    rerender(card({ ...SCENE, busy: true }));
    expect(live()).toBeNull();
    expect(container.querySelector('.rpg-chatter-now')).toHaveTextContent('You snored again.');  // it stays to be read
    await pass(180_000);
    expect(client.make).toHaveBeenCalledTimes(1);
  });

  it('stops after five idle minutes and goes on when the player is back', async () => {
    renderWithProviders(card());
    await pass(IDLE_MS + 1000);
    const asked = client.make.mock.calls.length;
    expect(asked).toBeGreaterThan(2);
    await pass(IDLE_MS);
    expect(client.make).toHaveBeenCalledTimes(asked);
    fireEvent.keyDown(window, { key: 'Shift' });
    await pass(90_000);
    expect(client.make.mock.calls.length).toBeGreaterThan(asked);
  });

  it('waits while the player types only when the model runs on this computer', async () => {
    const typing = async () => {
      for (let second = 0; second < 90; second += 5) {
        fireEvent.input(screen.getByRole('textbox'), { target: { value: `walk ${second}` } });
        await pass(5000);
      }
    };
    client.view.mockResolvedValue({ ...VIEW, model: { ready: true, local: true, cannot_stop: false } });
    const { unmount } = renderWithProviders(<>{card()}<input type="text" /></>);
    await typing();
    const before = client.make.mock.calls.length;
    expect(before).toBeLessThanOrEqual(1);  // at most the one before the first key
    await pass(TYPING_MS);
    await pass(90_000);
    expect(client.make.mock.calls.length).toBeGreaterThan(before);
    unmount();
    client.make.mockClear();
    client.view.mockResolvedValue(VIEW);
    renderWithProviders(<>{card()}<input type="text" /></>);
    await typing();
    expect(client.make).toHaveBeenCalled();
  });

  it('a turn in another tab stops it here at once', async () => {
    const { container } = renderWithProviders(card());
    await pass(ARRIVING_MS + 500);
    act(() => receiveFromRpgTab({ first: 'turn', sessionId: 'another' }));
    expect(container.querySelector('.rpg-chatter[data-live]')).not.toBeNull();
    act(() => receiveFromRpgTab({ first: 'turn', sessionId: 'c1' }));
    expect(container.querySelector('.rpg-chatter[data-live]')).toBeNull();
  });

  it('shows the whole conversation so far when asked, as it goes on, and remembers it', async () => {
    const { container, unmount } = renderWithProviders(card());
    await pass(ARRIVING_MS + 500);
    const now = () => container.querySelector('.rpg-chatter-now') as HTMLElement;
    fireEvent.click(within(now()).getByRole('button', { name: 'Show the whole conversation' }));
    expect(within(now()).getAllByRole('listitem')).toHaveLength(1);  // nothing is shown before it is said
    await pass(5000);
    expect(within(now()).getAllByRole('listitem').map((row) => row.textContent)).toEqual([
      expect.stringContaining('You snored again.'), expect.stringContaining('I never do.')]);
    unmount();
    resetRpgChatterSettingsForTests();  // a reload
    const again = renderWithProviders(card());
    await pass(ARRIVING_MS + 3000);
    fireEvent.click(again.getByRole('button', { name: 'Show only the last line' }));
    expect(again.container.querySelector('.rpg-chatter-now ol')).toBeNull();
  });

  it('says why it is quiet', async () => {
    client.make.mockResolvedValue({ ok: true, conversation: null, reason: 'no_one' });
    const { container, rerender } = renderWithProviders(card());
    await pass(1000);
    const now = container.querySelector('.rpg-chatter-now') as HTMLElement;
    expect(now).toHaveTextContent('No one near you is talking just now.');
    await pass(ARRIVING_MS);
    expect(now).toHaveTextContent('No two people here are free to talk just now.');
    rerender(card({ ...SCENE, moment: 't2' }));  // somebody may have come
    expect(now).toHaveTextContent('No one near you is talking just now.');
    client.view.mockResolvedValue({ ...VIEW, model: { ...VIEW.model, ready: false } });
    rerender(card({ ...SCENE, moment: 't3' }));
    await pass(1000);
    expect(now).toHaveTextContent('Nobody chats yet: no language model is set up.');
  });

  it('a tab that is closed or reloaded stops it', async () => {
    const { container } = renderWithProviders(card());
    await pass(ARRIVING_MS + 500);
    expect(container.querySelector('.rpg-chatter[data-live]')).not.toBeNull();
    act(() => void window.dispatchEvent(new Event('pagehide')));
    expect(container.querySelector('.rpg-chatter[data-live]')).toBeNull();
  });

  it('a voice the player listens to in another tab keeps it quiet for as long as it is heard', async () => {
    renderWithProviders(card());
    for (let second = 0; second < 120; second += 2) {
      act(() => receiveFromRpgTab({ first: 'voice', sessionId: '' }));
      await pass(2000);
    }
    expect(client.make).not.toHaveBeenCalled();
    await pass(90_000);
    expect(client.make).toHaveBeenCalled();
  });

  it('never reads the lines to a screen reader, and says once that people are talking if asked to', async () => {
    const { container } = renderWithProviders(card());
    await pass(ARRIVING_MS + 500);
    expect(container.querySelector('[aria-live], [role="status"], [role="log"]')).toBeNull();
    act(() => setRpgChatterAnnounce(true));
    expect(screen.getByRole('status')).toHaveTextContent('Two people are talking nearby');
    expect(screen.getByRole('status')).not.toHaveTextContent('snored');
  });

  it('on a phone it is one line that opens on a tap', async () => {
    renderWithProviders(card());
    await pass(ARRIVING_MS + 500);
    const strip = screen.getByRole('button', { name: /Liora You snored again/ });
    expect(strip).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(strip);
    expect(strip).toHaveAttribute('aria-expanded', 'true');
  });
});

describe('chatter\'s settings', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetRpgChatterSettingsForTests();
    client.view.mockReset();
  });

  it('says what a choice costs, what the last hour used, and where a guest\'s hour ends', async () => {
    const guest = { ...VIEW, ceiling: { limit: 60, used: 12 }, hour: { calls: 12, tokens: 28_400, estimated: true } };
    expect(chatterCost('60', VIEW)).toBe('About 50 short requests an hour while you play.');
    expect(chatterCost('10', guest)).toBe('You will reach your 60 an hour, and then it rests.');
    expect(chatterCost('off', guest)).toBe('');
    expect(chatterUsed(guest)).toBe('In the last hour: 12 requests, about 28,400 tokens.');
    expect(chatterUsed(VIEW)).toBe('');
  });

  it('says why nobody talks', () => {
    expect(chatterTrouble({ ...VIEW, pause: { seconds: 40, why: 'limit' } })).toBe('Paused: the model’s limit was reached.');
    expect(chatterTrouble({ ...VIEW, model: { ready: true, local: true, cannot_stop: true } })).toContain('can’t be stopped');
    expect(chatterTrouble({ ...VIEW, ceiling: { limit: 60, used: 60 } })).toContain('used up');
    expect(chatterTrouble(VIEW)).toBe('');
  });

  it('holds at once and is kept on this device', async () => {
    client.view.mockResolvedValue(VIEW);
    renderWithProviders(<ChatterSettings sessionId="c1" />);
    await waitFor(() => expect(screen.getByRole('radio', { name: '1 minute' })).toBeChecked());
    fireEvent.click(screen.getByRole('radio', { name: '10 seconds' }));
    expect(screen.getByRole('radio', { name: '10 seconds' })).toBeChecked();
    expect(window.localStorage.getItem('omnix:rpg:chatter-every')).toBe('10');
    expect(screen.getByText(/About 160 short requests/)).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: 'Off', checked: false }));
    expect(screen.queryByRole('radiogroup', { name: 'Tell a screen reader when chatter begins' })).toBeNull();
  });
});

describe('chatter with something going between the two (undertakings.md, 8)', () => {
  it('shows code\'s cue with Listen closer, which names the two; and no cue, no button', () => {
    const listen = vi.fn();
    const shown = { conversation: { ...talk(9, 'Busy day.'), cue: 'They lower their voices when you look over.' },
      lines: 1, live: true };
    const { unmount } = renderWithProviders(
      <RpgChatterNow announce={false} onListen={listen} quiet="" shown={shown} />);
    expect(screen.getByText('They lower their voices when you look over.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Listen closer' }));
    expect(listen).toHaveBeenCalledWith(['npc:liora', 'npc:orik']);
    unmount();
    renderWithProviders(<RpgChatterNow announce={false} onListen={listen} quiet="" shown={{ ...shown, conversation: talk(9, 'Busy day.') }} />);
    expect(screen.queryByRole('button', { name: 'Listen closer' })).toBeNull();
  });
});
