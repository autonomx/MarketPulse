import type { NameOf, PlayRow, PlayRows, RefKind } from './rpgPlaySectionFields';

/** The play-section form's shared pieces (RQ-4.1): new ids, plain text, and a quest condition's fields, which quest
 * steps and a broker's jobs both use. */
export function nextId(prefix: string, siblings: PlayRow[], key: string): string {
  const taken = new Set(siblings.map((row) => String(row[key] ?? '')));
  let index = siblings.length + 1;
  while (taken.has(`${prefix}-${index}`)) index += 1;
  return `${prefix}-${index}`;
}

export function text(value: unknown, fallback: string): string {
  return typeof value === 'string' && value.trim() ? value : fallback;
}

/** What a quest condition's subject is chosen from, by the condition's kind (a check names its kind instead). */
export const CONDITION_SUBJECTS: Record<string, RefKind[] | null> = {
  reach: ['places'], talk: ['people'], hold: ['items'], defeat: ['creatures'], companion: ['people'], check: null,
  give: ['items'], regard: ['people'], fact: null, guise: ['groups', 'trades'], freed: ['people'],
};

/** The checks a step may ask (``rules/checks.py``). */
export const CHECK_KINDS: Array<[string, string]> = [
  ['persuade', 'Persuade'], ['intimidate', 'Intimidate'], ['deceive', 'Deceive'], ['haggle', 'Haggle'],
  ['sneak', 'Sneak'], ['climb', 'Climb'], ['pick_lock', 'Pick a lock'], ['recall_lore', 'Recall lore'],
  ['search', 'Search'], ['notice', 'Notice'], ['medicine', 'Medicine'],
  ['handle', 'Handle a beast'],
];

const CONDITION_VERBS: Record<string, string> = {
  reach: 'Reach', talk: 'Talk to', hold: 'Hold', defeat: 'Defeat', check: 'Pass a check to', companion: 'Travel with',
  give: 'Give', fact: 'Have', regard: 'Be thought well of by', freed: 'Free',
};

export function conditionText(row: PlayRow, name: NameOf): string {
  const kind = String(row.kind ?? '');
  const check = CHECK_KINDS.find(([value]) => value === row.subject);
  const subject = kind === 'check' ? (check ? check[1].toLowerCase() : text(row.subject, 'do something'))
    : kind === 'companion' && row.subject === 'anyone' ? 'a companion' : name(row.subject);
  const count = kind === 'defeat' && Number(row.count ?? 1) > 1 ? `${String(row.count)} × ` : '';
  const about = kind === 'talk' && Array.isArray(row.about) && row.about.length ? ` about ${row.about.join(' / ')}` : '';
  if (kind === 'fact') return `Have ${text(row.subject, 'a fact')} = ${String(row.value ?? true)}`;
  if (kind === 'regard') return `Be thought of by ${subject} at least ${String(row.at_least ?? 0)}`;
  if (kind === 'guise') return `Be taken for one of ${subject} by ${name(row.target)}`;
  const to = kind === 'give' && row.target ? ` to ${name(row.target)}` : '';
  return `${CONDITION_VERBS[kind] ?? 'Do'} ${count}${subject}${about}${to}`;
}

export const CONDITIONS: PlayRows = {
  fields: [
    { key: 'kind', label: 'What it asks', kind: 'select', options: [
      ['reach', 'Reach a place'], ['talk', 'Talk to someone'], ['hold', 'Hold an item'], ['defeat', 'Defeat a creature'],
      ['check', 'Pass a check'], ['companion', 'Travel with a companion'], ['give', 'Give an item'],
      ['fact', 'Have a world fact hold'], ['regard', 'Be thought well of by someone'],
      ['guise', 'Talk to someone who takes the hero for one of a group or trade'], ['freed', 'Free someone held'],
    ] },
    { key: 'subject', label: 'Of', kind: 'subject', by: 'kind' },
    { key: 'about', label: 'About (talk: any of these words, comma separated)', kind: 'tags' },
    { key: 'count', label: 'How many (defeat)', kind: 'number', min: 1, max: 50 },
    { key: 'target', label: 'Against (check), to (give) or taken in (a guise, which needs one)', kind: 'ref', refs: ['people', 'creatures', 'places', 'items'], optional: 'Whoever is there' },
    { key: 'value', label: 'Value (fact)', kind: 'text' },
    { key: 'at_least', label: 'At least (regard, -100 to 100)', kind: 'number', min: -100, max: 100 },
  ],
  blank: () => ({ kind: 'reach', subject: '', about: [], count: 1, target: '', value: 'true', at_least: 0 }),
  title: conditionText,
  add: 'Add condition',
};
