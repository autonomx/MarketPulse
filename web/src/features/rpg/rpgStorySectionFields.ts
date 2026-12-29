import type { RpgForgedOldStory, RpgPlaySectionsDraft, RpgPlaySectionsReferences } from './api/rpgWorldPlaySectionsClient';
import type { NameOf, PlayField, PlayRow, PlayRows, PlaySection, RefKind } from './rpgPlaySectionFields';
import { nextId, text } from './rpgPlaySectionBasics';
import { asRecord, asRecords } from './rpgValues';

/**
 * What a world writes to be read and what happened in it long ago (finds-and-old-stories.md, section 10): the play
 * sections ``texts``, stored by id, ``old_stories``, and ``place_finds``, what can be searched and read in a place. A field that doesn't apply to a row's kind is left out when it
 * is saved, as the server refuses it there (``play_sections_finds.py``).
 */
const FORMS: Array<[string, string]> = [
  ['letter', 'A letter'], ['diary', 'A diary'], ['notice', 'A notice'], ['ledger', 'A ledger'],
  ['inscription', 'An inscription'], ['recording', 'A recording'],
];
const ANYTHING: RefKind[] = ['people', 'places', 'items', 'creatures', 'regions', 'groups'];

const only = (row: PlayRow, keys: readonly string[]): PlayRow => Object.fromEntries(keys.filter((key) => {
  const value = row[key];
  return value !== undefined && value !== null && value !== '' && value !== 0;
}).map((key) => [key, row[key]]));

/** ``row[key]``, chosen from ``refs`` while the row is of ``kind``: a field of its own on the screen, under one key. */
function chosen(kind: string, key: string, label: string, refs: RefKind[]): PlayField {
  return { key: `${key}:${kind}`, label, kind: 'ref', refs, shown: (row) => row.kind === kind,
    read: (row) => row[key], edit: (row, next) => ({ ...row, [key]: next }) };
}

const SOURCES: PlayRows = {
  fields: [
    { key: 'kind', label: 'Found by', kind: 'select', options: [
      ['spot', 'Searching a spot'], ['place', 'Noticing it in a place'], ['inscription', 'Reading an inscription'],
      ['thing', 'Reading a thing, or looking at it closely'], ['person', 'Hearing it from somebody'],
    ], edit: (_row, next) => ({ kind: next, id: '' }) },
    chosen('spot', 'id', 'Spot', ['spots']), chosen('place', 'id', 'Place (one with spots)', ['places']),
    chosen('inscription', 'id', 'Inscription', ['inscriptions']), chosen('thing', 'id', 'Thing', ['things']),
    chosen('person', 'id', 'Person', ['people']),
    { key: 'fact', label: 'By the fact they tell (its fact id, under Knowledge)', kind: 'text', shown: (row) => row.kind === 'person' },
    { key: 'line', label: 'What the hero finds there (blank: the piece’s own line)', kind: 'textarea', shown: (row) => row.kind !== 'person' },
  ],
  blank: () => ({ kind: 'spot', id: '' }),
  title: (row, name) => name(row.id),
  add: 'Add a way to find it',
  max: 6,
};

const PIECES: PlayRows = {
  fields: [
    { key: 'log', label: 'What the journal keeps of it', kind: 'textarea' },
    { key: 'sources', label: 'Found by any one of', kind: 'list', rows: SOURCES },
    { key: 'line', label: 'What the hero finds, wherever it is found', kind: 'textarea' },
    { key: 'id', label: 'Piece id', kind: 'text' },
  ],
  blank: (siblings) => ({ id: nextId('piece', siblings, 'id'), log: '', line: '', sources: [SOURCES.blank([])] }),
  title: (row) => `${text(row.id, 'New piece')}: ${text(row.log, 'nothing written yet')}`,
  add: 'Add a piece',
  max: 5,
};

const ENOUGH: PlayRows = {
  fields: [{ key: 'pieces', label: 'Piece ids (two or more, comma separated)', kind: 'tags' }],
  blank: () => ({ pieces: [] }),
  title: (row) => (Array.isArray(row.pieces) && row.pieces.length ? row.pieces.join(' and ') : 'No pieces yet'),
  add: 'Add a set that is enough',
  max: 6,
};

const COMES: Record<string, { label: string; keys: readonly string[] }> = {
  tell: { label: 'Somebody to tell', keys: ['npc', 'line', 'regard', 'fact', 'memory'] },
  knows: { label: 'Something becomes known', keys: ['entry'] },
  fact: { label: 'A fact of the world', keys: ['fact'] },
  recognized: { label: 'A thing is seen for what it is', keys: ['thing', 'name', 'description'] },
};
const of = (...kinds: string[]) => (row: PlayRow) => kinds.includes(String(row.kind));

const COMES_OF_IT: PlayRows = {
  fields: [
    { key: 'kind', label: 'What comes of it', kind: 'select', options: Object.entries(COMES).map(([kind, { label }]) => [kind, label]),
      edit: (_row, next) => ({ kind: next }) },
    { key: 'npc', label: 'Who would want to know', kind: 'ref', refs: ['people'], shown: of('tell') },
    { key: 'line', label: 'What they do when they hear it', kind: 'textarea', shown: of('tell') },
    { key: 'regard', label: 'What they think of the hero after (-15 to 15)', kind: 'number', min: -15, max: 15, shown: of('tell') },
    { key: 'memory', label: 'What they remember of it (optional)', kind: 'textarea', shown: of('tell') },
    { key: 'entry', label: 'What becomes known (a hidden place is found by it)', kind: 'ref', refs: ANYTHING, shown: of('knows') },
    { key: 'thing', label: 'Thing', kind: 'ref', refs: ['things'], shown: of('recognized') },
    { key: 'name', label: 'What it is called from then on', kind: 'text', shown: of('recognized') },
    { key: 'description', label: 'What it is described as from then on', kind: 'textarea', shown: of('recognized') },
    { key: 'fact', label: 'The fact it sets (one the world reads; for telling somebody, optional)', kind: 'text', shown: of('fact', 'tell') },
  ],
  blank: () => ({ kind: 'tell' }),
  title: (row, name) => {
    const what = row.kind === 'tell' ? name(row.npc) : row.kind === 'knows' ? name(row.entry) : row.kind === 'fact' ? text(row.fact, '') : name(row.thing);
    return `${COMES[String(row.kind)]?.label ?? 'Something'}: ${what || '…'}`;
  },
  add: 'Add what comes of it',
  max: 3,
};

const STORIES: PlayRows = {
  fields: [
    { key: 'name', label: 'Name', kind: 'text' },
    { key: 'truth', label: 'What happened (nobody is ever told this)', kind: 'textarea' },
    { key: 'told', label: 'What the player reads when enough of it is found', kind: 'textarea' },
    { key: 'about', label: 'Who and what it is about', kind: 'refs', refs: ANYTHING, max: 6 },
    { key: 'pieces', label: 'Its pieces, two to five', kind: 'list', rows: PIECES },
    { key: 'enough', label: 'Which pieces are enough to know it (any one of these sets)', kind: 'list', rows: ENOUGH },
    { key: 'comes_of_it', label: 'What comes of knowing it', kind: 'list', rows: COMES_OF_IT },
    { key: 'id', label: 'Story id', kind: 'text' },
  ],
  blank: (siblings) => ({ id: nextId('story', siblings, 'id'), name: '', truth: '', told: '', about: [],
    pieces: [PIECES.blank([]), PIECES.blank([{}])], enough: [ENOUGH.blank([])], comes_of_it: [] }),
  title: (row) => text(row.name, 'New story'),
  add: 'Add an old story',
};

function readStories(draft: RpgPlaySectionsDraft): PlayRow[] {
  return asRecords((draft as Record<string, unknown>).old_stories).map((story) => ({
    ...story, enough: (Array.isArray(story.enough) ? story.enough : []).map((pieces) => ({ pieces })),
  }));
}

function storedSource(row: PlayRow): PlayRow {
  const kind = String(row.kind);
  return { kind, id: row.id ?? '', ...only(row, kind === 'person' ? ['fact'] : kind === 'place' ? ['way', 'line'] : ['line']) };
}

function writeStories(draft: RpgPlaySectionsDraft, rows: PlayRow[]): RpgPlaySectionsDraft {
  return { ...draft, old_stories: rows.map((story) => ({
    ...story,
    pieces: asRecords(story.pieces).map((piece) => ({ ...piece, sources: asRecords(piece.sources).map(storedSource) })),
    enough: asRecords(story.enough).map((one) => (Array.isArray(one.pieces) ? one.pieces : [])),
    comes_of_it: asRecords(story.comes_of_it).map((row) => ({ kind: row.kind, ...only(row, COMES[String(row.kind)]?.keys ?? []) })),
  })) as never };
}

const TEXTS: PlayRows = {
  fields: [
    { key: 'form', label: 'What it is written on', kind: 'select', options: FORMS },
    { key: 'text', label: 'Its words (600 characters at most)', kind: 'textarea' },
    { key: 'id', label: 'Text id: a thing or an inscription names it as what it “reads”', kind: 'text' },
  ],
  blank: (siblings) => ({ id: nextId('text', siblings, 'id'), form: 'letter', text: '' }),
  title: (row) => `${text(row.id, 'New text')}: ${text(row.text, 'nothing written yet').slice(0, 60)}`,
  add: 'Add a text',
};

function readTexts(draft: RpgPlaySectionsDraft): PlayRow[] {
  return Object.entries(asRecord((draft as Record<string, unknown>).texts))
    .map(([id, stored]) => ({ id, form: 'letter', text: '', ...asRecord(stored) }));
}

/** The rows by id. Two never share one: a row given an id another has gets it with a number, so no words are lost. */
function writeTexts(draft: RpgPlaySectionsDraft, rows: PlayRow[]): RpgPlaySectionsDraft {
  const texts: Record<string, PlayRow> = {};
  const wanted = new Set(rows.map((row) => String(row.id ?? '')));
  for (const row of rows) {
    const asked = String(row.id ?? '');
    let id = asked;
    for (let count = 2; id in texts || (id !== asked && wanted.has(id)); count += 1) id = `${asked}-${count}`;
    texts[id] = { form: row.form ?? 'letter', text: row.text ?? '' };
  }
  return { ...draft, texts: texts as never };
}

const FOUND_THINGS: PlayRows = {
  fields: [
    { key: 'name', label: 'What the hero sees', kind: 'text' },
    { key: 'description', label: 'How it looks (never its words)', kind: 'textarea' },
    { key: 'reads', label: 'What it reads (a text’s id; blank: nothing)', kind: 'text' },
    { key: 'id', label: 'Thing id: one of the world’s items, or one of its own', kind: 'text' },
  ],
  blank: (siblings) => ({ id: nextId('item:found', siblings, 'id'), name: '', description: '', reads: '' }),
  title: (row) => text(row.name, 'New thing'),
  add: 'Add a thing that lies there',
  max: 3,
};

const PLACE_FINDS: PlayRows = {
  fields: [
    { key: 'id', label: 'Place', kind: 'ref', refs: ['places'] },
    { key: 'spots', label: 'What can be searched there', kind: 'list', rows: {
      fields: [
        { key: 'name', label: 'What it is called, as anybody there sees it', kind: 'text' },
        { key: 'check_difficulty', label: 'How hard it is to search (1 to 30)', kind: 'number', min: 1, max: 30 },
        { key: 'things', label: 'What lies in it', kind: 'list', rows: FOUND_THINGS },
        { key: 'id', label: 'Spot id', kind: 'text' },
      ],
      blank: (siblings) => ({ id: nextId('spot:found', siblings, 'id'), name: '', check_difficulty: 10, things: [] }),
      title: (row) => text(row.name, 'New spot'),
      add: 'Add a spot',
      max: 6,
    } },
    { key: 'inscriptions', label: 'What is written on it, for anybody to read', kind: 'list', rows: {
      fields: [
        { key: 'name', label: 'What the player sees (“a small stone by the wall”)', kind: 'text' },
        { key: 'reads', label: 'What it reads (a text’s id)', kind: 'text' },
        { key: 'id', label: 'Inscription id', kind: 'text' },
      ],
      blank: (siblings) => ({ id: nextId('inscription:found', siblings, 'id'), name: '', reads: '' }),
      title: (row) => text(row.name, 'New inscription'),
      add: 'Add an inscription',
      max: 6,
    } },
  ],
  blank: () => ({ id: '', spots: [], inscriptions: [] }),
  title: (row, name) => name(row.id),
  add: 'Add a place',
};

const drafted = (draft: RpgPlaySectionsDraft, key: string): PlayRow[] => asRecords((draft as Record<string, unknown>)[key]);

const MADE = /^(?:item|spot|inscription):found-\d+$/;

/** The rows with an id nothing else in the draft has on each spot, inscription or thing just added: the form names a new
 * row by its own list alone, and another place's list may have that id already. */
function withFreeIds(before: PlayRow[], after: PlayRow[]): PlayRow[] {
  const listed = (places: PlayRow[]) => places.flatMap((place) => asRecords(place.spots).flatMap((spot) => [spot, ...asRecords(spot.things)])
    .concat(asRecords(place.inscriptions)));
  const ids = listed(after).map((row) => String(row.id ?? ''));
  if (ids.length !== listed(before).length + 1) return after;
  const named = (rows: PlayRow[], earlier: unknown): PlayRow[] => {
    const id = String(rows.at(-1)?.id ?? '');
    if (rows.length <= asRecords(earlier).length || !MADE.test(id) || ids.filter((one) => one === id).length < 2) return rows;
    return [...rows.slice(0, -1), { ...rows.at(-1), id: nextId(id.slice(0, id.lastIndexOf('-')), ids.map((one) => ({ id: one })), 'id') }];
  };
  return after.map((place, at) => ({
    ...place,
    ...(place.spots ? { spots: named(asRecords(place.spots), before[at]?.spots).map((spot, index) => (spot.things
      ? { ...spot, things: named(asRecords(spot.things), asRecords(before[at]?.spots)[index]?.things) } : spot)) } : {}),
    ...(place.inscriptions ? { inscriptions: named(asRecords(place.inscriptions), before[at]?.inscriptions) } : {}),
  }));
}

/** The draft with a story World Forge wrote in it, for the author to change and save: the story, its texts, and what
 * lies in the places for it beside what the draft has there already. */
export function withOldStory(draft: RpgPlaySectionsDraft, forged: RpgForgedOldStory): RpgPlaySectionsDraft {
  const finds = drafted(draft, 'place_finds').map((row) => ({ ...row }));
  for (const more of forged.place_finds as unknown as PlayRow[]) {
    const held = finds.find((row) => row.id === more.id);
    if (!held) finds.push(more);
    else for (const key of ['spots', 'inscriptions']) held[key] = [...asRecords(held[key]), ...asRecords(more[key])];
  }
  return { ...draft, old_stories: [...drafted(draft, 'old_stories'), forged.story] as never,
    texts: { ...asRecord((draft as Record<string, unknown>).texts), ...forged.texts } as never, place_finds: finds as never };
}

/** What a draft may name, with the spots, inscriptions and things its own ``place_finds`` add before it is saved. */
export function withDraftedFinds(refs: RpgPlaySectionsReferences, draft: RpgPlaySectionsDraft): RpgPlaySectionsReferences {
  const added: Record<'spots' | 'inscriptions' | 'things', PlayRow[]> = { spots: [], inscriptions: [], things: [] };
  for (const place of drafted(draft, 'place_finds')) {
    added.spots.push(...asRecords(place.spots));
    added.inscriptions.push(...asRecords(place.inscriptions));
    added.things.push(...asRecords(place.spots).flatMap((spot) => asRecords(spot.things)).filter((thing) => thing.reads)
      .map((thing) => ({ ...thing, id: String(thing.id ?? '').replace(/^item:/, 'thing:') })));
  }
  const merged = (key: keyof typeof added) => {
    const held = refs[key] ?? [];
    return [...held, ...added[key].filter((row) => row.id && !held.some((one) => one.id === row.id))
      .map((row) => ({ id: String(row.id), name: text(row.name, String(row.id)) }))];
  };
  return { ...refs, spots: merged('spots'), inscriptions: merged('inscriptions'), things: merged('things') };
}

export const STORY_SECTIONS: PlaySection[] = [
  {
    id: 'old_stories', label: 'Old stories', summary: 'What happened here long ago, in the pieces it is found by. Nothing tells the player there is one to find.',
    rows: STORIES, read: readStories, write: writeStories,
  },
  {
    id: 'texts', label: 'Texts', summary: 'The words of letters, diaries, notices and inscriptions. A player sees them only once they have read the thing or the place that carries them.',
    rows: TEXTS, read: readTexts, write: writeTexts,
  },
  {
    id: 'place_finds', label: 'Places to search', summary: 'What can be searched and read in a place, beside what the place’s own page says.',
    rows: PLACE_FINDS, read: (draft) => drafted(draft, 'place_finds'), write: (draft, rows) => ({ ...draft, place_finds: withFreeIds(drafted(draft, 'place_finds'), rows) as never }),
  },
];

const ABOUT_FINDS: Record<string, string> = {
  play_section_bad_text: 'A text', play_section_bad_story: 'The old story', play_section_told_early: 'The quest', play_section_bad_hidden_place: 'The hidden place',
  play_section_bad_owner: 'The place', play_section_bad_finds: 'What can be found there:',
};

/** What the checks found of the stories, the texts and the hidden places, in the checks' own words; "" for another's.
 * An id may hold colons: what is wrong comes after the first ": ". */
export function describeFind(finding: string, name: NameOf): string {
  const [code, section = '', ...rest] = finding.split(':');
  const said = rest.join(':');
  if (code === 'play_section_left_to_nobody') {
    return `Somebody left ${name(said)}, and nobody owns it now: anyone may go in (a note: it can be published)`;
  }
  if (!(code in ABOUT_FINDS)) return '';
  if (section === 'texts') return `${ABOUT_FINDS[code]}: ${said}`;
  const at = said.indexOf(': ');
  return at < 0 ? `${ABOUT_FINDS[code]} ${name(said)} is not written well`
    : `${ABOUT_FINDS[code]} ${name(said.slice(0, at))}: ${said.slice(at + 2)}`;
}
