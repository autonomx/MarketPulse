import type { ApiError } from '../../../api/errors';
import { unwrapAs } from '../../../api/http';
import type { RpgNarrationStyle } from '../rpgNarrationStyle';
import type { components } from './generated';
import { api } from './gateway';

/** Another take of the latest turn's narration (docs/rpg/design/takes-inspector-pacing-settings.md, part 1). */
export type RpgTakes = components['schemas']['RpgNarrationTakesResponse'];
export type RpgTake = components['schemas']['RpgNarrationTake'];
export type RpgTakeAsked = components['schemas']['RpgNarrationTakeAskedResponse'];

/** Why a take was refused, in the game's own words. */
export function takeRefusal(error: ApiError): string {
  try {
    const message = (JSON.parse(error.body) as { detail?: { message?: unknown } }).detail?.message;
    if (typeof message === 'string' && message) return message;
  } catch {
    // not the game's refusal
  }
  return 'The storyteller could not be asked just now.';
}

const turn = (sessionId: string, turnId: string) => ({ params: { path: { session_id: sessionId, turn_id: turnId } } });

export const rpgTakesClient = {
  of: (sessionId: string, turnId: string): Promise<RpgTakes> => unwrapAs(
    api.GET('/api/rpg/sessions/{session_id}/turns/{turn_id}/takes', turn(sessionId, turnId)), takeRefusal),
  ask: (sessionId: string, turnId: string, style: RpgNarrationStyle): Promise<RpgTakeAsked> => unwrapAs(
    api.POST('/api/rpg/sessions/{session_id}/turns/{turn_id}/takes', { ...turn(sessionId, turnId), body: { style } }), takeRefusal),
  choose: (sessionId: string, turnId: string, take: number): Promise<RpgTakes> => unwrapAs(
    api.PUT('/api/rpg/sessions/{session_id}/turns/{turn_id}/takes/choice', { ...turn(sessionId, turnId), body: { take } }), takeRefusal),
};
