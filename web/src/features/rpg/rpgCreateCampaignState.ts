import type { RpgCapability, RpgNewGameRequest } from './api/rpgSessionClient';
import { heroFamilyRequest, type HeroFamily } from './rpgHeroFamily';

export type Capability = 'combat' | 'influence' | 'technical' | 'survival' | 'knowledge' | 'support';
export type BuildKey = 'balanced' | 'scout' | 'negotiator' | 'survivor' | 'scholar';
export type CreationStageState = 'done' | 'active' | 'pending';

export interface StatDefinition {
  key: string;
  label: string;
  detail: string;
}

export interface SelectOption {
  value: string;
  label: string;
  detail: string;
}

export interface BuildTemplate {
  key: BuildKey;
  label: string;
  detail: string;
  boosts: Record<string, number>;
}

export interface CreationStage {
  label: string;
  detail: string;
}

export interface CampaignCreationSelections {
  background: string;
  /** The player's own words about their hero (Q-61), optional. */
  backstory?: string;
  /** The player's premise for the campaign's main story (main-story.md, Q-96), optional: it replaces the world's. */
  mainStoryPremise?: string;
  /** The hero's own kin and age (family.md, section 9), optional. */
  heroFamily?: HeroFamily;
  /** The creed the hero holds from before the campaign (belief-and-culture.md, section 4), optional: none by default. */
  heroCreed?: string;
  buildKey: BuildKey;
  capabilities: Record<Capability, boolean>;
  characterName: string;
  combatLethality: string;
  difficulty: string;
  economyPressure: string;
  flaw?: string;
  motivationPrimary?: string;
  motivationTarget?: string;
  openingHook?: string;
  openingPace?: string;
  origin?: string;
  /** The path the hero starts on (ability-trees.md): one of the world's own tree's, and the capability it is of. */
  path?: { id: string; capability: string };
  pronouns: string;
  relationshipPreset?: string;
  seed: string;
  startingLocation: string;
  /** The world's things picked for the starting pack, by id (Q-59). */
  startingItems?: string[];
  stats: Record<string, number>;
  systems: {
    autosave: boolean;
    companions: boolean;
    grounding: boolean;
    images: boolean;
    narration: boolean;
    permadeath: boolean;
    softAudit: boolean;
    stt: boolean;
    tts: boolean;
  };
  values?: string;
  worldActivity: string;
}

/** The hero's gender, as the pronouns the game and its narrator use for them. */
export const genderOptions: Array<{ value: string; label: string }> = [
  { value: 'he/him', label: 'Male' },
  { value: 'she/her', label: 'Female' },
];
export const DEFAULT_PRONOUNS = genderOptions[0].value;

/** One of the gender options' pronouns for any pronouns or gender word ("She", "female", "she/her"). */
export function genderPronouns(value: string | undefined): string {
  const lowered = (value ?? '').trim().toLowerCase();
  return lowered.startsWith('she') || lowered.startsWith('her') || lowered.startsWith('f') ? 'she/her' : DEFAULT_PRONOUNS;
}

export function genderLabel(pronouns: string): string {
  const chosen = genderPronouns(pronouns);
  return genderOptions.find((option) => option.value === chosen)?.label ?? genderOptions[0].label;
}

/** How many of the world's things a new hero may pick for their pack, and how long a backstory may be (the server
 * keeps the same bounds: `STARTING_ITEM_PICKS`, `BACKSTORY_MAX_CHARS`). */
export const STARTING_ITEM_PICKS = 3;
export const BACKSTORY_MAX_CHARS = 600;
/** The longest main-story premise the server keeps (`rules/arc/setup.PREMISE_MOST`). */
export const MAIN_STORY_PREMISE_MAX_CHARS = 1000;

export const BASE_STAT = 8;
export const MAX_STAT = 16;
export const STAT_POOL = 20;

export const statDefinitions: StatDefinition[] = [
  { key: 'strength', label: 'Strength', detail: 'Melee force, carry weight, hard physical checks.' },
  { key: 'agility', label: 'Agility', detail: 'Initiative, stealth, dodge, delicate movement.' },
  { key: 'endurance', label: 'Endurance', detail: 'HP, exhaustion tolerance, long travel safety.' },
  { key: 'intellect', label: 'Intellect', detail: 'Knowledge checks, puzzle handling, crafting logic.' },
  { key: 'charisma', label: 'Charisma', detail: 'Dialogue leverage, prices, morale, recruitment.' },
  { key: 'perception', label: 'Perception', detail: 'Recon, clues, ambush detection, hidden details.' },
];

export const buildTemplates: BuildTemplate[] = [
  {
    key: 'balanced',
    label: 'Balanced Adventurer',
    detail: 'Even stats and flexible starter gear.',
    boosts: { strength: 1, agility: 1, endurance: 2, intellect: 1, charisma: 1, perception: 2 },
  },
  {
    key: 'scout',
    label: 'Road Scout',
    detail: 'Recon, ranged shots, ambush detection, and travel safety.',
    boosts: { agility: 4, perception: 4, endurance: 2 },
  },
  {
    key: 'negotiator',
    label: 'Silver-Tongued Agent',
    detail: 'Dialogue, merchant pressure, recruitment, and rumor work.',
    boosts: { charisma: 4, intellect: 2, perception: 2, agility: 1 },
  },
  {
    key: 'survivor',
    label: 'Hardy Survivor',
    detail: 'HP, wilderness resilience, rests, and dangerous roads.',
    boosts: { endurance: 5, strength: 3, perception: 2 },
  },
  {
    key: 'scholar',
    label: 'Practical Scholar',
    detail: 'Knowledge, crafting recipes, clues, and ancient records.',
    boosts: { intellect: 4, perception: 4, charisma: 1 },
  },
];

export const backgrounds: SelectOption[] = [
  { value: 'wanderer', label: 'Wanderer', detail: 'Road-wise, socially flexible, and easy to seed into tavern hooks.' },
  { value: 'local', label: 'Local Regular', detail: 'Starts with stronger local rumors and familiar NPC names.' },
  { value: 'guild', label: 'Guild Apprentice', detail: 'Better crafting, trade, and service affordances.' },
  { value: 'ex-guard', label: 'Former Guard', detail: 'More combat discipline and watch authority context.' },
];

export const locations: SelectOption[] = [
  { value: 'rusty-flagons', label: 'Rusty Flagon Tavern', detail: 'Best for inn, merchant, rumor, companion, and opening-hook coverage.' },
  { value: 'market-road', label: 'Market Road', detail: 'Starts near travel, trading, guards, and roadside encounters.' },
  { value: 'old-quarry', label: 'Old Quarry Edge', detail: 'Investigation-forward start with riskier exploration.' },
  { value: 'watch-post', label: 'Northern Watch Post', detail: 'Combat, guard intervention, patrols, and faction pressure.' },
];

export const openingHooks: SelectOption[] = [
  { value: 'tavern-rumor', label: 'Tavern Rumor', detail: 'Social opening with inn, rumor, service, and local NPC coverage.' },
  { value: 'bandit-trail', label: 'Bandit Trail', detail: 'Recon-forward danger hook with tracks, witnesses, and combat pressure.' },
  { value: 'missing-person', label: 'Missing Person', detail: 'Investigation hook with clues, urgency, and relationship stakes.' },
  { value: 'guard-trouble', label: 'Guard Trouble', detail: 'Starts with guard attention, strict responses, and social consequences.' },
  { value: 'merchant-job', label: 'Merchant Job', detail: 'Economy/service opening with prices, delivery, and trade affordances.' },
  { value: 'random-seed', label: 'Random from Seed', detail: 'Deterministically picks an opening hook from the visible seed.' },
];

export const openingPaces: SelectOption[] = [
  { value: 'slow-roleplay', label: 'Slow roleplay', detail: 'More room for NPC dialogue, service menus, and scene grounding.' },
  { value: 'balanced', label: 'Balanced', detail: 'Mix of setup, objectives, and immediate actionable pressure.' },
  { value: 'immediate-action', label: 'Immediate action', detail: 'Starts close to danger or a concrete objective.' },
];

export const relationshipPresets: SelectOption[] = [
  { value: 'unknown-outsider', label: 'Unknown outsider', detail: 'NPCs begin neutral and learn about the player through play.' },
  { value: 'local-regular', label: 'Local regular', detail: 'Starts with light tavern familiarity and stronger local rumor access.' },
  { value: 'known-contact', label: 'Known contact nearby', detail: 'Seeds one nearby NPC as a useful contact or possible companion.' },
  { value: 'owes-favor', label: 'Owes someone a favor', detail: 'Adds a relationship debt that can become an opening objective.' },
  { value: 'guard-suspicion', label: 'Guard suspicion', detail: 'Starts with watch tension and stricter guard response flavor.' },
];

export const creationStages: CreationStage[] = [
  { label: 'Validated setup', detail: 'Required fields, toggles, and point-buy totals checked.' },
  { label: 'Resolved seed', detail: 'Visible or random seed converted into deterministic campaign entropy.' },
  { label: 'Created player profile', detail: 'Identity, pronouns, background, power source, and capability tags prepared.' },
  { label: 'Applied stat allocation', detail: 'Point-buy stats and build boosts converted into initial profile metadata.' },
  { label: 'Assigned starter gear', detail: 'Starter kit, currency, and capability gear staged for session creation.' },
  { label: 'Prepared starting location', detail: 'Location, available services, and initial NPC roster resolved.' },
  { label: 'Seeding NPCs and services', detail: 'Innkeeper, merchants, rumors, party eligibility, and local events staged.' },
  { label: 'Creating opening hook', detail: 'First objective, suggested actions, and opening scene context generated.' },
  { label: 'Saving campaign session', detail: 'Autosave/checkpoint payload prepared for replay-preserving launch.' },
  { label: 'Ready for first turn', detail: 'Turn composer controls are ready; narration, TTS/STT, and image work stay deferred until you act.' },
];

export const capabilityLabels: Record<Capability, string> = {
  combat: 'Combat',
  influence: 'Influence',
  technical: 'Technical',
  survival: 'Survival',
  knowledge: 'Knowledge',
  support: 'Support',
};

export const initialStats = Object.fromEntries(statDefinitions.map((stat) => [stat.key, BASE_STAT])) as Record<string, number>;

export function applyBuildBoosts(stats: Record<string, number>, selectedBuild: BuildTemplate): Record<string, number> {
  const merged = { ...stats };
  Object.entries(selectedBuild.boosts).forEach(([key, boost]) => {
    merged[key] = Math.min(MAX_STAT + 2, (merged[key] ?? BASE_STAT) + boost);
  });
  return merged;
}

export function buildRpgNewGameRequest(selections: CampaignCreationSelections): RpgNewGameRequest {
  const selectedBuild = buildTemplates.find((template) => template.key === selections.buildKey) ?? buildTemplates[0];
  const selectedHook = openingHooks.find((option) => option.value === (selections.openingHook ?? 'tavern-rumor')) ?? openingHooks[0];
  const selectedPace = openingPaces.find((option) => option.value === (selections.openingPace ?? 'balanced')) ?? openingPaces[1];
  const selectedRelationship = relationshipPresets.find((option) => option.value === (selections.relationshipPreset ?? 'unknown-outsider')) ?? relationshipPresets[0];
  const openingHook = mapOpeningHook(selectedHook.value);
  const openingPace = mapOpeningPace(selectedPace.value);
  const relationshipPreset = mapRelationshipPreset(selectedRelationship.value);
  const primary = mapPrimaryCapability(selections.path?.capability ?? '');
  const secondary = (Object.entries(selections.capabilities) as Array<[Capability, boolean]>)
    .filter(([, enabled]) => enabled)
    .map(([capability]) => mapSecondaryCapability(capability))
    .filter((capability, index, all) => capability !== primary && all.indexOf(capability) === index);
  const seed = parseSeed(selections.seed);
  const derivedStats = applyBuildBoosts(selections.stats, selectedBuild);
  const request: RpgNewGameRequest & Record<string, unknown> = {
    campaign_template: 'deterministic_rpg_campaign',
    genre: selectedHook.value,
    tone: `${selectedPace.label.toLowerCase()} ${selectedHook.label.toLowerCase()}`,
    background: selections.background,
    starting_location: mapLocation(selections.startingLocation),
    player: {
      name: selections.characterName.trim() || 'Adventurer',
      pronouns: genderPronouns(selections.pronouns),
      background: selections.origin?.trim() || selections.background,
      build: mapBuild(selectedBuild.key),
      portrait_seed: seed,
      backstory: (selections.backstory ?? '').trim().slice(0, BACKSTORY_MAX_CHARS),
    },
    primary_capability: primary,
    secondary_capabilities: secondary,
    ...(selections.path ? { path: selections.path.id } : {}),
    generated_class_name: selectedBuild.label,
    generated_class_summary: buildGeneratedSummary(selectedBuild, selectedHook, selectedPace, selectedRelationship, selections),
    difficulty: mapDifficulty(selections.difficulty),
    world_activity: mapWorldActivity(selections.worldActivity),
    economy_pressure: mapEconomyPressure(selections.economyPressure),
    combat_lethality: mapCombatLethality(selections.combatLethality),
    companions_enabled: selections.systems.companions,
    permadeath: selections.systems.permadeath,
    seed,
    initial_stats: derivedStats,
    starting_items: [...new Set(selections.startingItems ?? [])].slice(0, STARTING_ITEM_PICKS),
    ...((selections.mainStoryPremise ?? '').trim()
      ? { main_story_premise: (selections.mainStoryPremise ?? '').trim().slice(0, MAIN_STORY_PREMISE_MAX_CHARS) }
      : {}),
    ...heroFamilyRequest(selections.heroFamily),
    ...(selections.heroCreed ? { hero_creed: selections.heroCreed.slice(0, 80) } : {}),
    features: {
      autosave: selections.systems.autosave,
      validator: selections.systems.grounding,
      background_soft_audit: selections.systems.softAudit,
      llm_narration: selections.systems.narration,
      image_generation: selections.systems.images,
      tts: selections.systems.tts,
      stt: selections.systems.stt,
    },
    opening_hook: openingHook,
    opening_pace: openingPace,
    relationship_preset: relationshipPreset,
    story_options: {
      opening_hook: openingHook,
      opening_hook_label: selectedHook.label,
      opening_pace: openingPace,
      opening_pace_label: selectedPace.label,
      relationship_preset: relationshipPreset,
      relationship_label: selectedRelationship.label,
    },
    character_origin: selections.origin,
    motivation: {
      primary: selections.motivationPrimary ?? 'survival',
      target: selections.motivationTarget ?? '',
      flaw: selections.flaw ?? 'cautious',
      values: selections.values ?? 'agency',
    },
  };
  return request;
}

function buildGeneratedSummary(
  selectedBuild: BuildTemplate,
  selectedHook: SelectOption,
  selectedPace: SelectOption,
  selectedRelationship: SelectOption,
  selections: CampaignCreationSelections,
): string {
  return [
    `${selectedBuild.label}: ${selectedBuild.detail}`,
    `Opens with ${selectedHook.label} at ${selectedPace.label} pace.`,
    `Relationship baseline is ${selectedRelationship.label}.`,
    `Origin is ${selections.origin || selections.background}.`,
    `Motivation is ${selections.motivationPrimary ?? 'survival'}${selections.motivationTarget ? ` toward ${selections.motivationTarget}` : ''}.`,
    `Values are ${selections.values || 'agency'}.`,
  ].join('\n');
}

function parseSeed(value: string): number | null {
  const numeric = Number.parseInt(value.trim(), 10);
  return Number.isFinite(numeric) ? numeric : null;
}

function mapBuild(value: BuildKey): RpgNewGameRequest['player'] extends infer Player ? Player extends { build?: infer Build } ? Build : never : never {
  if (value === 'scout') return 'ranger';
  if (value === 'negotiator') return 'silver_tongue';
  if (value === 'survivor') return 'warrior';
  return 'balanced_adventurer';
}

/** A path's capability as the request names it; one it doesn't know is left to the hero's build. */
function mapPrimaryCapability(value: string): RpgCapability {
  const known: RpgCapability[] = ['combat', 'recon', 'influence', 'technical', 'survival', 'knowledge', 'support'];
  return known.find((capability) => capability === value) ?? 'custom';
}

function mapSecondaryCapability(value: Capability): RpgCapability {
  if (value === 'technical') return 'technical';
  if (value === 'combat' || value === 'influence' || value === 'survival' || value === 'knowledge' || value === 'support') return value;
  return 'custom';
}

function mapLocation(value: string): string {
  if (value === 'market-road') return 'northern_road';
  if (value === 'old-quarry') return 'old_quarry';
  if (value === 'watch-post') return 'northern_watch_post';
  return 'rusty_flagon_tavern';
}

function mapOpeningHook(value: string): string {
  if (value === 'bandit-trail') return 'bandit_trail';
  if (value === 'missing-person') return 'missing_person';
  if (value === 'guard-trouble') return 'guard_trouble';
  if (value === 'merchant-job') return 'merchant_job';
  if (value === 'random-seed') return 'random_seed';
  return 'tavern_rumor';
}

function mapOpeningPace(value: string): string {
  if (value === 'slow-roleplay') return 'slow_roleplay';
  if (value === 'immediate-action') return 'immediate_action';
  return 'balanced';
}

function mapRelationshipPreset(value: string): string {
  if (value === 'local-regular') return 'local_regular';
  if (value === 'known-contact') return 'known_contact_nearby';
  if (value === 'owes-favor') return 'owes_favor';
  if (value === 'guard-suspicion') return 'guard_suspicion';
  return 'unknown_outsider';
}

function mapDifficulty(value: string): 'story' | 'normal' | 'harsh' {
  if (value === 'story') return 'story';
  if (value === 'hard') return 'harsh';
  return 'normal';
}

function mapWorldActivity(value: string): 'quiet' | 'standard' | 'living_world' {
  if (value === 'quiet') return 'quiet';
  if (value === 'busy') return 'living_world';
  return 'standard';
}

function mapEconomyPressure(value: string): 'relaxed' | 'normal' | 'strict' {
  if (value === 'low') return 'relaxed';
  if (value === 'tight') return 'strict';
  return 'normal';
}

function mapCombatLethality(value: string): 'safe' | 'normal' | 'deadly' {
  if (value === 'forgiving') return 'safe';
  if (value === 'deadly') return 'deadly';
  return 'normal';
}
