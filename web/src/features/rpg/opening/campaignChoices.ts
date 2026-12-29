import { DEFAULT_SETTINGS_DOCUMENT, rpgCampaignDefaults, type SettingsDocument } from '../../settings';
import type { RpgQuickStartRequest } from '../api/rpgTitleClient';

/** What stands folded under *More choices*: the player's saved defaults, and for this campaign a premise and a seed. */
export interface CampaignChoices {
  rules: SettingsDocument['rpg'];
  /** The story the player wants, "" for the world's own. */
  premise: string;
  /** Digits, "" for the world's own seed. */
  seed: string;
}

export function choicesFrom(profile: SettingsDocument = DEFAULT_SETTINGS_DOCUMENT): CampaignChoices {
  return { rules: rpgCampaignDefaults(profile), premise: '', seed: '' };
}

/** The choices as a quick start sends them. */
export function choicesSent({ rules, premise, seed }: CampaignChoices): Omit<RpgQuickStartRequest, 'hero_id' | 'request_id'> {
  return {
    gameplay: {
      difficulty: rules.difficulty,
      world_activity: rules.worldActivity,
      economy_pressure: rules.economyPressure,
      combat_lethality: rules.combatLethality,
      companions_enabled: rules.companions,
      permadeath: rules.permadeath,
    },
    features: {
      autosave: rules.autosave,
      validator: rules.validator,
      background_soft_audit: rules.backgroundSoftAudit,
      llm_narration: rules.llmNarration,
      image_generation: rules.imageGeneration,
      tts: rules.tts,
      stt: rules.stt,
    },
    ...(seed ? { seed: Number(seed) } : {}),
    ...(premise.trim() ? { main_story_premise: premise.trim() } : {}),
  };
}
