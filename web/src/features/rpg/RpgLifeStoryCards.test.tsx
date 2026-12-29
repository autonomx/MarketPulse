import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildLifeStoryCards, buildLifeStoryFollowing, RpgFollowButton, RpgLifeStoryCards, RpgPersonMoves } from './RpgLifeStoryCards';
import type { RpgSession } from './rpgUiTypes';

const sent = vi.hoisted(() => ({ moves: [] as unknown[], lives: [] as unknown[], answer: '' }));
vi.mock('./api/rpgTalkClient', () => ({
  rpgTalkClient: {
    undertakingMove: async (_session: string, move: unknown) => { sent.moves.push(move); return sent.answer; },
    lifeStory: async (_session: string, move: unknown) => { sent.lives.push(move); return sent.answer; },
  },
}));

const SESSION = {
  life_stories: {
    stories: [
      {
        id: 'life:npc:bran:3', life: { who: 'npc:bran', name: 'Bran' }, state: 'open',
        chapters: [
          { n: 1, day: 3, title: 'Short of Coin', text: 'Bran is short of coin.' },
          { n: 2, day: 9, title: '', text: 'Some of it came in.' },
          { n: 3, day: 9, title: 'no text: left out' },
        ],
        notes: ['Nothing has changed since, as far as you know.'],
        plans: [{ id: 'undertaking:4:0', title: 'Bran: raising the coin', due: 'in 2 days', part: 'You are in it.',
          moves: [{ move: 'help', step: 's2', label: 'Lend a hand', cost: 'An hour.' }] }],
        moves: [{ move: 'gift', trouble_id: 'trouble:1:b', target: 'npc:bran', money: 'all of it', label: 'Give Bran the coin', cost: '15 copper' }],
      },
      { id: 'life:npc:orik:1', life: { who: 'npc:orik', name: 'Orik' }, state: 'aside', chapters: [{ n: 1, day: 1, title: 'A Debt', text: 'Orik owes.' }] },
      { id: 'life:npc:mara:1', life: { who: 'npc:mara', name: 'Mara' }, state: 'over', chapters: [{ n: 2, day: 8, title: 'Paid', text: 'It is paid.' }] },
    ],
    can_follow: ['npc:orik', 'npc:pell'],
  },
} as unknown as RpgSession;

describe('RpgLifeStoryCards', () => {
  afterEach(() => { sent.moves = []; sent.lives = []; sent.answer = ''; });

  it('offers on a person\'s own card what could be done for them, and says why it was refused', async () => {
    const label = 'Tell Bran of Ines, who could teach them';
    const following = buildLifeStoryFollowing({
      person_moves: { 'npc:bran': [{ move: 'name_one', trouble_id: 'aspiration:npc:bran:1', target: 'npc:ines', label }] },
    } as unknown as RpgSession);
    sent.answer = 'Bran has asked Ines already.';
    const { rerender } = render(<RpgPersonMoves following={following} name="Orik" npcId="npc:orik" sessionId="c1" />);
    expect(screen.queryByRole('button')).toBeNull();
    rerender(<RpgPersonMoves following={following} name="Bran" npcId="npc:bran" sessionId="c1" />);
    fireEvent.click(screen.getByRole('button', { name: label }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Bran has asked Ines already.');
    expect(sent.moves).toEqual([{ move: 'name_one', trouble_id: 'aspiration:npc:bran:1', target: 'npc:ines' }]);
  });

  it('says on a person\'s own card how it stands between them and another, with or without a move', () => {
    const note = 'Orik is ready to talk with Bran. You have 5 days to name an hour.';
    const following = buildLifeStoryFollowing({ person_notes: { 'npc:bran': [note] } } as unknown as RpgSession);
    const { rerender } = render(<RpgPersonMoves following={following} name="Mara" npcId="npc:mara" sessionId="c1" />);
    expect(screen.queryByText(note)).toBeNull();
    rerender(<RpgPersonMoves following={following} name="Bran" npcId="npc:bran" sessionId="c1" />);
    expect(screen.getByText(note)).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('shows the chapters of the one followed, those put aside, and those that are over folded', () => {
    render(<RpgLifeStoryCards cards={buildLifeStoryCards(SESSION)} />);
    const bran = screen.getByRole('article', { name: 'Bran' });
    expect(within(bran).getAllByRole('listitem')).toHaveLength(2);
    expect(within(bran).getByRole('heading', { name: 'Short of Coin' })).toBeInTheDocument();
    expect(bran).toHaveTextContent('Nothing has changed since');
    expect(screen.getByRole('article', { name: 'Orik' })).toHaveTextContent('Put aside');
    expect(screen.getByText('Stories that have ended (1)')).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull(); // no campaign to play a turn in
  });

  it('sends a plan\'s move and a gift as they were offered, with the cost beside them', async () => {
    sent.answer = 'They won\'t take it.';
    const changed = vi.fn();
    render(<RpgLifeStoryCards cards={buildLifeStoryCards(SESSION)} onChanged={changed} sessionId="c1" />);
    expect(screen.getByText('15 copper')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Lend a hand' }));
    await waitFor(() => expect(changed).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole('button', { name: 'Give Bran the coin' }));
    await waitFor(() => expect(changed).toHaveBeenCalledTimes(2));
    expect(sent.moves).toEqual([
      { move: 'help', undertaking_id: 'undertaking:4:0', step: 's2' },
      { move: 'gift', trouble_id: 'trouble:1:b', target: 'npc:bran', money: 'all of it' },
    ]);
    expect(screen.getByRole('alert')).toHaveTextContent('They won\'t take it.');
  });

  it('says of a chapter without its words yet that it is being written', () => {
    const session = { life_stories: { stories: [{ id: 'life:npc:bran:3', life: { who: 'npc:bran', name: 'Bran' }, state: 'open',
      chapters: [{ n: 1, day: 3, title: '', text: '', writing: true }] }] } } as unknown as RpgSession;
    render(<RpgLifeStoryCards cards={buildLifeStoryCards(session)} />);
    expect(screen.getByRole('listitem')).toHaveTextContent('This chapter is being written.');
    expect(within(screen.getByRole('listitem')).queryByRole('heading')).toBeNull();
  });

  it('stops following, and follows one put aside again', async () => {
    const changed = vi.fn();
    render(<RpgLifeStoryCards cards={buildLifeStoryCards(SESSION)} onChanged={changed} sessionId="c1" />);
    fireEvent.click(screen.getByRole('button', { name: 'Stop following' }));
    await waitFor(() => expect(changed).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole('button', { name: 'Follow' }));
    await waitFor(() => expect(sent.lives).toEqual([
      { move: 'stop', npc_id: 'npc:bran' }, { move: 'follow', npc_id: 'npc:orik' },
    ]));
  });

  it('shows nothing where there is nothing', () => {
    const { container } = render(<RpgLifeStoryCards cards={buildLifeStoryCards({} as RpgSession)} />);
    expect(container).toBeEmptyDOMElement();
    expect(buildLifeStoryFollowing(undefined)).toEqual({ followed: '', canFollow: [], personMoves: {}, personNotes: {} });
  });

  it('offers to follow only those there is something to follow in', async () => {
    const following = buildLifeStoryFollowing(SESSION);
    const { rerender } = render(<RpgFollowButton following={following} name="Pell" npcId="npc:pell" sessionId="c1" />);
    fireEvent.click(screen.getByRole('button', { name: 'Follow the story of Pell' }));
    await waitFor(() => expect(sent.lives).toEqual([{ move: 'follow', npc_id: 'npc:pell' }]));
    rerender(<RpgFollowButton following={following} name="Bran" npcId="npc:bran" sessionId="c1" />);
    expect(screen.getByText(/You follow the story of Bran/)).toBeInTheDocument();
    rerender(<RpgFollowButton following={following} name="Mara" npcId="npc:mara" sessionId="c1" />);
    expect(screen.queryByRole('button')).toBeNull();
  });
});
