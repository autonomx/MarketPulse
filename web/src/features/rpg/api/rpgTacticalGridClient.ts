import { unwrap } from '../../../api/http';
import type { RpgGridView } from '../rpgTacticalGridModel';
import type { RpgDiceRollPreview, RpgRollOfferPreview } from '../rpgUiTypes';
import type { RpgTurnResponseV2 } from '../rpgTurnEntries';
import type { RpgTurnSuggestion } from '../rpgTurnOffers';
import { api } from './gateway';

interface TacticalCommand {
  actorId: string;
  campaignRevision: number;
  mapStateRevision: number;
}

/** A grid command's answer: the roll shown first (nothing done), or what was done: the game's short account of it, the
 * hero's dice (dice.md), the cards for what they can do next and what it said of their character. */
export interface RpgTacticalResult {
  turn_taken?: boolean;
  lines?: string[];
  suggestions?: RpgTurnSuggestion[];
  roll_offer?: Omit<RpgRollOfferPreview, 'command'>;
  rolls?: RpgDiceRollPreview[];
  /** The game's own warnings, word for word: a companion gravely ill, one who died of it (disease-and-medicine.md, 3). */
  notices?: string[];
  your_character?: RpgTurnResponseV2['your_character'];
}

function commandIds(): { submission_id: string; command_id: string } {
  const id = crypto.randomUUID();
  return { submission_id: `grid:${id}`, command_id: `grid:${id}` };
}

/** A local map's tactical grid: what the player's character sees, and its moves and attacks. */
export const rpgTacticalGridClient = {
  /** Looks again (a no-op when nothing changed) and returns the projection with the player's tactical turn. `aiming`: a
   * power of the hero's, to be told as well where it may go (fight-tactics.md, 15). */
  async observe(mapInstanceId: string, observerActorId: string, aiming = ''): Promise<RpgGridView> {
    return await unwrap(api.POST('/api/rpg/map-instances/{map_instance_id}/observers/{observer_actor_id}/observe', {
      params: { path: { map_instance_id: mapInstanceId, observer_actor_id: observerActorId } },
      body: aiming ? { aiming } : {},
    })) as unknown as RpgGridView;
  },

  /** `leaving`: the foes the player was told will strike as the hero goes, and who go on being left. */
  async move(mapInstanceId: string, command: TacticalCommand & { destination: [number, number]; leaving?: string[] }): Promise<RpgTacticalResult> {
    return await unwrap(api.POST('/api/rpg/map-instances/{map_instance_id}/tactical/move', {
      params: { path: { map_instance_id: mapInstanceId } },
      body: {
        ...commandIds(),
        actor_id: command.actorId,
        destination: command.destination,
        ...(command.leaving?.length ? { leaving: command.leaving } : {}),
        expected_campaign_revision: command.campaignRevision,
        expected_map_state_revision: command.mapStateRevision,
      },
    })) as RpgTacticalResult;
  },

  /** `rollFirst` (Click to roll): an attack that rolls is shown first and taken only when it is sent again without.
   * `keep`: as many blows as the hero's points pay for. */
  async attack(mapInstanceId: string, command: TacticalCommand & { targetId: string; rollFirst?: boolean; keep?: boolean }): Promise<RpgTacticalResult> {
    return await unwrap(api.POST('/api/rpg/map-instances/{map_instance_id}/tactical/attack', {
      params: { path: { map_instance_id: mapInstanceId } },
      body: {
        ...commandIds(),
        actor_id: command.actorId,
        target_id: command.targetId,
        expected_campaign_revision: command.campaignRevision,
        expected_map_state_revision: command.mapStateRevision,
        ...(command.keep ? { keep: true } : {}),
        ...(command.rollFirst ? { roll_first: true } : {}),
      },
    })) as RpgTacticalResult;
  },
};
