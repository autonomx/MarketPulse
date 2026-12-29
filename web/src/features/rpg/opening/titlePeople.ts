import type { RpgTitleCard } from '../api/rpgTitleClient';
import { personLookOf } from '../figures/PersonFigure';
import type { ScenePerson } from '../sceneArt/ScenePeople';

/** The hero, and whoever travels with them now: the server leaves out who waits elsewhere or is held. */
export function peopleOf(card: RpgTitleCard | undefined): ScenePerson[] {
  if (!card) return [];
  return [{ id: card.id, look: card.hero?.look }, ...card.companions.map((companion) => ({ id: `${card.id}-${companion.name}`, look: companion.look }))]
    .flatMap(({ id, look }) => { const known = personLookOf(look); return known ? [{ id, look: known }] : []; });
}
