/** A published world's extras (its maps, growth tree, main story and old stories): where each stands, and making them. */

import { unwrapAs } from '../../../api/http';
import type { ApiError } from '../../../api/errors';
import { api } from './gateway';
import type { components } from './generated';

export type RpgWorldExtra = components['schemas']['RpgWorldExtra'];
export type RpgWorldExtrasState = components['schemas']['RpgWorldExtrasResponse'];

function extrasMessage(error: ApiError): string {
  if (error.status === 503) return 'Extras need an AI model. Choose one in Settings, then try again. The world can be played without them.';
  if (error.detail.includes('world_not_published')) return 'Publish the world first: its extras are made from the published version.';
  if (error.detail.includes('world_archived')) return 'An archived world cannot be changed.';
  if (error.detail.includes('world_adoption_required')) return 'Review and adopt this shared world before adding extras.';
  if (error.status === 404) return 'This world was not found.';
  return `The extras could not be made (${error.status}).`;
}

const path = (worldId: string) => ({ params: { path: { world_id: worldId } } });

export const rpgWorldExtrasClient = {
  state: async (worldId: string): Promise<RpgWorldExtrasState> => await unwrapAs(
    api.GET('/api/rpg/worlds/{world_id}/extras', path(worldId)), extrasMessage),
  /** Starts making what the world hasn't got. It answers at once; the makers go on behind it. */
  make: async (worldId: string): Promise<RpgWorldExtrasState> => await unwrapAs(
    api.POST('/api/rpg/worlds/{world_id}/extras', path(worldId)), extrasMessage),
};
