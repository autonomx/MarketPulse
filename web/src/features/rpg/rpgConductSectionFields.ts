import type { PlayRow } from './rpgPlaySectionFields';

/**
 * The words a quest's way may ask of the hero's conduct (conduct-and-character.md, section 5), by scale, each side's
 * mildest first: the closed lists of ``foundation/state/conduct_book.py``. A stronger word on the same side opens it too.
 */
export const CONDUCT_WORDS: Array<[scale: string, label: string, words: string[]]> = [
  ['mercy', 'Mercy', ['Inclined to mercy', 'Merciful', 'Merciful to a fault', 'Hard-handed', 'Cruel', 'Pitiless']],
  ['honesty', 'Honesty', ['Plain-dealing', 'Honest', 'Honest to a fault', 'Shifty', 'Deceitful', 'False to the bone']],
  ['generosity', 'Generosity', ['Open-handed', 'Generous', 'Gives all they have', 'Close-fisted', 'Grasping', 'Takes whatever they can']],
  ['loyalty', 'Loyalty', ['Dependable', 'Loyal', 'Loyal to the end', 'Unreliable', 'Faithless', 'Betrays anyone']],
];

/** A mark (``{mercy: 'merciful'}``) as the select's value, and back; none is an empty mark, which the server drops. */
export function conductChoice(mark: unknown): string {
  const [scale, word] = Object.entries((mark && typeof mark === 'object' ? mark : {}) as PlayRow)[0] ?? [];
  return scale ? `${scale}:${String(word).toLowerCase()}` : '';
}

export function conductMark(choice: string): PlayRow {
  const [scale, word] = choice.split(':');
  return scale && word ? { [scale]: word } : {};
}

const PROBLEMS: Record<string, string> = {
  conduct_on_every_way: 'every way of the step asks something of the hero’s conduct: leave one open to anyone',
  conduct_is_no_word_of_its_scale: 'what it asks of the hero’s conduct is no word of that scale',
  conduct_not_on_a_way: 'its conduct is written beside a condition, not on the way itself, so the way would be open to anyone',
  conduct_without_a_talk_or_a_gift_to_someone: 'a way that asks something of the hero’s conduct needs a talk with someone, or a gift to someone',
  conduct_with_a_companion: 'a way that asks something of the hero’s conduct can’t be done with the companion it needs along',
  conduct_shares_its_act: 'another way of the step is done by the same act, so the first would be taken whichever was chosen',
};

/** What a world's check says of a way's conduct, in words; "" when the finding is about something else. */
export function conductProblem(problem: string): string {
  const said = /^conduct_word_in_its_text (.+)$/.exec(problem);
  return said ? `“${said[1]}” stands in its text, which the narrator reads: only the player may know it` : PROBLEMS[problem] ?? '';
}
