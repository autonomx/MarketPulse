import type { NameOf, PlayRow, PlayRows, PlaySection } from './rpgPlaySectionFields';
import { asRecords } from './rpgValues';

/**
 * The games a world's people play (docs/rpg/design/leisure.md, section 6). A festival's contest names one of them, in
 * the belief section's cultures.
 */
const CHANCE = 'chance';
const KINDS: Array<[string, string]> = [
  [CHANCE, 'Chance: nobody is better at it'], ['skill', 'Skill: a good head or a good eye'], ['body', 'The body: strength or quickness'],
];
const ATTRIBUTES: Array<[string, string]> = [
  ['strength', 'Strength'], ['dexterity', 'Dexterity'], ['constitution', 'Constitution'], ['intelligence', 'Intelligence'],
  ['wisdom', 'Wisdom'], ['charisma', 'Charisma'],
];
const MOST_GAMES = 12;
const MOST_PLACES = 12;

const isPlayedWell = (row: PlayRow): boolean => row.kind !== CHANCE;

/** A new game's id: the first ``game_<n>`` no other game has. */
function nextGameId(siblings: PlayRow[]): string {
  const taken = new Set(siblings.map((row) => row.id));
  let number = siblings.length + 1;
  while (taken.has(`game_${number}`)) number += 1;
  return `game_${number}`;
}

const GAMES: PlayRows = {
  fields: [
    { key: 'id', label: 'Id (small letters; a festival’s contest names the game by it)', kind: 'text' },
    { key: 'name', label: 'What its people call it', kind: 'text' },
    { key: 'kind', label: 'What decides it', kind: 'select', options: KINDS,
      edit: (row, next) => ({ ...row, kind: next, ...(next === CHANCE ? { attribute: null, weapon: '' } : { attribute: row.attribute || 'dexterity' }) }) },
    { key: 'attribute', label: 'What helps at it', kind: 'select', options: ATTRIBUTES, shown: isPlayedWell },
    { key: 'weapon', label: 'The weapon it is played with, as bow for archery (empty: none)', kind: 'text', shown: isPlayedWell },
    { key: 'places', label: 'Played only at (empty: wherever people gather)', kind: 'refs', refs: ['places'], max: MOST_PLACES },
  ],
  blank: (siblings) => ({ id: nextGameId(siblings), name: '', kind: CHANCE, attribute: null, weapon: '', places: [] }),
  title: (row) => String(row.name || row.id || 'A game'),
  add: 'Add game',
  max: MOST_GAMES,
};

export const LEISURE_SECTIONS: PlaySection[] = [
  {
    id: 'games', label: 'Games', summary: 'What the world’s people play, and what decides it. A festival’s contest names one of them. Empty: they play dice.',
    rows: GAMES,
    read: (draft) => asRecords((draft as Record<string, unknown>).games),
    write: (draft, rows) => ({ ...draft, games: rows as never }),
  },
];

const SHAPE: Record<string, string> = {  // the server's own word ends a ``play_section_invalid`` finding
  a_game_of_chance_takes_no_attribute_and_no_weapon: 'Nothing helps at a game of chance: it takes no attribute and no weapon',
  a_game_of_skill_or_of_the_body_needs_an_attribute: 'A game of skill or of the body needs the attribute that helps at it',
  more_than_12: `A world has at most ${MOST_GAMES} games`,
};
const CONTESTS: Record<string, (thing: string) => string> = {
  contest_unreadable: () => 'its contest is not one row with a game and, if it has one, a prize',
  contest_of_no_game: (thing) => `its contest names ${thing}, which is not one of the world’s games`,
  contest_of_chance: (thing) => `its contest is of ${thing}, a game of chance; a contest needs a game of skill or of the body`,
  contest_prize: (thing) => `its contest’s prize ${thing} is no thing of the world’s that can be won`,
};

/** What a finding about games or a festival's contest means, or '' for one that isn't about them. */
export function describeLeisure(finding: string, name: NameOf): string {
  const [code, where, ...rest] = finding.split(':');
  const what = code.replace(/^play_section_/, '');
  if (where === 'belief' && CONTESTS[what]) {
    const [festival, ...thing] = rest;  // ``<culture>.<festival>``
    return `Belief: ${festival.slice(festival.indexOf('.') + 1)}: ${CONTESTS[what](name(thing.join(':')))}`;
  }
  if (!/^games\b/.test(where ?? '')) return '';  // ``games``, or ``games[0]`` for one that can't be read
  if (what === 'game_twice') return `Games: two games share the id or the name ${rest.join(':')}`;
  const shape = what === 'invalid' ? Object.keys(SHAPE).find((key) => finding.includes(key)) : undefined;
  return shape ? `Games: ${SHAPE[shape]}` : '';
}
