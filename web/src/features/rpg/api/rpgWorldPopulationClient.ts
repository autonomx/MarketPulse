/** A world's made people by town (docs/rpg/design/population.md): what its author sees in World Forge. */

import { unwrapAs } from '../../../api/http';
import type { ApiError } from '../../../api/errors';
import { api } from './gateway';
import type { components } from './generated';

export interface RpgMadePerson {
  id: string;
  name: string;
  job?: string;
  workplace?: string;
  household?: string;
  line?: string;
  sells?: Array<{ kind: string; name: string; price?: Record<string, number> }>;
}

export interface RpgPopulationUnit {
  unit_id: string;
  /** pending while the model makes them, ready, or failed (tried again on a later arrival). */
  status: 'pending' | 'ready' | 'failed';
  busy: boolean;
  error: string;
  model: string;
  updated_at: string;
  unit: { kind?: string; size?: string; places?: string[] };
  people: RpgMadePerson[];
  crowd: Record<string, Record<string, number>>;
}

export type RpgWorldPopulationState = Omit<components['schemas']['RpgWorldPopulationResponse'], 'units'> & { units: RpgPopulationUnit[] };

function populationMessage(error: ApiError): string {
  if (error.status === 409) return 'This town is being peopled right now; try again in a minute.';
  if (error.status === 404) return 'This world was not found.';
  return `The town's people could not be loaded (${error.status}).`;
}

const path = (worldId: string) => ({ params: { path: { world_id: worldId } } });

export const rpgWorldPopulationClient = {
  state: async (worldId: string): Promise<RpgWorldPopulationState> => await unwrapAs(
    api.GET('/api/rpg/worlds/{world_id}/population', path(worldId)), populationMessage) as unknown as RpgWorldPopulationState,
  /** Forget a town's people: the next hero to arrive has them made anew; campaigns that have them keep theirs. */
  regenerate: async (worldId: string, unitId: string): Promise<RpgWorldPopulationState> => await unwrapAs(
    api.POST('/api/rpg/worlds/{world_id}/population/regenerate', { ...path(worldId), body: { unit_id: unitId } }),
    populationMessage) as unknown as RpgWorldPopulationState,
};
