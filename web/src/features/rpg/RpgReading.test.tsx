import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { buildPapers, buildReadable, RpgPapers, RpgReadablesHere, RpgReading } from './RpgReading';
import { buildSelectedItemActions } from './rpgItemUiState';
import { rpgTurnEntriesFromPayload } from './rpgTurnEntries';
import type { RpgSession } from './rpgUiTypes';

const WORDS = 'I have hidden the deed under the third step.';
const CARD = { type: 'action_card', target: 'thing:letter' };

const turn = (result: unknown) => rpgTurnEntriesFromPayload('s', 'sub', 't1', {
  visible_response: { narration: 'You unfold the letter.' },
  outcome: { action_result: result, presentation: { facts: [{ kind: 'quest', text: 'A new page in your journal.' }] } },
} as unknown as Parameters<typeof rpgTurnEntriesFromPayload>[3]);

describe('what the hero reads', () => {
  it('stands beside the story, word for word, and is read out in the narrator’s voice', () => {
    const entries = turn({ kind: 'read', target_id: 'thing:letter', name: "Mara's letter", form: 'letter', text: WORDS });
    expect(entries.map((entry) => entry.messageKind)).toEqual(['narration', 'reading', 'outcome']);
    expect(entries[1]).toMatchObject({ speaker: "Mara's letter", text: WORDS, tone: 'narrator', reading: { form: 'letter', text: WORDS } });
    expect(entries[1].speakerId).toBeUndefined();
  });

  it('is no part of a turn that only looks', () => {
    expect(turn({ kind: 'look', target_id: 'thing:urn', name: 'an urn', text: 'Nothing stands out.' })
      .map((entry) => entry.messageKind)).toEqual(['narration', 'outcome']);
  });

  it.each([['letter', 'paper'], ['diary', 'page'], ['inscription', 'stone'], ['recording', 'screen'], ['unheard-of', 'paper']])(
    'a %s is drawn as %s', (form, sheet) => {
      const { container } = render(<RpgReading reading={{ name: 'It', form, text: WORDS }} />);
      expect(container.querySelector(`.rpg-reading-${sheet}`)?.textContent).toBe(WORDS);
    });

  it('offers what can be read here, with the turn the server made', () => {
    const played = vi.fn();
    const readable = buildReadable({ readable: [
      { id: 'thing:letter', name: 'the letter', command: 'I read the letter.', card: CARD },
      { id: 'inscription:gate', name: 'the words over the gate', read: true, command: 'I read the words over the gate.', card: CARD },
      { id: 'broken' },
    ] });
    render(<RpgReadablesHere onCardAction={played} onSelectCommand={vi.fn()} readable={readable} />);
    const list = within(screen.getByRole('group', { name: 'To read here' }));
    expect(list.getAllByRole('button').map((button) => button.textContent))
      .toEqual(['Read the letter', 'Read again: the words over the gate']);
    fireEvent.click(list.getByRole('button', { name: 'Read the letter' }));
    expect(played).toHaveBeenCalledWith('I read the letter.', CARD);
  });

  it('keeps every paper, the newest first', () => {
    const papers = buildPapers({ papers: [
      { key: 'text:a', name: 'A notice', form: 'notice', text: 'Beware.', day: 1, place: 'The Gate' },
      { key: 'text:b', name: 'A diary', form: 'diary', text: WORDS, day: 3, place: 'The Mill' },
      { key: 'text:c' },
    ] } as unknown as RpgSession);
    render(<RpgPapers papers={papers} />);
    expect(screen.getAllByRole('listitem').map((item) => item.querySelector('summary')?.textContent))
      .toEqual(['A diaryDay 3 · The Mill', 'A noticeDay 1 · The Gate']);
    expect(buildPapers(undefined)).toEqual([]);
  });
});

describe('a carried thing with words on it', () => {
  const letter = { icon: '◇', count: '1', label: 'Letter', actions: ['read', 'drop', 'sell'], unread: true,
    turnCards: { read: { command: 'I read the Letter.', card: CARD } } };

  it('is read by the card the server made, and warns before it is let go unread', () => {
    const actions = buildSelectedItemActions({ item: letter, selectedSessionId: 's' });
    expect(actions[0]).toMatchObject({ kind: 'read', mode: 'card', command: 'I read the Letter.', payload: CARD });
    expect(actions.map((action) => action.detail.includes("You haven't read it."))).toEqual([false, true, true]);
    expect(buildSelectedItemActions({ item: { ...letter, unread: undefined }, selectedSessionId: 's' })
      .some((action) => action.detail.includes('read it.'))).toBe(false);
  });

  it('offers no reading without the server’s card', () => {
    expect(buildSelectedItemActions({ item: { ...letter, turnCards: undefined }, selectedSessionId: 's' }).map((action) => action.kind))
      .toEqual(['drop', 'sell']);
  });
});
