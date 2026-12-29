import { describe, expect, it } from 'vitest';
import { buildRpgNewGameRequest, genderLabel, genderPronouns, initialStats, type CampaignCreationSelections } from './rpgCreateCampaignState';

const baseSelections: CampaignCreationSelections = {
  background: 'wanderer',
  buildKey: 'scout',
  capabilities: {
    combat: true,
    influence: false,
    knowledge: false,
    support: false,
    survival: true,
    technical: true,
  },
  characterName: 'Mira',
  combatLethality: 'deadly',
  difficulty: 'hard',
  economyPressure: 'tight',
  openingHook: 'bandit-trail',
  openingPace: 'immediate-action',
  path: { id: 'veil_diver', capability: 'technical' },
  pronouns: 'she/her',
  relationshipPreset: 'known-contact',
  seed: '9137',
  startingLocation: 'watch-post',
  stats: { ...initialStats, perception: 11 },
  systems: {
    autosave: true,
    companions: true,
    grounding: true,
    images: false,
    narration: true,
    permadeath: false,
    softAudit: true,
    stt: true,
    tts: true,
  },
  worldActivity: 'busy',
};

describe('RPG campaign creation state', () => {
  it('maps wizard selections to the supported RPG new-game request contract', () => {
    const request = buildRpgNewGameRequest(baseSelections) as Record<string, unknown>;

    expect(request).toMatchObject({
      campaign_template: 'deterministic_rpg_campaign',
      combat_lethality: 'deadly',
      difficulty: 'harsh',
      economy_pressure: 'strict',
      opening_hook: 'bandit_trail',
      opening_pace: 'immediate_action',
      path: 'veil_diver',
      primary_capability: 'technical',
      relationship_preset: 'known_contact_nearby',
      seed: 9137,
      starting_location: 'northern_watch_post',
      world_activity: 'living_world',
    });
    expect(request.player).toMatchObject({ build: 'ranger', name: 'Mira', portrait_seed: 9137, pronouns: 'she/her' });
    expect(request.secondary_capabilities).toEqual(['combat', 'survival']);
    expect(request.power_source).toBeUndefined(); // the path is the world's own; no power is picked apart from it
    expect(request.initial_stats).toEqual({ strength: 8, agility: 12, endurance: 10, intellect: 8, charisma: 8, perception: 15 });
    expect(request.starter_gear).toBeUndefined(); // the world's own items are picked instead (Q-59)
    expect(request.starting_items).toEqual([]);
    expect((request.player as Record<string, unknown>).backstory).toBe('');
    expect(request.features).toMatchObject({ autosave: true, background_soft_audit: true, image_generation: false, validator: true });
    expect(request.generated_class_summary).toContain('Road Scout');
    expect(request.generated_class_summary).toContain('Opens with Bandit Trail');
    expect(request.generated_class_summary).not.toContain('Stats:');
    expect(request.generated_class_summary).not.toContain('Starter gear:');
    expect(request.story_options).toMatchObject({
      opening_hook: 'bandit_trail',
      opening_hook_label: 'Bandit Trail',
      opening_pace: 'immediate_action',
      relationship_label: 'Known contact nearby',
      relationship_preset: 'known_contact_nearby',
    });
  });

  it('falls back to nullable seed and normalized safe defaults', () => {
    const request = buildRpgNewGameRequest({
      ...baseSelections,
      buildKey: 'negotiator',
      combatLethality: 'forgiving',
      difficulty: 'story',
      economyPressure: 'low',
      openingHook: undefined,
      openingPace: undefined,
      path: undefined,
      relationshipPreset: undefined,
      seed: '',
      startingLocation: 'rusty-flagons',
      worldActivity: 'quiet',
    }) as Record<string, unknown>;

    expect(request).toMatchObject({
      combat_lethality: 'safe',
      difficulty: 'story',
      economy_pressure: 'relaxed',
      opening_hook: 'tavern_rumor',
      opening_pace: 'balanced',
      primary_capability: 'custom', // no paths known: left to the build
      relationship_preset: 'unknown_outsider',
      seed: null,
      starting_location: 'rusty_flagon_tavern',
      world_activity: 'quiet',
    });
    expect(request.generated_class_summary).toContain('Silver-Tongued Agent');
    expect(request.generated_class_summary).toContain('Opens with Tavern Rumor at Balanced pace');
    expect(request.generated_class_summary).not.toContain('Pace:');
    expect(request.generated_class_summary).not.toContain('Relationship:');
    expect(request.player).toMatchObject({ build: 'silver_tongue', portrait_seed: null });
  });

  it('sends the backstory and up to three picked items, once each', () => {
    const request = buildRpgNewGameRequest({
      ...baseSelections,
      backstory: `  Raised by smugglers. ${'x'.repeat(700)}`,
      startingItems: ['item:rope', 'item:rope', 'item:lantern', 'item:bread', 'item:map'],
    }) as Record<string, unknown>;
    const player = request.player as Record<string, unknown>;
    expect(String(player.backstory).startsWith('Raised by smugglers.')).toBe(true);
    expect(String(player.backstory)).toHaveLength(600);
    expect(request.starting_items).toEqual(['item:rope', 'item:lantern', 'item:bread']);
  });

  it('sends a main-story premise only when one is written, held to its limit', () => {
    expect('main_story_premise' in buildRpgNewGameRequest({ ...baseSelections, mainStoryPremise: '   ' })).toBe(false);
    const request = buildRpgNewGameRequest({
      ...baseSelections,
      mainStoryPremise: `  A thief's redemption. ${'x'.repeat(1200)}`,
    }) as Record<string, unknown>;
    expect(String(request.main_story_premise).startsWith("A thief's redemption.")).toBe(true);
    expect(String(request.main_story_premise)).toHaveLength(1000);
  });

  it('sends the chosen gender as the pronouns the game uses', () => {
    expect(genderPronouns('she/her')).toBe('she/her');
    expect(genderPronouns('Female')).toBe('she/her');
    expect(genderPronouns('He')).toBe('he/him');
    expect(genderPronouns('')).toBe('he/him');
    expect(genderLabel('she/her')).toBe('Female');
    expect(genderLabel('he/him')).toBe('Male');
    const request = buildRpgNewGameRequest({ ...baseSelections, pronouns: 'Female' }) as Record<string, unknown>;
    expect(request.player).toMatchObject({ pronouns: 'she/her' });
  });

  it("sends the hero's creed only when one is chosen (belief-and-culture.md, section 4)", () => {
    expect((buildRpgNewGameRequest(baseSelections) as Record<string, unknown>).hero_creed).toBeUndefined();
    const request = buildRpgNewGameRequest({ ...baseSelections, heroCreed: 'hill' }) as Record<string, unknown>;
    expect(request.hero_creed).toBe('hill');
  });
});
