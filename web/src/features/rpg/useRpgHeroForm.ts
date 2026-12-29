import { useState } from 'react';
import type { RpgNewGameRequest } from './api/rpgSessionClient';
import type { SystemKey } from './RpgCampaignCharacterParts';
import { chosenPath, type PathChoice } from './RpgStartingChoices';
import {
  BASE_STAT, DEFAULT_PRONOUNS, MAX_STAT, STAT_POOL, applyBuildBoosts, backgrounds, buildRpgNewGameRequest, buildTemplates,
  capabilityLabels, initialStats, openingPaces, relationshipPresets, type CampaignCreationSelections, type Capability,
} from './rpgCreateCampaignState';
import type { RpgWizardDefaults } from './rpgWizardDefaults';

const PLAIN_SEED = '482193';

export const PLAIN_DEFAULTS: RpgWizardDefaults = {
  difficulty: 'normal',
  worldActivity: 'standard',
  economyPressure: 'normal',
  combatLethality: 'normal',
  systems: {
    autosave: true, companions: true, permadeath: false, grounding: true, softAudit: true,
    narration: true, images: false, tts: true, stt: true,
  },
  premise: '',
  seed: PLAIN_SEED,
};

/** Everything the player chooses on the character step. The path is held by its id; the opening sets the place. */
export type RpgHeroForm = Omit<Required<CampaignCreationSelections>, 'openingHook' | 'path' | 'startingLocation'> & {
  pathId: string;
};

function blankForm(defaults: RpgWizardDefaults): RpgHeroForm {
  return {
    characterName: '',
    pronouns: DEFAULT_PRONOUNS,
    background: 'wanderer',
    buildKey: 'balanced',
    pathId: '',
    origin: '',
    backstory: '',
    mainStoryPremise: defaults.premise,
    heroFamily: { band: 'adult', relatives: [] },
    heroCreed: '',
    startingItems: [],
    motivationPrimary: 'survival',
    motivationTarget: '',
    flaw: 'cautious',
    values: 'agency, loyalty',
    difficulty: defaults.difficulty,
    worldActivity: defaults.worldActivity,
    economyPressure: defaults.economyPressure,
    combatLethality: defaults.combatLethality,
    openingPace: 'balanced',
    relationshipPreset: 'unknown-outsider',
    seed: defaults.seed || PLAIN_SEED,
    stats: initialStats,
    capabilities: { combat: true, influence: false, technical: false, survival: true, knowledge: false, support: false },
    systems: defaults.systems,
  };
}

const spentPoints = (stats: Record<string, number>) => (
  Object.values(stats).reduce((total, value) => total + Math.max(0, value - BASE_STAT), 0)
);

/** What the choices come to: the options picked, the points left, whether a campaign can be made of them. */
function chosenFrom(form: RpgHeroForm, paths: PathChoice[] | undefined) {
  const build = buildTemplates.find((template) => template.key === form.buildKey) ?? buildTemplates[0];
  const remainingPoints = STAT_POOL - spentPoints(form.stats);
  const activeCapabilities = (Object.entries(form.capabilities) as Array<[Capability, boolean]>)
    .filter(([, enabled]) => enabled)
    .map(([capability]) => capabilityLabels[capability]);
  return {
    build,
    remainingPoints,
    activeCapabilities,
    background: backgrounds.find((option) => option.value === form.background) ?? backgrounds[0],
    openingPace: openingPaces.find((option) => option.value === form.openingPace) ?? openingPaces[1],
    path: chosenPath(paths, form.pathId),
    relationship: relationshipPresets.find((option) => option.value === form.relationshipPreset) ?? relationshipPresets[0],
    derivedStats: applyBuildBoosts(form.stats, build),
    canCreate: remainingPoints >= 0 && form.characterName.trim().length > 0 && activeCapabilities.length > 0,
  };
}

export type RpgHeroChoices = ReturnType<typeof chosenFrom>;

/** The character step's choices, how each is changed, and the campaign they ask for. */
export function useRpgHeroForm(defaults: RpgWizardDefaults, paths: PathChoice[] | undefined) {
  const [form, setForm] = useState<RpgHeroForm>(() => blankForm(defaults));
  const chosen = chosenFrom(form, paths);

  return {
    form,
    chosen,
    set: <Key extends keyof RpgHeroForm>(key: Key, value: RpgHeroForm[Key]) => {
      setForm((current) => ({ ...current, [key]: value }));
    },
    adjustStat: (key: string, delta: number) => {
      setForm((current) => {
        const value = Math.max(BASE_STAT, Math.min(MAX_STAT, (current.stats[key] ?? BASE_STAT) + delta));
        const stats = { ...current.stats, [key]: value };
        return spentPoints(stats) > STAT_POOL ? current : { ...current, stats };
      });
    },
    toggleCapability: (key: Capability) => {
      setForm((current) => ({ ...current, capabilities: { ...current.capabilities, [key]: !current.capabilities[key] } }));
    },
    toggleSystem: (key: SystemKey) => {
      setForm((current) => ({ ...current, systems: { ...current.systems, [key]: !current.systems[key] } }));
    },
    /** A published opening sets the place; the builder's starter-town location is not sent. */
    request: (): RpgNewGameRequest => buildRpgNewGameRequest({ ...form, path: chosen.path, startingLocation: '' }),
  };
}

export type RpgHeroFormControls = ReturnType<typeof useRpgHeroForm>;
