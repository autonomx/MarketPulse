import type { RpgOpeningChoice, RpgQuickStartPage, RpgTitleCard, RpgTitleResponse, RpgWorldChoice } from '../features/rpg/api/rpgTitleClient';

/** A campaign's card as the title route gives it, played yesterday. */
export function titleCard(id: string, changes: Partial<RpgTitleCard> = {}): RpgTitleCard {
  return {
    id,
    title: `Campaign ${id}`,
    last_played: new Date(Date.now() - 86_400_000).toISOString(),
    turns: 12,
    level: 3,
    readable: true,
    style: 'medieval',
    hero: { name: `Hero ${id}`, look: {} },
    companions: [],
    place_id: `place:${id}`,
    place: `Place ${id}`,
    day: 4,
    part_of_day: 'evening',
    scene: { ground: 'room', light: 'night', sky: 'clear', season: 'summer' },
    scenery: {},
    days_left: null,
    picture: '',
    can_paint: false,
    painting: false,
    ...changes,
  };
}

/** The starter world's page of ready-made heroes. */
export const QUICK_START: RpgQuickStartPage = {
  world: 'The Market Road',
  style: 'medieval',
  scene: { ground: 'street', light: 'dusk', sky: 'none', season: 'early_autumn' },
  scenery: {},
  heroes: [
    { id: 'hero:wren', name: 'Wren', what: 'Hunter', sentence: 'Wren sells hides and asks after a brother.', look: { outfit: 'traveller' } },
    { id: 'hero:corin', name: 'Corin', what: 'Caravan guard', sentence: 'Corin is owed a season of pay.', look: { outfit: 'guard' } },
  ],
};

/** What the title route answers for these campaigns, one of them remembered. */
export function titleAnswer(cards: RpgTitleCard[], rememberedId = ''): RpgTitleResponse {
  return {
    ok: true,
    state: cards.length ? 'returning' : 'first_visit',
    cards: cards.slice(0, 5),
    remembered: cards.find((card) => card.id === rememberedId) ?? null,
    quick_start: QUICK_START,
  };
}

/** A world a campaign can begin in, as a cover. */
export function worldChoice(id: string, changes: Partial<RpgWorldChoice> = {}): RpgWorldChoice {
  return {
    id, title: `World ${id}`, line: `What ${id} is about.`, genre: 'fantasy', style: 'medieval', state: 'ready', picture: '',
    scene: { ground: 'street', light: 'dusk', sky: 'none', season: 'summer' }, scenery: {}, ...changes,
  };
}

export function openingChoice(id: string, changes: Partial<RpgOpeningChoice> = {}): RpgOpeningChoice {
  return {
    id, title: `Opening ${id}`, description: `How ${id} begins.`, place: `Place of ${id}`, level: 1, recommended: false,
    under_way: false, heroes: QUICK_START.heroes, ...changes,
  };
}
