import { useState } from 'react';
import type { SetupCard } from './RpgSetupCards';
import { chosenPath, type CreedChoice, type PathChoice, type StartingItemChoice } from './RpgStartingChoices';
import { BACKSTORY_MAX_CHARS, DEFAULT_PRONOUNS, genderPronouns } from './rpgCreateCampaignState';
import { heroFamilyRequest, type HeroFamily } from './rpgHeroFamily';
import { asRecord, asText } from './rpgValues';
import { useRpgSetupStats } from './useRpgSetupStats';

/** The server's builds (`STARTING_BUILDS`), as the player compares them. */
export const SETUP_BUILDS: SetupCard[] = [
  { id: 'balanced_adventurer', title: 'Balanced Adventurer', about: 'Even in everything, and weak in nothing.', more: 'Health 100 · Stamina 100 · Mana 40' },
  { id: 'warrior', title: 'Warrior', about: 'Strong and tough, with the most health.', more: 'Health 120 · Stamina 110 · Mana 20' },
  { id: 'ranger', title: 'Ranger', about: 'Quick on their feet, and hard to surprise.', more: 'Health 105 · Stamina 115 · Mana 30' },
  { id: 'silver_tongue', title: 'Silver Tongue', about: 'Wins people over with words, and has the most mana.', more: 'Health 95 · Stamina 95 · Mana 50' },
];

/** What the chosen opening's world offers a new hero. */
export interface SetupHeroWorld {
  readyMade: Array<Record<string, unknown>>;
  paths: PathChoice[] | undefined;
  items: StartingItemChoice[];
  creeds: CreedChoice[];
}

const NEW_HERO = {
  /** The place of one of the opening's ready-made heroes in its list, "" for the player's own. */
  readyMade: '',
  name: '',
  pronouns: DEFAULT_PRONOUNS,
  background: '',
  backstory: '',
  build: 'balanced_adventurer',
  pathId: '',
  creed: '',
  items: [] as string[],
  family: { band: 'adult', relatives: [] } as HeroFamily,
};
export type SetupHeroForm = typeof NEW_HERO;

export const UNSAID_BACKGROUND = 'World Traveler';

/** The hero being made on the campaign setup page, and what the launch sends of them. */
export function useRpgSetupHero(world: SetupHeroWorld) {
  const [form, setForm] = useState<SetupHeroForm>(NEW_HERO);
  const stats = useRpgSetupStats(form.build);
  const path = chosenPath(world.paths, form.pathId);
  const change = (patch: Partial<SetupHeroForm>) => setForm((current) => ({ ...current, ...patch }));
  const items = world.items.filter((item) => form.items.includes(item.id));
  const creed = world.creeds.find((one) => one.id === form.creed);

  const takeReadyMade = (readyMade: string) => {
    if (!readyMade) return change({ readyMade });
    const option = asRecord(world.readyMade[Number(readyMade)]);
    const player = asRecord(option.player ?? option.protagonist ?? option);
    change({
      readyMade,
      name: asText(player.name, form.name),
      pronouns: genderPronouns(asText(player.pronouns, form.pronouns)),
      background: asText(player.background, asText(option.background, form.background)),
      build: asText(player.build, form.build),
      pathId: asText(player.path, form.pathId),
    });
  };

  return {
    form,
    change,
    takeReadyMade,
    stats,
    path,
    items,
    player: {
      ...(form.readyMade ? asRecord(world.readyMade[Number(form.readyMade)]) : {}),
      name: form.name.trim(),
      pronouns: genderPronouns(form.pronouns),
      background: form.background.trim() || UNSAID_BACKGROUND,
      backstory: form.backstory.trim().slice(0, BACKSTORY_MAX_CHARS),
      build: form.build,
    },
    gameplay: {
      ...(path ? { path: path.id, primary_capability: path.capability } : {}),
      ...stats.request,
      starting_items: items.map((item) => item.id),
      ...heroFamilyRequest(form.family),
      ...(creed ? { hero_creed: creed.id } : {}),
    },
  };
}

export type SetupHero = ReturnType<typeof useRpgSetupHero>;
