/**
 * The hero's growth tree as the tree view draws it (docs/rpg/design/ability-trees.md, Q-45).
 *
 * The server reads every node's state from the rules (`rules/player/growth_view.py`) and sends it beside the
 * campaign as `growth`; this file only gives that answer types and lays the abilities out as branches. Nothing here
 * decides what a point buys.
 */
import { firstString } from './rpgAbilityOverview';
import { asList } from './rpgValues';
import { firstNumber, recordValue } from './rpgUiRecords';

/** `closed`: another style's mastery rules it out until the hero retrains (perks-and-styles.md, 5.2). */
export type GrowthNodeState = 'owned' | 'buy' | 'locked' | 'closed';

export const GROWTH_STATE_WORDS: Record<GrowthNodeState, string> = {
  owned: 'Owned', buy: 'Can buy', locked: 'Locked', closed: 'Closed',
};

export interface GrowthNeed {
  /** missing, max, level, practice, point, rank, parent, augment, owned, closed. */
  need: string;
  words: string;
}

export interface GrowthRank {
  rank: number;
  state: GrowthNodeState;
  effects: string;
  needs: GrowthNeed[];
  /** The ranks and points still between the hero and it, for a rank beyond the next. */
  way?: GrowthWay;
}

/** One line of abilities on a skill that ends in a mastery (perks-and-styles.md, 5). */
export interface GrowthStyle {
  id: string;
  name: string;
  summary: string;
}

/** The whole way to an ability from where the hero is: what is still to learn, the ranks it asks for, the points. */
export interface GrowthWay {
  steps: string[];
  /** The ranks it asks for, each with the practice still to earn for it. */
  ranks: Array<{ name: string; rank: number; practice: number }>;
  level: number;
  points: number;
}

export interface GrowthSkill {
  id: string;
  name: string;
  role: string;
  description: string;
  rank: number;
  /** The ranks earned and waiting for a point, and the bar toward the next rank to earn; `maxed`: none is left. */
  practice: { waiting: number; toward: number; earned: number; needed: number; maxed: boolean; canPractise: boolean };
  ranks: GrowthRank[];
  styles: GrowthStyle[];
}

export interface GrowthPower {
  /** What the power draws on; '' for an ability that is no power and only pushes whoever it hits. */
  source: string;
  shape: string;
  reach: string;
  rollsWith: string;
  harm: string;
  harmDoes: string;
  /** A small power that costs nothing but points and leaves no mark. */
  plain: boolean;
  /** The condition it leaves on whoever it hits, what it finds, and what it opens. */
  leaves: string;
  finds: string[];
  opens: string;
  /** What it puts down on the ground of a fight, how far it pushes whoever it hits, and why it would do nothing now
   * (fight-tactics.md, 12). */
  putsDown: string;
  pushes: string;
  refused: string;
  /** What it asks for and what of it is to hand, its uses, what it risks and how it is had (powers.md, 3 and 9). */
  asks: string[];
}

export interface GrowthAbility {
  id: string;
  name: string;
  icon: string;
  description: string;
  kind: string;
  tier: number;
  capstone: boolean;
  /** The style it is a step of, and whether it is that style's mastery. */
  style?: string;
  mastery: boolean;
  way?: GrowthWay;
  levelRequired: number;
  points: number;
  skill?: { skillId: string; rank: number };
  parents: string[];
  augment?: string;
  augmentName?: string;
  cost: Record<string, number>;
  cooldown: number;
  /** How its help lasts: held for a while, ready for the next try, the story's alone, or '' for at once. */
  lasting: '' | 'sustained' | 'readied' | 'story';
  lastingHelp: string;
  /** Whether some of its effects are the story's to tell: no rule keeps them. */
  partlyStory: boolean;
  held: boolean;
  /** The ability held now, which using this one ends. */
  ends: string;
  /** What a power is, in the world's words (powers.md, 4); none for an ordinary ability. */
  power?: GrowthPower;
  /** Whom it mends and what it ends on them; '' for one that mends nobody. */
  mends: string;
  /** What a perk does by itself, in the game's words, and whether it can't with what is in the hero's hand now. */
  perk?: { keeps: string; words: string; stronger: boolean; idle: boolean };
  state: GrowthNodeState;
  needs: GrowthNeed[];
  hotbarSlot?: string;
}

export interface GrowthPath {
  id: string;
  name: string;
  summary: string;
  capability: string;
  chosen: boolean;
  skills: GrowthSkill[];
  abilities: GrowthAbility[];
}

export interface GrowthAttribute {
  attribute: string;
  score: number;
  raised: number;
  state: GrowthNodeState;
  needs: GrowthNeed[];
}

export interface GrowthAugment {
  id: string;
  name: string;
  description: string;
  installed: boolean;
  price: string;
  canInstall: boolean;
  canRemove: boolean;
}

export interface GrowthServices {
  installer?: string;
  installerWords: string[];
  trainer?: string;
  trainerWords: string[];
  capacity: number;
  augments: GrowthAugment[];
  respec: { points: number; price: string; offered: boolean };
  /** The powers somebody here would teach now. */
  teaches: GrowthLesson[];
}

export interface GrowthLesson {
  id: string;
  name: string;
  teacher: string;
  choice: string;
  price: string;
  hours: number;
}

/** What the party's uses left with the owner of a place, and when each is gone. */
export interface GrowthTrail {
  who: string;
  owner: string;
  entries: { place: string; power: string; gone: string }[];
}

export interface GrowthTree {
  level: number;
  points: number;
  pathId: string;
  pools: { stamina: string; power: string };
  paths: GrowthPath[];
  attributes: GrowthAttribute[];
  services: GrowthServices;
  trail: GrowthTrail[];
}

/** An ability, and the abilities that branch off it (their parent), drawn beneath it. */
export interface GrowthBranch {
  ability: GrowthAbility;
  children: GrowthBranch[];
}

/** Where a path's abilities hang: off a rank of one of its skills, or off the path itself (no skill named). */
export interface PathLayout {
  bySkill: Map<string, Array<{ rank: number; branch: GrowthBranch }>>;
  loose: GrowthBranch[];
}

export function growthPower(value: unknown): GrowthPower | undefined {
  const row = recordValue(value);
  const source = firstString(row?.source) ?? '';
  if (!row || !(source || firstString(row.pushes))) return undefined;
  const said = (key: string) => firstString(row[key]) ?? '';
  return { source, shape: said('shape'), reach: said('reach'), rollsWith: said('rolls_with'), harm: said('harm'), harmDoes: said('harm_does'), plain: row.plain === true,
    leaves: said('leaves'), finds: asList(row.finds).map(String).filter(Boolean), opens: said('opens'), asks: asksOf(row),
    putsDown: said('puts_down'), pushes: said('pushes'), refused: said('refused') };
}

function asksOf(row: Record<string, unknown>): string[] {
  const said = (key: string) => firstString(row[key]) ?? '';
  const count = (key: string) => firstNumber(row[key]) ?? 0;
  return [
    said('law'),
    said('tool') && `Needs: ${said('tool')}${row.has_tool === true ? '' : ' (you have none)'}.`,
    said('supply') && `Uses up ${count('takes')} ${said('supply')} (${count('supply_left')} left).`,
    said('device') && `Draws on: ${said('device')} ${row.has_device === true ? `(${count('device_left')} left until dawn)` : '(you have none)'}.`,
    count('uses_most') > 0 && `${count('uses_left')} of ${count('uses_most')} uses left ${said('uses_per') === 'day' ? 'today' : 'this fight'}.`,
    said('working') && `${said('working')}.`,
    said('clash'),
    count('health') > 0 && `Takes ${count('health')} of your health as things stand.`,
    ...asList(row.had_by).map((way) => `${String(way)}.`),
    said('risks'),
  ].filter((line): line is string => Boolean(line));
}

function nodeState(value: unknown): GrowthNodeState {
  return value === 'owned' || value === 'buy' || value === 'closed' ? value : 'locked';
}

function needs(value: unknown): GrowthNeed[] {
  return asList(value).map((row) => {
    const need = recordValue(row) ?? {};
    return { need: firstString(need.need) ?? '', words: firstString(need.words) ?? '' };
  }).filter((need) => need.words);
}

function numbers(value: unknown): Record<string, number> {
  return Object.fromEntries(Object.entries(recordValue(value) ?? {})
    .map(([key, amount]) => [key, firstNumber(amount) ?? 0] as const)
    .filter(([, amount]) => amount > 0));
}

function parseSkill(raw: unknown): GrowthSkill {
  const skill = recordValue(raw) ?? {};
  const practice = recordValue(skill.practice) ?? {};
  return {
    id: firstString(skill.skill_id) ?? '',
    name: firstString(skill.name, skill.skill_id) ?? 'Skill',
    role: firstString(skill.role) ?? '',
    description: firstString(skill.description) ?? '',
    rank: firstNumber(skill.rank) ?? 0,
    practice: {
      waiting: firstNumber(practice.waiting) ?? 0,
      toward: firstNumber(practice.toward) ?? 1,
      earned: firstNumber(practice.earned) ?? 0,
      needed: Math.max(1, firstNumber(practice.needed) ?? 50),
      maxed: practice.maxed === true,
      canPractise: practice.can_practise === true,
    },
    ranks: asList(skill.ranks).map((row) => {
      const rank = recordValue(row) ?? {};
      return { rank: firstNumber(rank.rank) ?? 0, state: nodeState(rank.state), effects: firstString(rank.effects) ?? '', needs: needs(rank.needs), way: growthWay(rank.way) };
    }),
    styles: asList(skill.styles).map((row) => {
      const style = recordValue(row) ?? {};
      const id = firstString(style.style_id) ?? '';
      return { id, name: firstString(style.name) ?? id, summary: firstString(style.summary) ?? '' };
    }).filter((style) => style.id),
  };
}

function growthWay(raw: unknown): GrowthWay | undefined {
  const way = recordValue(raw);
  const steps = asList(way?.steps).map(String).filter(Boolean);
  const ranks = asList(way?.ranks).map((row) => {
    const rank = recordValue(row) ?? {};
    return { name: firstString(rank.name, rank.skill_id) ?? '', rank: firstNumber(rank.rank) ?? 1, practice: firstNumber(rank.practice) ?? 0 };
  });
  if (!way || !(steps.length || ranks.length)) return undefined;
  return {
    steps,
    ranks,
    level: firstNumber(way.level) ?? 1,
    points: firstNumber(way.points) ?? 0,
  };
}

function growthPerk(raw: unknown): GrowthAbility['perk'] {
  const perk = recordValue(raw);
  const words = firstString(perk?.words);
  return perk && words ? { keeps: firstString(perk.keeps) ?? '', words, stronger: perk.stronger === true, idle: perk.idle === true } : undefined;
}

function parseAbility(raw: unknown): GrowthAbility {
  const ability = recordValue(raw) ?? {};
  const skill = recordValue(ability.skill);
  return {
    id: firstString(ability.ability_id) ?? '',
    name: firstString(ability.name, ability.ability_id) ?? 'Ability',
    icon: firstString(ability.icon) ?? '✦',
    description: firstString(ability.description) ?? '',
    kind: firstString(ability.kind) ?? 'active',
    tier: firstNumber(ability.tier) ?? 1,
    capstone: ability.capstone === true,
    style: firstString(ability.style),
    mastery: ability.mastery === true,
    way: growthWay(ability.way),
    levelRequired: firstNumber(ability.level_required) ?? 1,
    points: firstNumber(ability.points) ?? 2,
    skill: skill ? { skillId: firstString(skill.skill_id) ?? '', rank: firstNumber(skill.rank) ?? 1 } : undefined,
    parents: asList(ability.parents).map(String),
    augment: firstString(ability.augment),
    augmentName: firstString(ability.augment_name),
    cost: numbers(ability.cost),
    cooldown: firstNumber(ability.cooldown) ?? 0,
    lasting: (['sustained', 'readied', 'story'] as const).find((kind) => kind === ability.lasting) ?? '',
    lastingHelp: firstString(ability.lasting_help) ?? '',
    partlyStory: asList(ability.story_effects).length > 0,
    held: ability.held === true,
    ends: firstString(ability.ends) ?? '',
    power: growthPower(ability.power),
    mends: firstString(ability.mends) ?? '',
    perk: growthPerk(ability.perk),
    state: nodeState(ability.state),
    needs: needs(ability.needs),
    hotbarSlot: firstString(ability.hotbar_slot),
  };
}

/** The `growth` the session read carries, typed; undefined when the campaign has no growth tree. */
export function parseGrowthTree(payload: unknown): GrowthTree | undefined {
  const growth = recordValue(recordValue(payload)?.growth);
  if (!growth) return undefined;
  const services = recordValue(growth.services) ?? {};
  const respec = recordValue(services.respec) ?? {};
  const pools = recordValue(growth.pools) ?? {};
  return {
    level: firstNumber(growth.level) ?? 1,
    points: firstNumber(growth.points) ?? 0,
    pathId: firstString(growth.path_id) ?? '',
    pools: { stamina: firstString(pools.stamina) ?? 'Stamina', power: firstString(pools.power) ?? 'Power' },
    paths: asList(growth.paths).map((raw) => {
      const path = recordValue(raw) ?? {};
      return {
        id: firstString(path.path_id) ?? '',
        name: firstString(path.name, path.path_id) ?? 'Path',
        summary: firstString(path.summary) ?? '',
        capability: firstString(path.capability) ?? '',
        chosen: path.chosen === true,
        skills: asList(path.skills).map(parseSkill),
        abilities: asList(path.abilities).map(parseAbility),
      };
    }),
    attributes: asList(growth.attributes).map((raw) => {
      const row = recordValue(raw) ?? {};
      return {
        attribute: firstString(row.attribute) ?? '',
        score: firstNumber(row.score) ?? 10,
        raised: firstNumber(row.raised) ?? 0,
        state: nodeState(row.state),
        needs: needs(row.needs),
      };
    }),
    services: {
      installer: firstString(services.installer),
      installerWords: asList(services.installer_words).map(String),
      trainer: firstString(services.trainer),
      trainerWords: asList(services.trainer_words).map(String),
      capacity: firstNumber(services.capacity) ?? 0,
      augments: asList(services.augments).map((raw) => {
        const row = recordValue(raw) ?? {};
        return {
          id: firstString(row.augment_id) ?? '',
          name: firstString(row.name, row.augment_id) ?? 'Augment',
          description: firstString(row.description) ?? '',
          installed: row.installed === true,
          price: firstString(row.price) ?? '',
          canInstall: row.can_install === true,
          canRemove: row.can_remove === true,
        };
      }),
      respec: { points: firstNumber(respec.points) ?? 0, price: firstString(respec.price) ?? '', offered: respec.offered === true },
      teaches: asList(services.teaches).map((raw) => {
        const row = recordValue(raw) ?? {};
        return {
          id: firstString(row.ability_id) ?? '',
          name: firstString(row.name, row.ability_id) ?? 'Power',
          teacher: firstString(row.teacher) ?? 'Somebody',
          choice: firstString(row.choice) ?? '',
          price: firstString(row.price) ?? '',
          hours: firstNumber(row.hours) ?? 1,
        };
      }).filter((lesson) => lesson.choice),
    },
    trail: asList(growth.trail).map((raw) => {
      const row = recordValue(raw) ?? {};
      return {
        who: firstString(row.who) ?? 'You',
        owner: firstString(row.owner) ?? '',
        entries: asList(row.entries).map((item) => {
          const entry = recordValue(item) ?? {};
          return { place: firstString(entry.place) ?? '', power: firstString(entry.power) ?? '', gone: firstString(entry.gone) ?? '' };
        }),
      };
    }),
  };
}

/** A path's abilities as branches: each hangs off its parent if it has one on the path, else off the skill rank it
 * needs, else off the path itself. */
export function layoutPath(path: GrowthPath): PathLayout {
  const byId = new Map(path.abilities.map((ability) => [ability.id, ability]));
  const branches = new Map(path.abilities.map((ability) => [ability.id, { ability, children: [] as GrowthBranch[] }]));
  const bySkill = new Map<string, Array<{ rank: number; branch: GrowthBranch }>>();
  const loose: GrowthBranch[] = [];
  const skillIds = new Set(path.skills.map((skill) => skill.id));
  for (const ability of path.abilities) {
    const branch = branches.get(ability.id)!;
    const parent = ability.parents.find((id) => byId.has(id));
    if (parent) {
      branches.get(parent)!.children.push(branch);
    } else if (ability.skill && skillIds.has(ability.skill.skillId)) {
      const rows = bySkill.get(ability.skill.skillId) ?? [];
      rows.push({ rank: ability.skill.rank, branch });
      bySkill.set(ability.skill.skillId, rows);
    } else {
      loose.push(branch);
    }
  }
  for (const rows of bySkill.values()) rows.sort((left, right) => left.rank - right.rank || left.branch.ability.tier - right.branch.ability.tier);
  return { bySkill, loose };
}

/** The first hotbar slot (1 to 10) no ability holds. */
export function freeHotbarSlot(tree: GrowthTree): string | undefined {
  const held = new Set(tree.paths.flatMap((path) => path.abilities.map((ability) => ability.hotbarSlot)).filter(Boolean));
  return Array.from({ length: 10 }, (_, index) => String(index + 1)).find((slot) => !held.has(slot));
}

/** What a node is called to somebody who can't see it. The list and the star view say the same. */
export function abilityLabel(ability: GrowthAbility): string {
  return `${ability.name}: ${GROWTH_STATE_WORDS[ability.state]}${ability.mastery ? ', a mastery' : ''}`;
}

export function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? '' : 's'}`;
}

/** A cost in the world's words: "6 Stamina · 1 turn cooldown". */
export function abilityCostLine(ability: GrowthAbility): string {
  const paid = Object.entries(ability.cost).map(([pool, amount]) => `${amount} ${pool}`);
  if (ability.cooldown > 0) paid.push(`${ability.cooldown} turn${ability.cooldown === 1 ? '' : 's'} cooldown`);
  return paid.join(' · ') || 'No cost';
}

/** The whole way there: "Blades rank 4 (180 more practice), Patient Feint, The Open Door, from level 9: 8 points in all". */
export function wayLine(way: GrowthWay): string {
  const asked = [...way.ranks.map((row) => `${row.name} rank ${row.rank}${row.practice ? ` (${row.practice} more practice)` : ''}`), ...way.steps];
  const level = way.level > 1 ? `, from level ${way.level}` : '';
  return `${asked.join(', ')}${level}: ${way.points} point${way.points === 1 ? '' : 's'} in all`;
}

/** How the ability helps and for how long, and which of it is the story's alone. */
export function abilityLastingLines(ability: GrowthAbility): string[] {
  if (ability.lasting === 'story') return ['Story only: it costs nothing, and no rule counts on it.'];
  const lines: string[] = [];
  if (ability.lasting === 'sustained') lines.push(`Sustained: ${ability.lastingHelp} while you hold it, one ability at a time.`);
  if (ability.lasting === 'readied') lines.push(`Readied: ${ability.lastingHelp}, spent by your next try.`);
  if (ability.partlyStory) lines.push('The rest of what it does is story only.');
  return lines;
}

/** What a perk does, said by the game itself, and when it can't act now. */
export function abilityPerkLines({ perk }: GrowthAbility): string[] {
  if (!perk) return [];
  return [`Works by itself: ${perk.words}`, ...(perk.idle ? ['Not with what is in your hand now.'] : [])];
}

/** A power's own lines: what it is, how far and how wide it goes, and what its kind of harm does. */
export function abilityPowerLines({ power }: { power?: GrowthPower }): string[] {
  if (!power) return [];
  const reach = [power.shape, power.reach && `reach: ${power.reach}`, power.rollsWith && `rolled with ${power.rollsWith}`];
  const head = [power.source, ...reach].filter(Boolean).join(' · ');
  return [...(head ? [head] : []), ...(power.harm ? [power.plain ? `${power.harm}: a small blow that leaves no mark, as often as your points allow.` : `${power.harm}: ${power.harmDoes}`] : []),
    ...[power.putsDown, power.pushes].filter(Boolean).map((line) => `${line}.`),
    ...(power.leaves ? [`Whoever it hits is ${power.leaves}.`] : []), ...power.finds.map((found) => `${found}.`), ...(power.opens ? [`${power.opens}, without a check.`] : []), ...power.asks,
    ...(power.refused ? [`Not now: ${power.refused}`] : [])];
}

/** What stands in the way, in one line: "needs level 3, Marksmanship 2, 2 points". */
export function needsLine(rows: GrowthNeed[]): string {
  return rows.length ? `Needs ${rows.map((row) => row.words).join(', ')}` : '';
}
