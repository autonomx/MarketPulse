import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { characterWords, RpgYourCharacterCard, yourCharacterOf } from './RpgYourCharacter';
import { rpgTurnEntriesFromPayload, type RpgTurnResponseV2 } from './rpgTurnEntries';

const words = [
  { word: 'Merciful', acts: [{ text: 'You let Dace go.', when: 'The Lantern, day 3' }, { text: 'You brought someone in alive.', when: '' }] },
  { word: 'Shifty', acts: [] },
];

describe('RpgYourCharacter', () => {
  it('shows each word with the deeds behind it, and the day it counts from, with no number of its own', () => {
    render(<RpgYourCharacterCard card={{ words, since: 'day 1' }} />);
    const card = screen.getByRole('region', { name: 'Your character' });
    expect(within(card).getByText('Merciful')).toBeInTheDocument();
    expect(within(card).getByLabelText('What did most for Merciful')).toHaveTextContent('You let Dace go. The Lantern, day 3');
    expect(within(card).queryByLabelText('What did most for Shifty')).not.toBeInTheDocument();
    expect(card).toHaveTextContent('counted since day 1');
    expect(within(card).queryByRole('progressbar')).not.toBeInTheDocument();
  });

  it('says when it is too early, and nothing where the setting is Off', () => {
    render(<RpgYourCharacterCard card={{ words: [], since: 'day 4' }} />);
    expect(screen.getByText('Too early to say.')).toBeInTheDocument();
    expect(yourCharacterOf({ session_id: 'c1' })).toBeUndefined();
    expect(yourCharacterOf({ your_character: { words, since: 'day 1' } })).toEqual({ words, since: 'day 1' });
    expect(characterWords([{ acts: [] }, 'x', null])).toEqual([]);
  });

  it('shows a world’s own word with what it runs between, the low end first', () => {
    const row = { word: 'Kindled', acts: [], ends: ['the dark', 'the light'] };
    expect(characterWords([row, { ...row, ends: ['one'] }])).toEqual([row, { word: 'Kindled', acts: [] }]);
    render(<RpgYourCharacterCard card={{ words: [row], since: 'day 1' }} />);
    expect(screen.getByText('Kindled').closest('li')).toHaveTextContent('Kindled between the dark and the light');
  });

  it('is an entry of its own in the turn that moved a word, and the last page in the one that ended the tale', () => {
    const payload = { your_character: { line: 'Your character: Merciful.', page: words } } as unknown as RpgTurnResponseV2;
    const entries = rpgTurnEntriesFromPayload('s', 'sub', 'i1', payload).filter((entry) => entry.messageKind === 'your_character');
    expect(entries.map((entry) => entry.text)).toEqual(['Your character: Merciful.', 'Merciful, Shifty']);
    expect(entries[1].characterWords).toEqual(words);
    expect(new Set(entries.map((entry) => entry.id)).size).toBe(2);
    expect(rpgTurnEntriesFromPayload('s', 'sub', 'i1', {} as RpgTurnResponseV2).some((entry) => entry.messageKind === 'your_character')).toBe(false);
  });
});
