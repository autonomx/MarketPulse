import type { SettingsDocument } from '../settings';
import type { SystemKey } from './RpgCampaignCharacterParts';

/** What the character step's rules begin as, in its own words. */
export interface RpgWizardDefaults {
  difficulty: string;
  worldActivity: string;
  economyPressure: string;
  combatLethality: string;
  systems: Record<SystemKey, boolean>;
  premise: string;
  seed: string;
}

export function rpgWizardDefaults({ rules, premise = '', seed = '' }: {
  rules: SettingsDocument['rpg']; premise?: string; seed?: string;
}): RpgWizardDefaults {
  return {
    difficulty: rules.difficulty === 'harsh' ? 'hard' : rules.difficulty,
    worldActivity: rules.worldActivity === 'living_world' ? 'busy' : rules.worldActivity,
    economyPressure: { relaxed: 'low', normal: 'normal', strict: 'tight' }[rules.economyPressure],
    combatLethality: rules.combatLethality === 'safe' ? 'forgiving' : rules.combatLethality,
    systems: {
      autosave: rules.autosave,
      companions: rules.companions,
      permadeath: rules.permadeath,
      grounding: rules.validator,
      softAudit: rules.backgroundSoftAudit,
      narration: rules.llmNarration,
      images: rules.imageGeneration,
      tts: rules.tts,
      stt: rules.stt,
    },
    premise,
    seed,
  };
}
