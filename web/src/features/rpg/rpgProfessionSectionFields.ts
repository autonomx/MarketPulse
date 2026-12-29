import type { RpgPlaySectionsDraft } from './api/rpgWorldPlaySectionsClient';
import type { NameOf, PlayField, PlayRow, PlayRows, PlaySection } from './rpgPlaySectionFields';
import { asRecord, asRecords } from './rpgValues';

/**
 * A world's professions (professions.md, section 11), one section of its draft in five lists: its recipes, its special
 * materials, what its places give, what is found there, and its words for the trades. What a recipe leaves out the
 * game works out as for any thing of its kind.
 */
const TRADES: Array<[string, string]> = [
  ['smithing', 'Smithing'], ['carpentry', 'Carpentry'], ['weaving', 'Weaving'], ['fine_work', 'Fine work'], ['healing', 'Healing'],
  ['cooking', 'Cooking'], ['masonry', 'Masonry'],
];
const LEVELS: Array<[string, string]> = [
  ['anybody', 'Anybody'], ['learning', 'Somebody learning the trade'], ['able', 'Somebody able in it'], ['master', 'A master of it'],
];
const RICH: Array<[string, string]> = [['poor', 'Little'], ['fair', 'Some'], ['rich', 'Much']];
const SHARES = 1000;

/** A choice that can be left to the game: chosen as nothing, kept as ``null``. */
const orNull = (key: string): Pick<PlayField, 'edit'> => ({ edit: (row, next) => ({ ...row, [key]: next || null }) });

const GOODS: PlayRows = {
  fields: [
    { key: 'group', label: 'Goods', kind: 'ref', refs: ['goods_groups'] },
    { key: 'share', label: `Its part of ${SHARES}`, kind: 'number', min: 1, max: SHARES },
  ],
  blank: (siblings) => ({ group: '', share: Math.max(1, SHARES - siblings.reduce((sum, row) => sum + Number(row.share ?? 0), 0)) }),
  title: (row, name) => `${name(row.group)}: ${String(row.share ?? 0)} of ${SHARES}`,
  add: 'Add goods',
  max: 4,
};

const EXACT: PlayRows = {
  fields: [
    { key: 'item_id', label: 'Item', kind: 'ref', refs: ['items'] },
    { key: 'quantity', label: 'How many', kind: 'number', min: 1, max: 20 },
  ],
  blank: () => ({ item_id: '', quantity: 1 }),
  title: (row, name) => `${String(row.quantity ?? 1)} × ${name(row.item_id)}`,
  add: 'Add an exact thing',
  max: 3,
};

const RECIPES: PlayRows = {
  fields: [
    { key: 'makes', label: 'Makes', kind: 'ref', refs: ['items'], read: (row) => asRecord(row.makes).item_id,
      edit: (row, next) => ({ ...row, makes: { quantity: 1, ...asRecord(row.makes), item_id: next } }) },
    { key: 'quantity', label: 'How many (one piece of gear; up to 20 of a thing that is used up; up to 10 bundles of shots)', kind: 'number', min: 1, max: 20,
      read: (row) => asRecord(row.makes).quantity ?? 1, edit: (row, next) => ({ ...row, makes: { ...asRecord(row.makes), quantity: next } }) },
    { key: 'trade', label: 'Trade', kind: 'ref', refs: ['making_trades'], optional: 'The usual one for such a thing', ...orNull('trade') },
    { key: 'level', label: 'Made by', kind: 'select', options: LEVELS, nullable: 'As its rarity asks',
      read: (row) => (row.level === '' ? 'anybody' : row.level), edit: (row, next) => ({ ...row, level: next === 'anybody' ? '' : next || null }) },
    { key: 'station', label: 'Made at', kind: 'ref', refs: ['stations'], optional: 'The usual station', ...orNull('station') },
    { key: 'hours', label: 'Hours (empty: by its worth)', kind: 'number', min: 1, max: 10, nullable: true },
    { key: 'goods', label: `Goods, by their part of what they are worth together (${SHARES} in all)`, kind: 'list', rows: GOODS },
    { key: 'items', label: 'Exact things it can’t be made without', kind: 'list', rows: EXACT },
    { key: 'known', label: 'Everybody knows how (nobody has to learn it)', kind: 'bool' },
    { key: 'note', label: 'What is said of it', kind: 'textarea' },
  ],
  blank: () => ({
    makes: { item_id: '', quantity: 1 }, trade: null, level: null, station: null, hours: null,
    goods: [{ group: '', share: SHARES }], items: [], known: false, note: '',
  }),
  title: (row, name) => name(asRecord(row.makes).item_id),
  add: 'Add recipe',
};

const MATERIALS: PlayRows = {
  fields: [
    { key: 'item_id', label: 'Item', kind: 'ref', refs: ['items'] },
    { key: 'group', label: 'Stands in for', kind: 'ref', refs: ['goods_groups'] },
    { key: 'units', label: 'How much of it', kind: 'number', min: 1, max: 20 },
    { key: 'gives', label: 'Gives the piece', kind: 'ref', refs: ['properties'] },
    { key: 'on', label: 'On', kind: 'refs', refs: ['gear_kinds'] },
  ],
  blank: () => ({ item_id: '', group: '', units: 1, gives: '', on: [] }),
  title: (row, name) => `${name(row.item_id)}: ${name(row.gives)}`,
  add: 'Add special material',
};

const PLACE_GOODS: PlayRows = {
  fields: [
    { key: 'good', label: 'Goods', kind: 'ref', refs: ['ground_goods'] },
    { key: 'rich', label: 'How much there is', kind: 'select', options: RICH },
  ],
  blank: () => ({ good: '', rich: 'fair' }),
  title: (row, name) => `${name(row.good)} — ${(RICH.find(([key]) => key === row.rich) ?? RICH[1])[1].toLowerCase()}`,
  add: 'Add goods',
};

const YIELDS: PlayRows = {
  fields: [
    { key: 'place', label: 'Place', kind: 'ref', refs: ['places'] },
    { key: 'goods', label: 'What its ground gives (nothing here: it gives nothing at all)', kind: 'list', rows: PLACE_GOODS },
  ],
  blank: () => ({ place: '', goods: [{ good: '', rich: 'fair' }] }),
  title: (row, name) => `${name(row.place)} — ${asRecords(row.goods).map((good) => name(good.good).toLowerCase()).join(', ') || 'nothing'}`,
  add: 'Add a place',
};

const FOUND: PlayRows = {
  fields: [
    { key: 'item_id', label: 'Item', kind: 'ref', refs: ['items'] },
    { key: 'weight', label: 'How likely beside the others (1–100)', kind: 'number', min: 1, max: 100 },
    { key: 'once', label: 'Only once in a campaign', kind: 'bool' },
  ],
  blank: () => ({ item_id: '', weight: 1, once: false }),
  title: (row, name) => `${name(row.item_id)}${row.once ? ' (once)' : ''}`,
  add: 'Add a thing',
  max: 12,
};

const FINDS: PlayRows = {
  fields: [
    { key: 'place', label: 'At a place', kind: 'ref', refs: ['places'], optional: 'On a kind of ground', edit: (row, next) => ({ ...row, place: next, ground: next ? '' : row.ground }) },
    { key: 'ground', label: 'On any ground of a kind', kind: 'ref', refs: ['grounds'], optional: 'Choose…', shown: (row) => !row.place },
    { key: 'things', label: 'What is found', kind: 'list', rows: FOUND },
  ],
  blank: () => ({ place: '', ground: '', things: [{ item_id: '', weight: 1, once: false }] }),
  title: (row, name) => name(row.place || row.ground),
  add: 'Add finds',
};

const TRADE_WORDS: PlayRows = {
  fields: [
    { key: 'trade', label: 'Trade', kind: 'select', options: TRADES },
    { key: 'word', label: 'Is called here', kind: 'text' },
  ],
  blank: (siblings) => {
    const free = TRADES.find(([trade]) => !siblings.some((row) => row.trade === trade)) ?? TRADES[0];
    return { trade: free[0], word: free[1].toLowerCase() };
  },
  title: (row) => `${tradeName(row.trade)}: ${String(row.word ?? '')}`,
  add: 'Add a word',
  max: TRADES.length,
};

function tradeName(trade: unknown): string {
  return TRADES.find(([key]) => key === trade)?.[1] ?? String(trade ?? '');
}

/** The draft's section, or an empty one: a draft from before professions has none. */
const section = (draft: RpgPlaySectionsDraft): PlayRow => asRecord((draft as Record<string, unknown>).professions);

function part(id: PlaySection['id'], key: string, label: string, summary: string, rows: PlayRows): PlaySection {
  return {
    id, label, summary, rows, published: 'professions',
    read: (draft) => asRecords(section(draft)[key]),
    write: (draft, next) => ({ ...draft, professions: { ...section(draft), [key]: next } as never }),
  };
}

export const PROFESSION_SECTIONS: PlaySection[] = [
  part('recipes', 'recipes', 'Recipes', 'How the world’s own things are made, where that differs from the usual way for a thing of their kind.', RECIPES),
  part('materials', 'materials', 'Special materials', 'Things that stand in for ordinary goods and leave their mark on the piece they go into.', MATERIALS),
  part('yields', 'yields', 'What a place gives', 'What can be gathered at a place, instead of what its ground usually bears. A row without goods is ground that bears nothing.', YIELDS),
  part('finds', 'finds', 'Finds', 'What a hero may come upon while they gather, at one place or on one kind of ground.', FINDS),
  {
    id: 'trade_words', label: 'Trade names', summary: 'What the trades are called in this world. One left out keeps its usual name.', published: 'professions',
    rows: TRADE_WORDS,
    read: (draft) => Object.entries(asRecord(section(draft).trade_words)).map(([trade, word]) => ({ trade, word })),
    write: (draft, rows) => {
      const words = Object.fromEntries(rows.map((row) => [String(row.trade), String(row.word ?? '')]));
      if (Object.keys(words).length !== rows.length) return draft;  // a trade has one word
      return { ...draft, professions: { ...section(draft), trade_words: words } as never };
    },
  },
];

const NOTE = '(a note: it can be published)';
const THINGS: Record<string, string> = {  // about a thing, by its name
  recipe_twice: 'has two recipes; it can have one',
  recipe_needs_itself: 'needs itself to be made, directly or through what it is made from',
  recipe_for_a_unique: 'is the only one of its kind, so it can’t have a recipe',
  recipe_for_a_writing: 'is a writing or a permit, which nobody makes',
  recipe_without_a_trade: 'is of a kind no trade makes: name the trade in its recipe',
  recipe_makes_too_many: 'is made in too great a number: one piece of gear, 20 of a thing that is used up, 10 bundles of shots',
  recipe_of_gear_alone: 'is made of gear alone: a recipe that takes a piece of gear needs goods too',
  recipe_pays_too_much: 'is worth more than a quarter above what it is made of: name dearer things, or fewer made at once',
  material_twice: 'is a special material twice',
  material_gives_nothing: 'gives something the pieces it goes on can’t have',
  yield_twice: 'has two rows of what it gives; it can have one',
  recipe_input_nowhere: `is needed for a recipe and to be had nowhere: let someone sell it, a creature leave it, a place hold it or a quest give it ${NOTE}`,
  pattern_nowhere: `can’t be learned by anyone: let someone teach how it is made, a writing hold it or someone sell one to take apart ${NOTE}`,
  teaches_no_pattern: `is taught by someone or some writing, and nobody has to learn it or nobody can make it, so nothing comes of it ${NOTE}`,
};
const OF_A_TRADE: Record<string, string> = {
  trade_nobody: 'nobody in the world is able in it: give someone the trade',
  trade_no_start: 'a hero can’t get on in it: there is nothing simple they could make and nobody to teach them. Give a place the goods for a common thing, or let someone teach it',
  trade_nothing_finer: 'it ends at “able”: the world has nothing of it above common. Add an uncommon thing of its kind',
  trade_closed: 'it ends at “able”: nothing of it above common can be had by making it. See to the goods, the exact things and who teaches them',
  trade_no_master: 'its last step has to be learned alone: there is no master to learn from and no famous piece to study',
  trade_lessons_only: 'nothing of it can be made again and again, so only lessons bring a hero on',
  trade_lives_unnamed: 'someone keeps a shop by it, and the world has no recipe of its own for it',
};
const DROPPED: Record<string, string> = {  // why a making World Forge proposed was left out, by the check's word
  recipe_for_a_common_thing: 'a common thing needs no recipe of its own',
  recipe_unfit: 'what it is made of can’t be read as a recipe',
  recipe_one_too_many: 'World Forge gives a world twelve recipes at most',
  unknown_item: 'it names a thing the world hasn’t got',
  teaches_and_is_no_writing: 'it teaches a making and is no writing',
  teaches_too_many: 'it teaches more than three makings, or one twice',
  teaches_what_nobody_learns: 'it teaches how something is made that nobody has to learn or nobody can make',
};
const STATIONS: Record<string, string> = { forge: 'a forge', workbench: 'a workbench', table: 'an apothecary’s table', hearth: 'a kitchen hearth' };
const SHAPE: Record<string, string> = {  // the server's own word ends a ``play_section_invalid`` finding
  recipe_takes_nothing: 'A recipe takes nothing: name its goods or its exact things',
  recipe_shares_not_1000: `The parts of a recipe’s goods don’t add up to ${SHARES}`,
  recipe_good_named_twice: 'A recipe names the same goods twice',
  recipe_item_named_twice: 'A recipe names the same exact thing twice',
  yield_good_named_twice: 'A place gives the same goods twice',
  finds_name_a_place_or_a_ground: 'Finds need either a place or a kind of ground',
};

/** What a finding about professions means, or '' for one that isn't about them. */
export function describeProfession(finding: string, name: NameOf): string {
  const [code, where, ...rest] = finding.split(':');
  if (where !== 'professions') return '';
  const what = code.replace(/^play_section_/, '');
  const which = rest.join(':');
  if (what === 'invalid') {
    const shape = Object.keys(SHAPE).find((key) => finding.includes(key));
    return shape ? `Professions: ${SHAPE[shape]}` : '';
  }
  if (what === 'professions_unread') return `Professions: how far each trade goes couldn’t be looked at. Mend what is listed as wrong first ${NOTE}`;
  if (what === 'recipe_loses') {
    const levels = rest[rest.length - 1];
    return `Professions: at level ${levels}, ${name(rest.slice(0, -1).join(':'))} is worth less than what it is made of ${NOTE}`;
  }
  if (what === 'making_dropped') {
    const why = rest[rest.length - 1];
    const words = DROPPED[why] ?? (THINGS[why] ? `it ${THINGS[why]}` : 'it failed a check');
    return `Professions: World Forge’s own way to make ${name(rest.slice(0, -1).join(':'))} was left out: ${words} ${NOTE}`;
  }
  if (what === 'station_nobody') return `Professions: nobody keeps ${STATIONS[which] ?? which}, which some of the world’s things are made at ${NOTE}`;
  if (OF_A_TRADE[what]) return `${tradeName(which)}: ${OF_A_TRADE[what]} ${NOTE}`;
  return THINGS[what] ? `Professions: ${name(which)} ${THINGS[what]}` : '';
}
