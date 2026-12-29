import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { buildUndertakingCards, RpgUndertakingCards } from './RpgUndertakingCards';
import type { RpgSession } from './rpgUiTypes';

const sent = vi.hoisted(() => ({ moves: [] as unknown[], answer: '' }));
vi.mock('./api/rpgTalkClient', () => ({
  rpgTalkClient: {
    undertakingMove: async (_session: string, move: unknown) => { sent.moves.push(move); return sent.answer; },
  },
}));

const SESSION = {
  undertakings: [
    {
      id: 'undertaking:1:0', title: 'Something Orik is up to', due: 'in 2 days, at night', since: 2, people: [],
      facts: [
        { fact: 'who', text: 'Orik', from: 'seen', state: 'heard', day: 2 },
        { fact: 'when', text: 'in 2 days, at night', from: 'overheard from Orik', state: 'contradicted', day: 2 },
      ],
      over: {},
      part: 'You are in it.',
      signs: ['Orik has been asking about you.'],
      moves: [
        { move: 'warn', target: 'npc:mara', label: 'Warn Mara', cost: '' },
        { move: 'help', step: 's2', label: 'Lend a hand: look the place over', cost: 'An hour; someone may see you at it.' },
        { label: 'no move: left out' },
      ],
    },
    { id: 'undertaking:0:3', title: 'Mara: a stall of their own', due: '', facts: [], over: { result: 'It came to nothing.', why: 'They gave it up.' } },
    { title: 'no id: left out' },
  ],
} as unknown as RpgSession;

describe('RpgUndertakingCards', () => {
  it('reads the cards the server made and shows what the hero knows, from whom and how it stands', () => {
    const cards = buildUndertakingCards(SESSION);
    expect(cards.map((card) => card.id)).toEqual(['undertaking:1:0', 'undertaking:0:3']);
    expect(cards[0].over).toBeUndefined();
    render(<RpgUndertakingCards cards={cards} />);
    expect(screen.getByRole('heading', { name: 'What people are up to' })).toBeTruthy();
    expect(screen.getByRole('article', { name: 'Something Orik is up to' })).toBeTruthy();
    expect(screen.getByText(/overheard from Orik, doubtful/)).toBeTruthy();
    expect(screen.getByText('It came to nothing. They gave it up.')).toBeTruthy();
  });

  it('offers the moves with what they cost, and a refusal is shown in the game\'s words', async () => {
    const cards = buildUndertakingCards(SESSION);
    expect(cards[0].moves.map((move) => move.move)).toEqual(['warn', 'help']);
    const changed = vi.fn();
    sent.answer = 'Mara doesn\'t believe you.';
    render(<RpgUndertakingCards cards={cards} onChanged={changed} sessionId="s1" />);
    expect(screen.getByText('You are in it.')).toBeTruthy();
    expect(screen.getByText('Orik has been asking about you.')).toBeTruthy();
    expect(screen.getByText('An hour; someone may see you at it.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Warn Mara' }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('Mara doesn\'t believe you.'));
    expect(sent.moves).toEqual([{ move: 'warn', undertaking_id: 'undertaking:1:0', target: 'npc:mara' }]);
    expect(changed).toHaveBeenCalled();
  });

  it('shows nothing when the hero knows of nobody\'s plans', () => {
    const { container } = render(<RpgUndertakingCards cards={buildUndertakingCards({} as RpgSession)} />);
    expect(container.innerHTML).toBe('');
  });
});
