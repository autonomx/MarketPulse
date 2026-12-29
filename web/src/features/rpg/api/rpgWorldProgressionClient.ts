/** A world's growth tree in World Forge (docs/rpg/design/ability-trees.md, phase 2): read, redraft, adopt, discard. */

import { unwrapAs } from '../../../api/http';
import type { ApiError } from '../../../api/errors';
import { api } from './gateway';
import type { components } from './generated';

/** One rank's effect, from the engine's vocabulary (an action has words instead of an amount). */
export interface RpgTreeRankEffect {
  effect: string;
  amount?: number;
  text?: string;
}

export interface RpgTreeSkill {
  skill_id: string;
  name: string;
  role: string;
  description?: string;
  pool?: string;
  words?: string[];
  checks?: string[];
  /** Two or three ways of mastering it, each a line of abilities (perks-and-styles.md, 5). */
  styles?: Array<{ style_id: string; name: string; summary?: string }>;
  ranks: Array<{ rank: number; effects: RpgTreeRankEffect[] }>;
}

export interface RpgTreeAbility {
  ability_id: string;
  name: string;
  icon?: string;
  description?: string;
  path_id: string;
  tier: number;
  kind?: string;
  requires_skill?: { skill_id?: string; rank?: number };
  prerequisites?: string[];
  /** A perk's (perks-and-styles.md, 4): the name of the rule it changes, and whether in its stronger form. */
  keeps?: string;
  stronger?: boolean;
  /** The style it is a step of, and whether it is that style's mastery. */
  style?: string;
  mastery?: boolean;
  requires_augment?: string;
  /** A power's (powers.md, 3): its source, its kind of harm, its shape and what carries it. */
  power?: string;
  harm?: string;
  shape?: string;
  carried_by?: string;
  plain?: boolean;
  resource_cost?: Record<string, number>;
  cooldown_turns?: number;
}

/** A checked growth tree as the world stores it. */
export interface RpgGrowthTreeDocument {
  [key: string]: unknown;
  tree_id?: string;
  source?: string;
  pools?: { stamina?: { label?: string }; power?: { label?: string } };
  powers?: Array<{ source: string; name: string }>;
  harm_kinds?: Array<{ kind: string; name: string }>;
  paths?: Array<{ path_id: string; name: string; summary?: string; capability?: string; skills: string[] }>;
  skills?: RpgTreeSkill[];
  abilities?: RpgTreeAbility[];
  augments?: Array<{ augment_id: string; name: string; description?: string; value?: number; points?: number }>;
  augment_rules?: { installer?: string[]; item_kind?: string };
  respec?: { service?: string[] };
}

export interface RpgWorldTreeProposal {
  /** Null when the last attempt failed (``error`` says why) or while World Forge drafts it (``pending``). */
  tree: RpgGrowthTreeDocument | null;
  /** What the checker still finds wrong after the writer's repairs: a tree with findings cannot be adopted. */
  findings: string[];
  repairs?: number;
  error?: string;
  pending?: boolean;
}

export type RpgWorldProgressionState = components['schemas']['RpgWorldProgressionTreeResponse'] & {
  adopted: RpgGrowthTreeDocument | null;
  proposal: RpgWorldTreeProposal | null;
  generic: RpgGrowthTreeDocument;
  /** What each kind of perk does, by the name a tree gives it. */
  perks: Record<string, { words: string; stronger: string }>;
};

function treeMessage(error: ApiError): string {
  if (error.status === 503) return 'No model is set up for World Forge, so the world plays on the generic tree.';
  if (error.detail.includes('progression_tree_proposal_invalid')) return 'The draft still has problems: redraft it before adopting.';
  if (error.detail.includes('progression_tree_proposal_missing')) return 'There is no draft to adopt.';
  if (error.detail.includes('world_archived')) return 'An archived world cannot be changed.';
  if (error.status === 404) return 'This world was not found.';
  return `The growth tree could not be updated (${error.status}).`;
}

const path = (worldId: string) => ({ params: { path: { world_id: worldId } } });

export const rpgWorldProgressionClient = {
  state: async (worldId: string): Promise<RpgWorldProgressionState> => await unwrapAs(
    api.GET('/api/rpg/worlds/{world_id}/progression-tree', path(worldId)), treeMessage) as RpgWorldProgressionState,
  /** Asks the World Forge's model to draft the tree from the lore; slow (a model call, and up to two repairs). */
  propose: async (worldId: string): Promise<RpgWorldProgressionState> => await unwrapAs(
    api.POST('/api/rpg/worlds/{world_id}/progression-tree/proposal', path(worldId)), treeMessage) as RpgWorldProgressionState,
  adopt: async (worldId: string): Promise<RpgWorldProgressionState> => await unwrapAs(
    api.POST('/api/rpg/worlds/{world_id}/progression-tree/adopt', path(worldId)), treeMessage) as RpgWorldProgressionState,
  discard: async (worldId: string): Promise<RpgWorldProgressionState> => await unwrapAs(
    api.POST('/api/rpg/worlds/{world_id}/progression-tree/discard', path(worldId)), treeMessage) as RpgWorldProgressionState,
};
