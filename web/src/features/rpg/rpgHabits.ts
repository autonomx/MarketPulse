/** How a foe fights, once the hero has seen it do so (docs/rpg/design/fight-tactics.md, sections 6 and 15). */
const HABITS: Record<string, string> = {
  press: 'Comes straight at you',
  surround: 'Goes round to the far side',
  hold: 'Holds its place',
  keep_away: 'Keeps its distance',
};

/** The habit in words, or nothing for one the hero hasn't seen. */
export function habitWords(habit: unknown): string {
  return typeof habit === 'string' ? HABITS[habit] ?? '' : '';
}
