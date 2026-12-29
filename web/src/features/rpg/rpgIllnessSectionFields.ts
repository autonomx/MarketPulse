import type { RpgPlaySectionsDraft } from './api/rpgWorldPlaySectionsClient';
import type { PlayField, PlayRow, PlayRows } from './rpgPlaySectionFields';
import { asRecord } from './rpgValues';

/**
 * A world's illnesses in its own words (disease-and-medicine.md, section 13): one row for each of the game's six kinds
 * it names, stored by kind. A blank word and a blank number are the game's own; a tuned number stays inside the kind's
 * bounds (``rules/illness_kits.py``), which the server says when one does not fit.
 */
const KINDS: Array<[string, string]> = [
  ['fever', 'A fever (from breath to breath)'], ['cough', 'A wasting cough (from breath to breath)'],
  ['enteric', 'A gut sickness (from bad water)'], ['rot', 'A creeping rot (by touch)'],
  ['bite', 'A bite sickness (from a creature)'], ['infection', 'A festering wound (from a wound left undressed)'],
];
const WORDS = ['name', 'symptoms', 'description'] as const;
const SPANS = ['wait', 'sick', 'grave'] as const;
const CHANCES = ['grave_chance', 'death'] as const;

const days = (key: string, label: string): PlayField => ({ key, label, kind: 'group', blank: () => ({ from: 1, to: 3 }), fields: [
  { key: 'from', label: 'Days, at least', kind: 'number', min: 0, max: 30 },
  { key: 'to', label: 'Days, at most', kind: 'number', min: 0, max: 30 },
] });

export const ILLNESS_ROWS: PlayRows = {
  fields: [
    { key: 'kind', label: 'Kind', kind: 'select', options: KINDS },
    { key: 'name', label: 'Called, with its article (the grey fever; blank: the game’s word)', kind: 'text' },
    { key: 'symptoms', label: 'What anyone can see (“feverish and weak”)', kind: 'text' },
    { key: 'description', label: 'What is known of it, in a sentence', kind: 'textarea' },
    days('wait', 'Before it shows'), days('sick', 'While sick'), days('grave', 'While gravely ill'),
    { key: 'grave_chance', label: 'Turns grave (percent; empty: the game’s)', kind: 'number', min: 0, max: 40, nullable: true },
    { key: 'death', label: 'Kills, gravely ill and unnursed (percent; empty: the game’s)', kind: 'number', min: 0, max: 40, nullable: true },
  ],
  blank: (siblings) => row(freeKind(new Set(siblings.map((sibling) => String(sibling.kind)))), {}),
  title: (of) => String(of.name ?? '').trim() || (KINDS.find(([kind]) => kind === of.kind)?.[1] ?? 'New illness'),
  add: 'Name an illness',
  max: KINDS.length,
};

function freeKind(taken: Set<string>): string {
  return KINDS.find(([kind]) => !taken.has(kind))?.[0] ?? KINDS[0][0];
}

function row(kind: string, stored: PlayRow): PlayRow {
  const out: PlayRow = { kind };
  for (const key of WORDS) out[key] = String(stored[key] ?? '');
  for (const key of SPANS) {
    const span = stored[key];
    out[key] = Array.isArray(span) ? { from: span[0], to: span[1] } : null;
  }
  for (const key of CHANCES) out[key] = stored[key] ?? null;
  return out;
}

/** The draft's illnesses as the form's rows, in the order they were written. */
export function readIllnesses(draft: RpgPlaySectionsDraft): PlayRow[] {
  return Object.entries(asRecord((draft as Record<string, unknown>).illnesses))
    .map(([kind, stored]) => row(kind, asRecord(stored)));
}

/** The rows by kind, only what was written; no row removes the world's illnesses. Two rows never share a kind: one
 * whose kind another took gets a free one, so its words are not lost. */
export function writeIllnesses(draft: RpgPlaySectionsDraft, rows: PlayRow[]): RpgPlaySectionsDraft {
  const illnesses: Record<string, PlayRow> = {};
  const wanted = new Set(rows.map((of) => String(of.kind)));
  for (const of of rows) {
    const asked = String(of.kind);
    const kind = asked in illnesses ? freeKind(new Set([...wanted, ...Object.keys(illnesses)])) : asked;
    const stored: PlayRow = {};
    for (const key of WORDS) if (String(of[key] ?? '').trim()) stored[key] = of[key];
    for (const key of SPANS) if (of[key]) stored[key] = [Number(asRecord(of[key]).from), Number(asRecord(of[key]).to)];
    for (const key of CHANCES) if (of[key] !== null && of[key] !== undefined && of[key] !== '') stored[key] = Number(of[key]);
    illnesses[kind] = stored;
  }
  return { ...draft, illnesses: illnesses as never };
}
