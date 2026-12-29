/** The wizard's family step (docs/rpg/design/family.md, section 9, Q-393): up to three relatives, made into one graph
 * by the server's code (`rules/family/hero_kin.py`), which refuses with the reason a choice it can't make whole. */

export const HERO_FAMILY_MOST = 3;
export const HERO_KIN_NAME_MAX_CHARS = 60;

export type HeroKinWho = 'parent' | 'step_parent' | 'sibling' | 'spouse' | 'child';
export type HeroBand = 'adult' | 'elder';
export type PartnerState = 'wed' | 'couple' | 'separated' | 'ended';

export const HERO_KIN_WHO: Array<{ value: HeroKinWho; label: string }> = [
  { value: 'parent', label: 'A parent' },
  { value: 'step_parent', label: 'A step-parent' },
  { value: 'sibling', label: 'A brother or sister' },
  { value: 'spouse', label: 'A spouse' },
  { value: 'child', label: 'A child' },
];

export const PARENTS_STATES: Array<{ value: PartnerState; label: string }> = [
  { value: 'wed', label: 'married' },
  { value: 'couple', label: 'together, unmarried' },
  { value: 'separated', label: 'separated' },
  { value: 'ended', label: 'parted' },
];

export type KinPronouns = 'she/her' | 'he/him' | 'they/them';
export const KIN_PRONOUNS: KinPronouns[] = ['she/her', 'he/him', 'they/them'];

export interface HeroKinChoice {
  who: HeroKinWho;
  name: string;
  /** What the storyteller calls them; not stated: by name only. */
  pronouns?: KinPronouns;
  /** One line about them, data to the narrator. */
  line?: string;
  /** A step-parent raised the hero (a parent by raising). */
  raised?: boolean;
  /** How a step-parent stands with the hero's parent: married by default. */
  state?: 'wed' | 'couple' | 'separated';
  /** A grown child (an elder hero only). */
  grown?: boolean;
}

export interface HeroFamily {
  band: HeroBand;
  relatives: HeroKinChoice[];
  /** How the two parents stood with each other, when both are chosen. */
  parents?: PartnerState;
}

/** Why the family can't be sent as chosen, or "" (the server still has the last word). */
export function heroFamilyProblem(family: HeroFamily): string {
  const rows = family.relatives.filter((row) => row.name.trim());
  const count = (who: HeroKinWho) => rows.filter((row) => row.who === who).length;
  if (rows.length > HERO_FAMILY_MOST) return `At most ${HERO_FAMILY_MOST} relatives.`;
  if (count('parent') > 2) return 'Two parents at most.';
  if (count('spouse') > 1) return 'One spouse at a time.';
  if (count('step_parent') && !count('parent')) return 'A step-parent is the partner of a parent you choose.';
  if (count('step_parent') > 1) return 'One step-parent at most.';
  const step = rows.find((row) => row.who === 'step_parent');
  const parents = family.parents ?? 'wed';
  if (step && count('parent') === 2 && (parents === 'wed' || parents === 'couple')) {
    return 'Your parents are together: for a step-parent, they must have parted or separated.';
  }
  if (step && count('parent') === 2 && parents === 'separated' && (step.state ?? 'wed') === 'wed') {
    return 'A separated parent may not marry again: make the step-parent their partner instead.';
  }
  if (rows.some((row) => row.who === 'child' && row.grown) && family.band !== 'elder') return 'A grown child needs an elder hero.';
  const young = rows.some((row) => row.who === 'child' && !row.grown);
  // A young child lives with a grown relative chosen here: a spouse, a parent, a step-parent or a sibling (a grown
  // child of the hero's is not one; the server refuses it too).
  if (young && !rows.some((row) => row.who !== 'child')) return 'A young child lives with your spouse or another relative chosen here.';
  return '';
}

/** The request's `hero_family` and `hero_band`, or nothing when the hero is an adult with no kin chosen. */
export function heroFamilyRequest(family: HeroFamily | undefined): { hero_family?: Array<Record<string, unknown>>; hero_band?: HeroBand } {
  if (!family) return {};
  const rows = family.relatives
    .map((row) => ({ ...row, name: row.name.trim().slice(0, HERO_KIN_NAME_MAX_CHARS) }))
    .filter((row) => row.name)
    .slice(0, HERO_FAMILY_MOST);
  const firstParent = rows.findIndex((row) => row.who === 'parent') + 1;
  const keeper = rows.findIndex((row) => row.who === 'spouse') + 1 || rows.findIndex((row) => row.who !== 'child') + 1;
  const sent = rows.map((row) => {
    const out: Record<string, unknown> = { who: row.who, name: row.name };
    if (row.pronouns) out.pronouns = row.pronouns;
    if (row.line?.trim()) out.line = row.line.trim().slice(0, 200);
    if (row.who === 'parent' && family.parents) out.parents = family.parents;
    if (row.who === 'step_parent') {
      out.partner_of = firstParent;
      out.raised = row.raised === true;
      out.state = row.state ?? 'wed';
    }
    if (row.who === 'child') {
      if (row.grown) out.grown = true;
      else if (keeper) out.lives_with = keeper;
    }
    return out;
  });
  return {
    ...(sent.length ? { hero_family: sent } : {}),
    ...(family.band !== 'adult' || sent.length ? { hero_band: family.band } : {}),
  };
}

const WHO_VALUES = new Set<string>(HERO_KIN_WHO.map((option) => option.value));
const PARENT_VALUES = new Set<string>(PARENTS_STATES.map((option) => option.value));

/** The family the server proposed from the hero's background (family.md, section 9), in the form's shape; null when none. */
export function heroFamilyFromProposal(raw: unknown): HeroFamily | null {
  if (!raw || typeof raw !== 'object') return null;
  const given = raw as Record<string, unknown>;
  const relatives: HeroKinChoice[] = (Array.isArray(given.relatives) ? given.relatives : [])
    .filter((row): row is Record<string, unknown> => !!row && typeof row === 'object')
    .filter((row) => WHO_VALUES.has(String(row.who)) && typeof row.name === 'string' && row.name.trim() !== '')
    .slice(0, HERO_FAMILY_MOST)
    .map((row) => ({
      who: row.who as HeroKinWho,
      name: String(row.name).slice(0, HERO_KIN_NAME_MAX_CHARS),
      ...(KIN_PRONOUNS.includes(row.pronouns as KinPronouns) ? { pronouns: row.pronouns as KinPronouns } : {}),
      ...(typeof row.line === 'string' && row.line ? { line: row.line.slice(0, 200) } : {}),
      ...(row.who === 'step_parent' ? { state: 'wed' as const, raised: row.raised !== false } : {}),
      ...(row.who === 'child' && row.grown === true ? { grown: true } : {}),
    }));
  const parents = PARENT_VALUES.has(String(given.parents)) ? (given.parents as PartnerState) : undefined;
  return { band: given.band === 'elder' ? 'elder' : 'adult', relatives, ...(parents ? { parents } : {}) };
}
