/** What a generated world is refused publication for, put right by Omnix: starting it, how far it is, how it ended. */

import { unwrapAs } from '../../../api/http';
import type { ApiError } from '../../../api/errors';
import { api } from './gateway';
import type { components } from './generated';

export type RpgWorldFixChange = components['schemas']['RpgWorldFixChange'];
export type RpgWorldFixResult = components['schemas']['RpgWorldFixResult'];
export type RpgWorldFixes = components['schemas']['RpgWorldFixesResponse'];

function fixesMessage(error: ApiError): string {
  if (error.status === 503) return 'Fixing needs an AI model. Choose one in Settings, then try again. You can also open each entry and change it by hand.';
  if (error.detail.includes('world_published')) return 'This version of the world is published already.';
  if (error.detail.includes('world_not_ready')) return 'The world is not finished yet. Finish writing it first.';
  if (error.detail.includes('world_generation_active')) return 'The world is being written. Wait for it to finish, then try again.';
  if (error.status === 404) return 'This world was not found.';
  return `The fix could not be started (${error.status}).`;
}

const path = (runId: string) => ({ params: { path: { run_id: runId } } });

export const rpgWorldFixesClient = {
  state: async (runId: string): Promise<RpgWorldFixes> => await unwrapAs(
    api.GET('/api/rpg/world-generation/{run_id}/fixes', path(runId)), fixesMessage),
  /** Starts it, and answers at once; the work goes on behind it. */
  start: async (runId: string): Promise<RpgWorldFixes> => await unwrapAs(
    api.POST('/api/rpg/world-generation/{run_id}/fixes', path(runId)), fixesMessage),
};
