/**
 * Where the star view puts a skill's stars (docs/rpg/design/perks-and-styles.md, 6): its ranks one above the other
 * along the middle, each style an arm beside them, and every other line of abilities an arm of its own. The states,
 * the needs and the ways are the server's (`rpgGrowthModel.ts`); this file only places them.
 */
import type { GrowthAbility, GrowthPath, GrowthRank, GrowthSkill, GrowthStyle } from './rpgGrowthModel';

export type StarFilter = 'all' | 'owned' | 'buy';

export interface PlacedRank {
  rank: GrowthRank;
  x: number;
  y: number;
}

export interface PlacedAbility {
  ability: GrowthAbility;
  x: number;
  y: number;
}

/** A line between two stars; `lit` once the hero has both ends. */
export interface StarLine {
  key: string;
  from: { x: number; y: number };
  to: { x: number; y: number };
  lit: boolean;
}

export interface ArmTitle {
  style: GrowthStyle;
  x: number;
  y: number;
}

export interface Constellation {
  id: string;
  name: string;
  /** None for the abilities that ask for no skill of the path. */
  skill?: GrowthSkill;
  ranks: PlacedRank[];
  abilities: PlacedAbility[];
  lines: StarLine[];
  titles: ArmTitle[];
  width: number;
  height: number;
}

const RANK_GAP = 66;
const STAR_GAP = 66;
const FIRST_ARM = 104;
const ARM_GAP = 108;
const MARGIN = 58;
const TOP = 46;
const BOTTOM = 52;

/** The skill whose constellation an ability belongs to: the one it asks for, else its parent's. */
function homeOf(ability: GrowthAbility, byId: Map<string, GrowthAbility>, skillIds: Set<string>): string {
  const seen = new Set<string>();
  let at: GrowthAbility | undefined = ability;
  while (at && !seen.has(at.id)) {
    seen.add(at.id);
    if (at.skill) return skillIds.has(at.skill.skillId) ? at.skill.skillId : '';
    at = at.parents.map((id) => byId.get(id)).find((parent) => parent !== undefined);
  }
  return '';
}

/** The abilities of one constellation in arms: a style's steps together, and every other tree of abilities by itself,
 * parents before what grows from them. */
function armsOf(abilities: GrowthAbility[], styles: GrowthStyle[]): Array<{ style?: GrowthStyle; steps: GrowthAbility[] }> {
  const here = new Map(abilities.map((ability) => [ability.id, ability]));
  const styled = new Map(styles.map((style) => [style.id, style]));
  const order = (left: GrowthAbility, right: GrowthAbility) => Number(left.mastery) - Number(right.mastery)
    || (left.skill?.rank ?? 1) - (right.skill?.rank ?? 1) || left.tier - right.tier;
  const arms: Array<{ style?: GrowthStyle; steps: GrowthAbility[] }> = [];
  for (const style of styles) {
    const steps = abilities.filter((ability) => ability.style === style.id).sort(order);
    if (steps.length) arms.push({ style, steps });
  }
  const free = (ability: GrowthAbility) => !(ability.style && styled.has(ability.style));
  const placed = new Set<string>();
  const grow = (ability: GrowthAbility, steps: GrowthAbility[]) => {
    if (placed.has(ability.id)) return;
    placed.add(ability.id);
    steps.push(ability);
    abilities.filter((row) => free(row) && row.parents.includes(ability.id)).sort(order).forEach((row) => grow(row, steps));
  };
  const plain = abilities.filter(free).sort(order);
  const roots = plain.filter((ability) => !ability.parents.some((id) => here.has(id) && free(here.get(id)!)));
  for (const root of [...roots, ...plain]) {
    const steps: GrowthAbility[] = [];
    grow(root, steps);
    if (steps.length) arms.push({ steps });
  }
  return arms;
}

function place(id: string, name: string, abilities: GrowthAbility[], skill?: GrowthSkill): Constellation {
  const arms = armsOf(abilities, skill?.styles ?? []);
  // Heights are counted up from the first rank, and turned the right way up at the end.
  const heightOf = (rank: number) => (skill ? (rank - 1) * RANK_GAP : 0);
  // With ranks in the middle the arms go left and right of them by turns; without, they stand side by side.
  const xOf = (index: number) => (skill ? (index % 2 ? 1 : -1) * (FIRST_ARM + Math.floor(index / 2) * ARM_GAP) : index * ARM_GAP);
  // What each column holds already: a short arm may stand above or below another; a style keeps its column to itself.
  const columns: Array<Array<{ from: number; to: number }>> = [];
  const lanes = arms.map((arm) => {
    let next = 0;
    const steps = arm.steps.map((ability) => {
      const up = Math.max(next, heightOf(ability.skill?.rank ?? 1));
      next = up + STAR_GAP;
      return { ability, up };
    });
    const held = arm.style ? { from: -Infinity, to: Infinity } : { from: steps[0].up, to: next };
    const free = columns.findIndex((column) => column.every((other) => held.from >= other.to || other.from >= held.to));
    const column = free < 0 ? columns.push([]) - 1 : free;
    columns[column].push(held);
    return { arm, x: xOf(column), steps, top: next };
  });
  const xs = lanes.map((lane) => lane.x).concat(skill ? [0] : []);
  const left = Math.min(...xs, 0) - MARGIN;
  const width = Math.max(...xs, 0) + MARGIN - left;
  const tallest = Math.max(skill ? heightOf(skill.ranks.length) : 0, ...lanes.map((lane) => lane.top - STAR_GAP));
  const floor = TOP + tallest;
  const ranks = (skill?.ranks ?? []).map((rank) => ({ rank, x: -left, y: floor - heightOf(rank.rank) }));
  const placedAbilities = lanes.flatMap((lane) => lane.steps.map(({ ability, up }) => ({ ability, x: lane.x - left, y: floor - up })));
  const at = new Map(placedAbilities.map((star) => [star.ability.id, star]));
  const lines: StarLine[] = ranks.slice(1).map((star, index) => ({
    key: `rank-${star.rank.rank}`, from: ranks[index], to: star, lit: star.rank.state === 'owned',
  }));
  for (const star of placedAbilities) {
    const { ability } = star;
    const parents = ability.parents.map((parent) => at.get(parent)).filter((parent) => parent !== undefined);
    for (const parent of parents) {
      lines.push({ key: `${parent.ability.id}-${ability.id}`, from: parent, to: star, lit: ability.state === 'owned' && parent.ability.state === 'owned' });
    }
    const rank = parents.length ? undefined : ranks.find((row) => row.rank.rank === ability.skill?.rank);
    if (rank) lines.push({ key: `skill-${ability.id}`, from: rank, to: star, lit: ability.state === 'owned' && rank.rank.state === 'owned' });
  }
  const titles = lanes.flatMap((lane) => (lane.arm.style ? [{ style: lane.arm.style, x: lane.x - left, y: floor - (lane.top - STAR_GAP) - 30 }] : []));
  return { id, name, skill, ranks, abilities: placedAbilities, lines, titles, width, height: floor + BOTTOM };
}

/** A path's constellations: one for each of its skills, and one more for the abilities that ask for none of them. */
export function constellations(path: GrowthPath): Constellation[] {
  const byId = new Map(path.abilities.map((ability) => [ability.id, ability]));
  const skillIds = new Set(path.skills.map((skill) => skill.id));
  const home = new Map(path.abilities.map((ability) => [ability.id, homeOf(ability, byId, skillIds)]));
  const loose = path.abilities.filter((ability) => !home.get(ability.id));
  return [
    ...path.skills.map((skill) => place(skill.id, skill.name, path.abilities.filter((ability) => home.get(ability.id) === skill.id), skill)),
    ...(loose.length ? [place('', 'Path abilities', loose)] : []),
  ];
}

/** Whether the filter keeps a star. */
export function kept(filter: StarFilter, state: string): boolean {
  return filter === 'all' || state === filter;
}

/** Whether a constellation has any star the filter keeps. */
export function hasKept(filter: StarFilter, stars: Constellation): boolean {
  return stars.ranks.some((star) => kept(filter, star.rank.state)) || stars.abilities.some((star) => kept(filter, star.ability.state));
}

/** A name in at most two lines, broken where they come out most even. */
export function twoLines(name: string): string[] {
  const words = name.split(' ');
  if (name.length <= 13 || words.length < 2) return [name];
  const cuts = words.slice(1).map((_, index) => [words.slice(0, index + 1).join(' '), words.slice(index + 1).join(' ')]);
  return cuts.reduce((best, cut) => (Math.max(cut[0].length, cut[1].length) < Math.max(best[0].length, best[1].length) ? cut : best));
}

/** The eight points of a mastery's star, and the four of any other ability's, around 0,0. */
export function starPoints(points: number, outer: number, inner: number): string {
  return Array.from({ length: points * 2 }, (_, index) => {
    const angle = (Math.PI / points) * index - Math.PI / 2;
    const reach = index % 2 ? inner : outer;
    return `${(Math.cos(angle) * reach).toFixed(1)},${(Math.sin(angle) * reach).toFixed(1)}`;
  }).join(' ');
}
