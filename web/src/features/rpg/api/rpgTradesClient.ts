import { unwrap } from '../../../api/http';
import { api } from './gateway';
import type { components } from './generated';

/** The page of the hero's trades (docs/rpg/design/professions.md, section 10.3): what they know of, and its cards. */
export type RpgTradesPage = components['schemas']['RpgTradesResponse'];
export type RpgTradeAction = components['schemas']['RpgTradeAction'];
export type RpgTradeHeld = components['schemas']['RpgTradeHeld'];
export type RpgTradeMake = components['schemas']['RpgTradeMake'];
export type RpgTradeKnownOf = components['schemas']['RpgTradeKnownOf'];
export type RpgTradeGround = components['schemas']['RpgTradeGround'];
export type RpgTradeLesson = components['schemas']['RpgTradeLesson'];

export const rpgTradesClient = {
  async page(sessionId: string): Promise<RpgTradesPage> {
    return await unwrap(api.GET('/api/rpg/sessions/{session_id}/trades', {
      params: { path: { session_id: sessionId } },
    })) as RpgTradesPage;
  },
};
