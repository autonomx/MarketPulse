/**
 * What the world editor says of what World Forge did with a world it wrote (docs/rpg/design/world-forge.md; the codes:
 * worlds/forged_notes.py). All are notes: the world can be published.
 */
type NameOf = (id: unknown) => string;

/** Why a choice the model made for an entity was left out. */
const DROPPED: Record<string, string> = {
  too_many_close_to_ids: 'is close to more people than a person can be written with; the first three stand',
  too_many_at_odds_with_ids: 'is at odds with more people than a person can be written with; the first two stand',
  too_many_works_with_ids: 'works with more people than a person can be written with; the first three stand',
  tie_with_nobody: 'was given a tie with someone who isn’t in the world',
  close_and_at_odds: 'was said to be both close to someone and at odds with them; the first stands',
  creed_unknown: 'was given a creed the world does not have',
  debt_to_nobody: 'was given a debt to someone who isn’t in the world',
  debt_not_in_meals: 'was given a debt with no amount, so it was left out',
  led_by_two: 'was given two leaders; the first stands',
  leads_no_group: 'was said to lead a group the world does not have',
  capital_where_nobody_lives: 'was made a capital, but nobody lives there',
  two_capitals: 'was given two capitals; the first stands',
  two_stories_of_their_own: 'was given two stories of their own; the first stands',
  story_of_nobody: 'was made the story of someone who isn’t in the world',
  passes_for_no_group: 'was made the dress of a group the world does not have',
};

const SECTIONS: Record<string, string> = {
  economy: 'who sells and at what price', routines: 'the people’s days', knowledge: 'what people know',
  pressures: 'the regions’ troubles', brokers: 'who gives paid work', watch: 'who keeps the peace',
  word: 'the words for fame and news', professions: 'the words for the trades',
};

/** The sentence for one of World Forge's own notes, or nothing for any other finding. */
export function describeForgedNote(finding: string, name: NameOf): string {
  const [code, ...parts] = finding.split(':');
  const said = (section: string) => SECTIONS[section] ?? section.replace(/_/g, ' ');
  if (code === 'play_section_choice_dropped') {
    const why = parts.pop() ?? '';  // an entity's id holds colons
    return `${name(parts.join(':'))} ${DROPPED[why] ?? 'was given something the world can’t hold'} (a note: it can be published)`;
  }
  if (code === 'play_section_drafted') {
    return `World Forge drafted ${said(parts.join(':'))} from the lore. Save the sections here to make them your own (a note)`;
  }
  if (code === 'play_section_draft_left_out') {
    return `World Forge couldn’t draft ${said(parts.join(':'))} well enough to publish, so the game works it out itself (a note)`;
  }
  return '';
}
