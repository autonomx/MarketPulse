import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RpgQuestLog } from './RpgQuestLog';
import { questQuestions } from './RpgQuestQuestions';
import type { RpgQuestPreview } from './rpgUiTypes';

const sent = vi.hoisted(() => ({ matters: [] as string[], answer: '' }));
vi.mock('./api/rpgTalkClient', () => ({
  rpgTalkClient: { matter: async (_session: string, id: string) => { sent.matters.push(id); return sent.answer; } },
}));
vi.mock('./RpgDirectorPanel', () => ({ useDirector: () => ({ story: null }) }));

const RECORD = {
  finished: true,
  hints: ['Lomax', 'crane four'],
  questions: [
    {
      question: 'Who paid for the short lift?', state: 'settled',
      clues: [{ line: 'The receipt is stamped twice.' }, { line: 'It was gone by noon.', from: 'Lomax' }],
      answer: 'Imre sold it on.', settled: 'Told her all of it',
      loose_end: { line: 'The log was never touched.', id: 'loose|q|hand' },
    },
    {
      question: 'Who had the log changed?', state: 'answered', clues: [{ line: 'An override key.' }], answer: 'The yard did.',
      settle: [
        { id: 'end|q|shift|tell', label: 'Tell her' },
        { id: 'end|q|shift|out', label: 'Take it out', warning: 'It cannot be undone.' },
        { label: 'no id: left out' },
      ],
      let_lie: 'lie|q|shift', marks: ['The slate is gone.', 3], offer: { id: 'take|q|shift', label: 'Take 30 silver from Imre' },
    },
    { state: 'open', clues: [] },
  ],
};

function quest(extra: Partial<RpgQuestPreview> = {}): RpgQuestPreview {
  return { id: 'q', title: 'Short on the Lift', detail: 'Who had the log changed?', status: 'active', ...questQuestions(RECORD), ...extra } as RpgQuestPreview;
}

describe('a quest that is a question, in the log', () => {
  beforeEach(() => { sent.matters = []; sent.answer = ''; });

  it('reads the questions the server sent, and a quest of steps has none', () => {
    expect(questQuestions(RECORD).questions?.map((row) => row.question)).toEqual(['Who paid for the short lift?', 'Who had the log changed?']);
    expect(questQuestions(RECORD).questions?.[1].settle).toHaveLength(2);
    expect(questQuestions({ objective: 'Bring it back', finished: true })).toEqual({});
  });

  it('says why its time does not run, when a flood or a fire is in the way', () => {
    const line = "Its time doesn't run while there is high water at the ford.";
    render(<RpgQuestLog quests={[quest({ heldBy: line }), quest({ id: 'r', title: 'Another' })]} sessionId="s" />);
    expect(screen.getAllByText(line)).toHaveLength(1);
  });

  it('shows the last question first, who said each thing, and how the first was left', () => {
    render(<RpgQuestLog quests={[quest()]} sessionId="s" />);
    const rows = screen.getAllByRole('region').filter((row) => row.className === 'rpg-quest-question');
    expect(rows.map((row) => row.getAttribute('aria-label'))).toEqual(['Who had the log changed?', 'Who paid for the short lift?']);
    expect(within(rows[1]).getByText('(Lomax)')).toBeTruthy();
    expect(within(rows[1]).getByText('Told her all of it')).toBeTruthy();
    expect(screen.getByText('Who might know more').closest('details')?.open).toBe(false);
  });

  it('plays an ending at a press, and one with a warning only once that was read', async () => {
    const changed = vi.fn();
    render(<RpgQuestLog onChanged={changed} quests={[quest()]} sessionId="s" />);
    fireEvent.click(screen.getByRole('button', { name: 'Take it out' }));
    expect(sent.matters).toEqual([]);
    expect(screen.getByRole('alert').textContent).toBe('It cannot be undone.');
    fireEvent.click(screen.getByRole('button', { name: 'Not yet' }));
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Take it out' }));
    fireEvent.click(screen.getByRole('button', { name: 'Yes: Take it out' }));
    await waitFor(() => expect(sent.matters).toEqual(['end|q|shift|out']));
    await waitFor(() => expect(changed).toHaveBeenCalledTimes(1));
  });

  it('shows what was done about the asking, and takes the coin for leaving it alone', async () => {
    render(<RpgQuestLog quests={[quest()]} sessionId="s" />);
    expect(screen.getByText('The slate is gone.')).toBeTruthy();
    expect(questQuestions(RECORD).questions?.[1].marks).toEqual(['The slate is gone.']);
    fireEvent.click(screen.getByRole('button', { name: 'Take 30 silver from Imre' }));
    await waitFor(() => expect(sent.matters).toEqual(['take|q|shift']));
  });

  it('says why a thing was refused, and lets a question lie or follows what is left of one', async () => {
    sent.answer = 'She is not here.';
    render(<RpgQuestLog quests={[quest()]} sessionId="s" />);
    fireEvent.click(screen.getByRole('button', { name: 'Let it lie' }));
    expect((await screen.findByRole('alert')).textContent).toBe('She is not here.');
    fireEvent.click(screen.getByRole('button', { name: 'Look into it' }));
    await waitFor(() => expect(sent.matters).toEqual(['lie|q|shift', 'loose|q|hand']));
  });

  it('offers nothing to press without a campaign, and nothing to give up once it was finished', () => {
    const view = render(<RpgQuestLog onQuestAction={vi.fn()} quests={[quest()]} />);
    expect(screen.queryByRole('button', { name: 'Tell her' })).toBeNull();
    expect(within(screen.getByRole('article')).getByRole('button', { name: 'Set aside' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Abandon' })).toBeNull();
    view.rerender(<RpgQuestLog onQuestAction={vi.fn()} quests={[quest({ finished: undefined })]} />);
    expect(screen.getByRole('button', { name: 'Abandon' })).toBeTruthy();
  });
});
