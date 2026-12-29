/** What a creature's blow or power does to the ground of a fight (docs/rpg/design/fight-tactics.md, 12), as the world
 * editor's form asks for it: how far it sends back whoever it hits, and what a power leaves, a hazard on the ground or a
 * creature it calls, which is a row of its own inside the power (``leaves``) and nothing at all when it leaves none. */
import type { PlayField, PlayRow } from './rpgPlaySectionFields';

export const PUSHES: PlayField = {
  key: 'pushes', label: 'Pushes whoever it hits back (squares, 1 to 3; empty: not at all)', kind: 'number', min: 1, max: 3, nullable: true,
};

const left = (row: PlayRow): PlayRow | null =>
  (row.leaves && typeof row.leaves === 'object' && !Array.isArray(row.leaves) ? row.leaves as PlayRow : null);

/** One of the fields of what is left, shown when it is of that kind. */
function own(key: string, field: Record<string, unknown> & { label: string; kind: string }, of = 'hazard'): PlayField {
  return {
    ...field, key: `leaves_${key}`, shown: (row) => left(row)?.kind === of, read: (row) => left(row)?.[key],
    edit: (row, next) => ({ ...row, leaves: { ...left(row), [key]: next } }),
  } as PlayField;
}

/** The fields of what a power leaves, with the kinds of harm the editor names. */
export const leavesFields = (harms: Array<[string, string]>): PlayField[] => [
  { key: 'leaves', label: 'Leaves behind', kind: 'select', nullable: 'Nothing',
    options: [['hazard', 'Ground that harms whoever is on it'], ['summon', 'A creature that fights beside it']],
    read: (row) => left(row)?.kind ?? null,
    edit: (row, next) => ({ ...row, leaves: next === 'summon' ? { kind: next, creature: '' }
      : next ? { kind: next, squares: 'one', turns: 3, harm: harms[0][0], damage_min: 1, damage_max: 4 } : null }) },
  own('creature', { label: 'The creature it calls (one that calls nobody itself)', kind: 'ref', refs: ['creatures'] }, 'summon'),
  own('squares', { label: 'It lies on', kind: 'select', options: [['one', 'One square'], ['burst', 'A square and those around it (it is prepared first)']] }),
  own('turns', { label: 'For how many rounds', kind: 'number', min: 1, max: 5 }),
  own('harm', { label: 'Its kind of harm', kind: 'select', options: harms }),
  own('damage_min', { label: 'Its damage from', kind: 'number', min: 1, max: 8 }),
  own('damage_max', { label: 'Its damage to', kind: 'number', min: 1, max: 8 }),
];
