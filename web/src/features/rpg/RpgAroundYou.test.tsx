import { fireEvent, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../../test/renderWithProviders';
import type { RpgTalkThread } from './api/rpgTalkClient';
import { aroundYouRefetch, gistUnderNames, PENDING_REFETCH_MS, RpgAroundYou, RpgOverheard } from './RpgAroundYou';
import { isUnread, markRead } from './rpgTalkRead';

const aroundYou = vi.fn();
const call = vi.hoisted(() => ({ open: false }));

vi.mock('../assistant', () => ({ useLiveCallOpen: () => call.open }));
const overheard = vi.fn();

vi.mock('./api/rpgTalkClient', () => ({
  rpgTalkClient: {
    aroundYou: (...args: unknown[]) => aroundYou(...args),
    overheard: (...args: unknown[]) => overheard(...args),
  },
}));

const THREAD: RpgTalkThread = {
  id: 'talk:7:loc:grove', place: 'loc:grove', place_name: 'The Grove', minute: 1230, kind: 'hook',
  speakers: [{ id: 'npc:liora', name: 'Liora Fen' }, { id: 'npc:orik', name: 'Orik' }], lead_speaker: 'npc:liora',
  gist: 'Liora Fen tells Orik the ferry stopped running last spring.', learns: true, work: false, lead: 'pending',
  state: 'written',
  lines: [{ speaker: 'npc:liora', text: 'The ferry stopped running last spring.' }, { speaker: 'npc:orik', text: 'Since spring?' }],
};

describe('RpgAroundYou', () => {
  beforeEach(() => {
    window.localStorage.clear();
    aroundYou.mockReset();
    overheard.mockReset();
    call.open = false;
  });

  it('shows the threads here with an unread dot, and opens one to its lines without changing anything else', async () => {
    aroundYou.mockResolvedValue({ shown: true, threads: [THREAD] });
    const join = vi.fn();
    renderWithProviders(<RpgAroundYou onJoin={join} sessionId="c1" />);
    const row = await screen.findByRole('button', { name: /Liora Fen and Orik/ });
    expect(screen.getByLabelText('unread')).toBeTruthy();
    expect(screen.getByLabelText('may lead to work')).toBeTruthy();  // the lead noted
    fireEvent.click(row);
    expect(screen.getByText('The ferry stopped running last spring.')).toBeTruthy();
    expect(screen.getByText('The Grove · 20:30')).toBeTruthy();
    expect(screen.queryByLabelText('unread')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Join in' }));
    expect(join).toHaveBeenCalledWith(THREAD, 'npc:liora');
    fireEvent.click(screen.getByRole('button', { name: 'Speak to Orik' }));
    expect(join).toHaveBeenLastCalledWith(THREAD, 'npc:orik');
  });

  it('shows what the land shows, with every kind of talk off too', async () => {
    aroundYou.mockResolvedValue({ shown: false, threads: [], signs: ['The water is rising at Hollow Ford.'] });
    renderWithProviders(<RpgAroundYou sessionId="c1" />);
    const signs = await screen.findByRole('list', { name: 'Signs in the land' });
    expect(signs.textContent).toBe('The water is rising at Hollow Ford.');
    expect(screen.queryByText(/No one near you is talking/)).toBeNull();
  });

  it('says how far a beast is won, and plays the try or says why it must wait', async () => {
    const card = { family: 'animal', target_id: 'animal:handle' };
    const handling = { name: 'grey wolf', far: 'knows you 1 of 3 days; 6 days are left to win it.' };
    aroundYou.mockResolvedValue({ shown: false, threads: [], handling: { ...handling,
      offers: [{ label: 'Handle the grey wolf (Trail Ration)', command: 'I hold out food to the grey wolf.', card }] } });
    const onCardAction = vi.fn();
    const { unmount } = renderWithProviders(<RpgAroundYou onCardAction={onCardAction} onSelectCommand={vi.fn()} sessionId="c1" />);
    const group = await screen.findByRole('group', { name: 'Winning the grey wolf' });
    expect(group).toHaveTextContent('knows you 1 of 3 days');
    fireEvent.click(screen.getByRole('button', { name: /Handle the grey wolf/ }));
    expect(onCardAction).toHaveBeenCalledWith('I hold out food to the grey wolf.', card);
    unmount();
    aroundYou.mockResolvedValue({ shown: false, threads: [], handling: { ...handling, waits: 'It has had enough of you for today.', offers: [] } });
    renderWithProviders(<RpgAroundYou onSelectCommand={vi.fn()} sessionId="c2" />);
    expect(await screen.findByText('It has had enough of you for today.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Handle/ })).toBeNull();
  });

  it('shows the fair\'s contest even with both talk settings off', async () => {
    aroundYou.mockResolvedValue({ shown: false, threads: [], contest: { id: 'f:1', name: 'The archery', festival: 'Harvest fair',
      place: 'The Grove', stage: 'open', said: 'It begins at 14:00.', fee: '', first_prize: '', second_prize: '', rounds: [],
      actions: [{ label: 'Enter', command: 'I enter the archery.', card: { family: 'contest', act: 'enter' } }] } });
    const play = vi.fn();
    renderWithProviders(<RpgAroundYou onCardAction={play} sessionId="c1" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Enter' }));
    expect(play).toHaveBeenCalledWith('I enter the archery.', { family: 'contest', act: 'enter' });
  });

  it('shows the gist while the lines are written, and nothing while both talk settings are off', async () => {
    aroundYou.mockResolvedValue({ shown: true, threads: [{ ...THREAD, state: 'pending', lines: [] }] });
    const { unmount } = renderWithProviders(<RpgAroundYou onPlay={vi.fn()} sessionId="c1" />);
    fireEvent.click(await screen.findByRole('button', { name: /Liora Fen and Orik/ }));
    expect(screen.getByText(/listening/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Play' })).toBeNull();  // no lines, no play button
    unmount();
    aroundYou.mockResolvedValue({ shown: false, threads: [THREAD] });
    renderWithProviders(<RpgAroundYou sessionId="c2" />);
    await vi.waitFor(() => expect(aroundYou).toHaveBeenCalledWith('c2'));
    expect(screen.queryByLabelText('Around you')).toBeNull();
  });

  it('says what a talk is about without the names that stand over it, and not twice once it is open', async () => {
    const gist = 'Liora Fen tells Orik: word from the docks is that the ferry stopped.';
    expect(gistUnderNames({ ...THREAD, gist })).toBe('Word from the docks is that the ferry stopped.');
    expect(gistUnderNames(THREAD)).toBe(THREAD.gist);  // another way to say it is kept whole
    aroundYou.mockResolvedValue({ shown: true, threads: [{ ...THREAD, gist, state: 'gist', lines: [] }] });
    renderWithProviders(<RpgAroundYou sessionId="c4" />);
    const row = await screen.findByRole('button', { name: /Liora Fen and Orik/ });
    expect(screen.getAllByText('Word from the docks is that the ferry stopped.')).toHaveLength(1);
    fireEvent.click(row);
    expect(screen.getAllByText('Word from the docks is that the ferry stopped.')).toHaveLength(1);
  });

  it('says it is quiet while the setting is on and no one is talking', async () => {
    aroundYou.mockResolvedValue({ shown: true, threads: [] });
    renderWithProviders(<RpgAroundYou sessionId="c3" />);
    expect(await screen.findByLabelText('Around you')).toHaveTextContent('No one near you is talking just now.');
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('plays the written lines on a press, and not during a live call', async () => {
    aroundYou.mockResolvedValue({ shown: true, threads: [THREAD] });
    const play = vi.fn();
    const { unmount } = renderWithProviders(<RpgAroundYou onPlay={play} sessionId="c1" />);
    fireEvent.click(await screen.findByRole('button', { name: /Liora Fen and Orik/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Play' }));
    expect(play).toHaveBeenCalledWith(THREAD);
    unmount();
    call.open = true;
    renderWithProviders(<RpgAroundYou onPlay={play} sessionId="c3" />);
    fireEvent.click(await screen.findByRole('button', { name: /Liora Fen and Orik/ }));
    expect((screen.getByRole('button', { name: 'Play' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('offers Listen closer on a plan two people share, hides Join in when they lower their voices, and says a refusal', async () => {
    const hushed: RpgTalkThread = { ...THREAD, kind: 'undertaking', listen: true, hushed: true, state: 'gist', lines: [],
      gist: 'Liora Fen and Orik lower their voices when you look over.' };
    aroundYou.mockResolvedValue({ shown: true, threads: [hushed] });
    const listen = vi.fn().mockResolvedValue('They are not talking of anything you could catch.');
    renderWithProviders(<RpgAroundYou onJoin={vi.fn()} onListen={listen} sessionId="c1" />);
    fireEvent.click(await screen.findByRole('button', { name: /Liora Fen and Orik/ }));
    expect(screen.queryByRole('button', { name: 'Join in' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Listen closer' }));
    expect(listen).toHaveBeenCalledWith({ conversation_id: THREAD.id });
    expect(await screen.findByRole('alert')).toHaveProperty('textContent', 'They are not talking of anything you could catch.');
  });

  it('re-reads only while a thread is pending', () => {
    expect(aroundYouRefetch({ threads: [THREAD] })).toBe(false);
    expect(aroundYouRefetch({ threads: [THREAD, { ...THREAD, state: 'pending' }] })).toBe(PENDING_REFETCH_MS);
    expect(aroundYouRefetch(undefined)).toBe(false);
  });

  it('marks a thread unread again when more lines came than when it was opened, and keeps 200 marks', () => {
    markRead('c1', 'talk:1:x', 0);
    expect(isUnread('c1', 'talk:1:x', 0)).toBe(false);
    expect(isUnread('c1', 'talk:1:x', 3)).toBe(true);  // its lines arrived after a look at the gist
    expect(isUnread('c2', 'talk:1:x', 0)).toBe(true);  // per campaign
    for (let index = 0; index < 205; index += 1) {
      markRead('c1', `talk:${index + 10}:x`, 1);
    }
    expect(isUnread('c1', 'talk:1:x', 0)).toBe(true);  // the oldest marks are let go
    expect(isUnread('c1', 'talk:214:x', 1)).toBe(false);
  });

  it('lists the journal\'s Overheard with lines or gist', async () => {
    overheard.mockResolvedValue([{ ...THREAD, gave: true }, { ...THREAD, id: 'talk:3:x', state: 'gist', lines: [], gist: 'Weather.' }]);
    renderWithProviders(<RpgOverheard sessionId="c1" />);
    expect(await screen.findByText('Since spring?')).toBeTruthy();
    expect(screen.getByText('Weather.')).toBeTruthy();
  });
});
