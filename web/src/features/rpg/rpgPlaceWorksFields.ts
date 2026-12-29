import type { RpgPlaySectionsDraft, RpgPlaySectionsReferences } from './api/rpgWorldPlaySectionsClient';
import type { NameOf, PlayRow, PlayRows } from './rpgPlaySectionFields';

/**
 * What an author writes of a world's buildings (building-and-places.md, section 12): the play section ``place_works``
 * as the page "Buildings and works" shows it, and the words for what its checks find.
 */
export type Settlement = RpgPlaySectionsReferences['settlements'][number];

export interface PlaceWorks {
  settlements: Record<string, PlayRow>;
  names: Record<string, string>;
  places: Record<string, PlayRow>;
  place_outcomes: PlayRow[];
}

export const WORK_KINDS: Array<[string, string]> = [
  ['granary', 'Granary'], ['wall', 'Wall'], ['watch_house', 'Watch house'], ['market_hall', 'Market hall'],
  ['bridge', 'Bridge'], ['school', 'School'], ['infirmary', 'Infirmary'],
];
export const PLACE_CONDITIONS: Array<[string, string]> = [
  ['sound', 'Sound'], ['damaged', 'Damaged'], ['shut', 'Shut (out of use)'], ['ruined', 'In ruins'],
];
export const SIZE_WORDS: Record<string, string> = {
  hamlet: 'hamlet', village: 'village', town: 'town', city: 'city', district: 'district',
};

const record = <T,>(value: unknown): Record<string, T> =>
  (value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, T> : {});
const words = (value: unknown) => String(value ?? '').trim();

export function readPlaceWorks(draft: RpgPlaySectionsDraft | undefined): PlaceWorks {
  const held = record<unknown>((draft as Record<string, unknown> | undefined)?.place_works);
  return {
    settlements: record(held.settlements), names: record(held.names), places: record(held.places),
    place_outcomes: Array.isArray(held.place_outcomes) ? held.place_outcomes as PlayRow[] : [],
  };
}

function written(row: PlayRow): PlayRow {
  return Object.fromEntries(Object.entries(row).filter(([, value]) =>
    value !== null && value !== undefined && value !== false && value !== '' && !(Array.isArray(value) && !value.length)));
}

function kept(rows: Record<string, PlayRow>): Record<string, PlayRow> {
  return Object.fromEntries(Object.entries(rows).map(([id, row]) => [id, written(row)] as const)
    .filter(([, row]) => Object.keys(row).length));
}

/** The section as it is saved: a field left empty is left out, and a page with nothing written saves an empty one. */
export function writePlaceWorks(works: PlaceWorks): PlayRow {
  const settlements = kept(Object.fromEntries(Object.entries(works.settlements).map(([id, row]) => [id, {
    ...row, public_works: (Array.isArray(row.public_works) ? row.public_works as PlayRow[] : []).map(written),
  }])));
  const names = Object.fromEntries(Object.entries(works.names).map(([kind, name]) => [kind, words(name)]).filter(([, name]) => name));
  const places = kept(Object.fromEntries(Object.entries(works.places).map(([id, row]) => {
    const { condition, line, ...rest } = row;
    const hurt = words(condition) && condition !== 'sound';
    return [id, hurt ? { ...rest, condition, line: words(line) } : rest];
  })));
  const outcomes = works.place_outcomes.map((row) => ({ ...written(row), ...(row.once === false ? { once: false } : {}) }));
  return Object.fromEntries(Object.entries({ settlements, names, places, place_outcomes: outcomes })
    .filter(([, part]) => Object.keys(part).length));
}

/** The public works that stand in a settlement when a campaign begins: of a kind its size can have, at one of its
 * places, and a bridge on one of the roads that leave it. */
export function standingWorks(settlement: Settlement, name: NameOf): PlayRows {
  return {
    fields: [
      { key: 'kind', label: 'What stands', kind: 'select',
        options: WORK_KINDS.filter(([kind]) => settlement.works.includes(kind)),
        edit: (row, next) => (next === 'bridge' ? { kind: next } : { kind: next, ...(row.place_id ? { place_id: row.place_id } : {}) }) },
      { key: 'place_id', label: 'Which place it is', kind: 'select', nullable: 'No place of its own',
        options: settlement.places.map((place) => [place, name(place)]), shown: (row) => row.kind !== 'bridge' },
      { key: 'road', label: 'On the road', kind: 'select', nullable: 'Choose…',
        options: settlement.roads.map((road) => [road.id, road.name]), shown: (row) => row.kind === 'bridge' },
    ],
    blank: () => ({ kind: settlement.works[0] ?? '' }),
    title: (row) => WORK_KINDS.find(([kind]) => kind === row.kind)?.[1] ?? 'A public work',
    add: 'Add a public work',
  };
}

/** What breaks or mends one building in play: a fact that comes to hold. */
export const OUTCOMES: PlayRows = {
  fields: [
    { key: 'when', label: 'When these facts hold', kind: 'facts' },
    { key: 'condition', label: 'It becomes', kind: 'select', options: PLACE_CONDITIONS },
    { key: 'line', label: 'What the hero is told of it (at most 300 characters)', kind: 'textarea' },
    { key: 'once', label: 'Once in a campaign', kind: 'bool', read: (row) => row.once !== false,
      edit: (row, next) => ({ ...row, once: next === true ? undefined : false }) },
  ],
  blank: () => ({ when: {}, condition: 'ruined', line: '' }),
  title: (row) => `${PLACE_CONDITIONS.find(([step]) => step === row.condition)?.[1] ?? 'Changed'} when ${
    Object.entries(record<unknown>(row.when)).map(([fact, value]) => `${fact} = ${String(value)}`).join(', ') || 'a fact holds'}`,
  add: 'Add an outcome',
};

const ONE: Record<string, string> = {
  play_section_unknown_place: 'names a place the world does not have',
  play_section_unknown_settlement: 'names a town or district the world does not have',
  play_section_not_a_building: 'is not a building, so it has no condition and nothing can happen to it',
  play_section_too_many_plots: 'has more than twice the plots a settlement of its size has room for',
  play_section_work_no_road: 'has a bridge that is on none of the roads that leave it',
  play_section_outcome_no_line: 'changes in play with no line to tell the hero of it (a note: it can be published)',
  play_section_no_buildings: 'has no place that is a building, so nothing there can burn, be repaired or be named here (a note: it can be published)',
  play_section_last_lodging_falls: 'is the last place to sleep in its settlement, and it may fall out of use (a note: it can be published)',
  play_section_last_healing_falls: 'is the last healer’s in its settlement, and it may fall out of use (a note: it can be published)',
  play_section_too_many_kept: 'keeps more than half of its buildings from ruin (a note: it can be published)',
};
const TWO: Record<string, (first: string, second: string) => string> = {
  play_section_work_too_small: (town, work) =>
    `${town} is too small for a public work of this kind: ${(WORK_KINDS.find(([kind]) => kind === work)?.[1] ?? work).toLowerCase()}`,
  play_section_work_twice: (town, work) =>
    `${town} has the same public work twice: ${(WORK_KINDS.find(([kind]) => kind === work)?.[1] ?? work).toLowerCase()}`,
  play_section_work_elsewhere: (town, place) => `${town} has a public work at a place that is not in it: ${place}`,
  play_section_ruins_a_quest: (place, quest) =>
    `${place} would fall out of use while the quest “${quest}” needs it; forbid the quest by the same fact`,
};
const PARTS: Record<string, string> = {
  settlements: 'a settlement', names: 'the name of a kind of work', places: 'a building', place_outcomes: 'an outcome',
  section: 'the whole section', key: 'a part it does not know',
};

/** Two ids in one code, and each may hold colons: the split at which the first is one the world names. */
function two(subject: string, name: NameOf): [string, string] {
  const parts = subject.split(':');
  for (let at = 1; at < parts.length; at += 1) {
    const first = parts.slice(0, at).join(':');
    if (name(first) !== first) return [name(first), name(parts.slice(at).join(':'))];
  }
  return [parts.slice(0, -1).join(':'), parts[parts.length - 1]];
}

/** What a finding about the section means, or '' for one this section doesn't make. */
export function describePlaceWorks(finding: string, name: NameOf): string {
  const [code, section, ...rest] = finding.split(':');
  if (section !== 'place_works') return '';
  const subject = rest.join(':');
  if (ONE[code]) return `Buildings and works: ${name(subject)} ${ONE[code]}`;
  if (TWO[code]) return `Buildings and works: ${TWO[code](...two(subject, name))}`;
  if (code !== 'play_section_invalid') return '';
  const [part, ...where] = rest;
  if (subject === 'place_outcomes:too_many') return 'Buildings and works: there are more than 60 outcomes';
  const at = part === 'place_outcomes' && where.length ? `row ${Number(where[0]) + 1}` : where.length ? name(where.join(':')) : '';
  return `Buildings and works: ${PARTS[part] ?? part} is not written as the game can read it${at ? ` (${at})` : ''}`;
}
