/* eslint-disable no-restricted-syntax -- baseline WP-9.x */
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS_DOCUMENT } from '../settings';
import { rpgWizardDefaults } from './rpgWizardDefaults';

describe('RPG wizard defaults', () => {
  it("says the saved defaults in the character step's own words", () => {
    const rules = {
      ...DEFAULT_SETTINGS_DOCUMENT.rpg,
      difficulty: 'harsh' as const,
      worldActivity: 'living_world' as const,
      economyPressure: 'strict' as const,
      combatLethality: 'safe' as const,
      autosave: false,
      companions: false,
      permadeath: true,
      validator: false,
      backgroundSoftAudit: false,
      llmNarration: false,
      imageGeneration: true,
      tts: false,
      stt: false,
    };

    expect(rpgWizardDefaults({ rules, premise: 'Who rings the bell?', seed: '77' })).toEqual({
      difficulty: 'hard',
      worldActivity: 'busy',
      economyPressure: 'tight',
      combatLethality: 'forgiving',
      systems: {
        autosave: false,
        companions: false,
        permadeath: true,
        grounding: false,
        softAudit: false,
        narration: false,
        images: true,
        tts: false,
        stt: false,
      },
      premise: 'Who rings the bell?',
      seed: '77',
    });
  });
});
