import type { PlayRow, PlayRows } from './rpgPlaySectionFields';

/** Who keeps the peace, by place (stealth-and-intrigue.md, 17): the watch, its cells, and its court. */
export const WATCH: PlayRows = {
  fields: [
    { key: 'location_id', label: 'Where they keep the peace (a place or a settlement)', kind: 'ref', refs: ['places'] },
    { key: 'npc_ids', label: 'Who answers a call for the guard (1 to 8)', kind: 'refs', refs: ['people'], max: 8 },
    { key: 'group_id', label: 'Their group (it makes them a law, with fines and arrests)', kind: 'ref', refs: ['groups'], optional: 'None: no law' },
    { key: 'strictness', label: 'How strict they are', kind: 'select', options: [['lax', 'Lax'], ['normal', 'As most are'], ['strict', 'Strict']] },
    { key: 'corrupt', label: 'Its guards and its judge take bribes', kind: 'bool' },
    { key: 'jail_id', label: 'Its cells', kind: 'ref', refs: ['places'], optional: 'None' },
    { key: 'court_id', label: 'Its court, where it hears a case (it needs cells)', kind: 'ref', refs: ['places'], optional: 'None: no hearings' },
    { key: 'judge_id', label: 'Who judges', kind: 'ref', refs: ['people'], optional: 'No one named', shown: (row) => Boolean(row.court_id || row.judge_id) },
    { key: 'judge_office', label: 'Or the office that judges, whoever holds it', kind: 'ref', refs: ['offices'], optional: 'No office',
      shown: (row) => Boolean(row.court_id || row.judge_office) },
    { key: 'court_name', label: 'What the court is called (blank: the era’s word)', kind: 'text', shown: (row) => Boolean(row.court_id || row.court_name) },
    { key: 'forbids', label: 'Sources of power its law bars, 4 at most (magic, psionic, divine, occult, …)', kind: 'tags' },
  ],
  blank: () => ({ location_id: '', npc_ids: [], group_id: '', jail_id: '', strictness: 'normal', corrupt: false, forbids: [],
    court_id: '', judge_id: '', judge_office: '', court_name: '' }),
  title: (row, name) => name(row.location_id),
  add: 'Add a watch',
};

const NOTE = '(a note: it can be published)';

/** What is wrong, or worth a look, with disguises, courts, prisoners and secrets: each beside what it names. */
export const INTRIGUE_WORDS: Record<string, string> = {
  play_section_unknown_trade: 'names a trade the world does not have',
  play_section_no_guise_for: 'asks for a guise that nothing in the world can make: no item passes for this group or trade',
  play_section_no_dress_for: `has a place people of a trade may call at, and no one wears or sells that trade’s dress ${NOTE}`,
  play_section_court_without_jail: 'has a court whose law has no cells to hold anyone in until the hearing',
  play_section_unknown_office: 'names an office no government of the world has',
  play_section_judge_is_a_guard: 'has a judge who is one of its own guards',
  play_section_judge_is_dead: 'has a judge who is dead',
  play_section_no_court: `has a law with cells and no court, so nobody it holds is ever heard ${NOTE}`,
  play_section_court_outside_its_law: `has a court on another law’s ground, so no one is heard there ${NOTE}`,
  play_section_jail_outside_its_law: `has cells on another law’s ground, so no one is held there ${NOTE}`,
  play_section_not_a_captive: 'waits for someone to be free whom no one holds',
  play_section_bad_captive: 'has someone held whose details are wrong: a place, a price and a day from 0, and what that day does',
  play_section_unreachable_captive: 'has someone held where no road leads',
  play_section_captive_dies_unnamed: `has someone held who dies on a day that no quest’s step tells of ${NOTE}`,
  play_section_never_heard: `has a secret that only one person knows, so it can never be overheard ${NOTE}`,
};

export const NOTHING_SHARED = `Knowledge: no two people know the same thing, so there is nothing to overhear ${NOTE}`;

/** A watch as the form edits it, from a draft that leaves its empty fields out. */
export const watchRow = (row: PlayRow): PlayRow => ({ ...WATCH.blank([]), ...row });
