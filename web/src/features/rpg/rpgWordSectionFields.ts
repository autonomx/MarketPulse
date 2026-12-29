import type { RpgPlaySectionsDraft } from './api/rpgWorldPlaySectionsClient';
import type { PlayField, PlayRow, PlayRows } from './rpgPlaySectionFields';
import { asRecord } from './rpgValues';

/**
 * A world's words for word (news-and-reputation.md, section 12) as one row: what its people call each fame level and
 * each trait, what its crier is called, and its means of word. A blank word is the engine's own; no row removes the
 * world's words (the era's are used). The trait and level names are ``rules/word/reputation.py``'s closed lists.
 */
const LEVELS: Array<[string, string]> = [['heard_of', 'Heard of'], ['known', 'Known'], ['famous', 'Famous']];
const TRAITS: Array<[string, string]> = [
  ['brave', 'Brave'], ['deadly', 'Deadly'], ['cruel', 'Cruel'], ['merciful', 'Merciful'], ['outlaw', 'Outlaw'],
  ['generous', 'Generous'], ['helpful', 'Helpful'], ['trustworthy', 'Trustworthy'], ['oathbreaker', 'Oathbreaker'],
  ['liar', 'Liar'],
];

const blankWords = (names: Array<[string, string]>): PlayRow => Object.fromEntries(names.map(([key]) => [key, '']));
const wordFields = (names: Array<[string, string]>): PlayField[] =>
  names.map(([key, label]) => ({ key, label: `${label} (blank: “${key.replace('_', ' ')}”)`, kind: 'text' }));

export const WORD_ROWS: PlayRows = {
  fields: [
    { key: 'crier', label: 'Its crier is called (the town crier, the herald, a feed booster …)', kind: 'text' },
    { key: 'levels', label: 'Fame, in its words', kind: 'group', fields: wordFields(LEVELS), blank: () => blankWords(LEVELS) },
    { key: 'traits', label: 'What the hero is known for, in its words', kind: 'group', fields: wordFields(TRAITS), blank: () => blankWords(TRAITS) },
    { key: 'means', label: 'Means of word', kind: 'group', fields: [
      { key: 'name', label: 'Called (the feeds, the post …)', kind: 'text' },
      { key: 'divisor', label: 'Word travels this many times faster (1–30)', kind: 'number', min: 1, max: 30 },
      { key: 'coverage', label: 'Reaches (place ids; blank: everywhere)', kind: 'tags' },
      { key: 'bypass', label: 'Needs no messenger', kind: 'bool' },
    ], blank: () => ({ name: '', divisor: 2, coverage: [], bypass: false }) },
  ],
  blank: () => ({ crier: 'the crier', levels: blankWords(LEVELS), traits: blankWords(TRAITS), means: null }),
  title: (row) => `Words for word${String(row.crier ?? '').trim() ? ` — ${String(row.crier).trim()}` : ''}`,
  add: 'Write its words for word',
  max: 1,
};

function filled(value: unknown): Record<string, string> {
  return Object.fromEntries(Object.entries(asRecord(value)).map(([key, word]) => [key, String(word ?? '').trim()])
    .filter(([, word]) => word));
}

/** The draft's words as the form's one row (none when the world wrote none). */
export function readWord(draft: RpgPlaySectionsDraft): PlayRow[] {
  const words = asRecord((draft as Record<string, unknown>).word);
  if (!Object.keys(words).length) return [];
  const means = words.means ? asRecord(words.means) : null;
  return [{
    crier: String(words.crier ?? ''),
    levels: { ...blankWords(LEVELS), ...asRecord(words.levels) },
    traits: { ...blankWords(TRAITS), ...asRecord(words.traits) },
    means: means && { ...means, coverage: Array.isArray(means.coverage) ? means.coverage : [] },
  }];
}

/** The row as the server keeps it: only the words written; no row (or nothing written) removes the world's words. */
export function writeWord(draft: RpgPlaySectionsDraft, rows: PlayRow[]): RpgPlaySectionsDraft {
  const row = asRecord(rows[0]);
  const word: Record<string, unknown> = {};
  const crier = String(row.crier ?? '').trim();
  if (crier) word.crier = crier;
  const levels = filled(row.levels);
  if (Object.keys(levels).length) word.levels = levels;
  const traits = filled(row.traits);
  if (Object.keys(traits).length) word.traits = traits;
  if (row.means) {
    const means = asRecord(row.means);
    const coverage = Array.isArray(means.coverage) ? means.coverage.filter(Boolean) : [];
    const divisor = Math.round(Number(means.divisor ?? 1));
    word.means = { name: String(means.name ?? '').trim(), divisor: Number.isFinite(divisor) ? Math.min(30, Math.max(1, divisor)) : 1,
      coverage: coverage.length ? coverage : 'all', bypass: means.bypass === true };
  }
  return { ...draft, word: word as never };
}
