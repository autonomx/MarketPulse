import { unwrap } from '../../../api/http';
import { api } from './gateway';
import type { components } from './generated';

/** Who here would sit down to a game, the games played here and what each can be played for (leisure.md, section 5). */
export type RpgGamesPage = components['schemas']['RpgGamesResponse'];
export type RpgGamePerson = components['schemas']['RpgGamePerson'];
export type RpgGameHere = components['schemas']['RpgGameHere'];
export type RpgGameStake = components['schemas']['RpgGameStake'];

export const rpgGamesClient = {
  async page(sessionId: string): Promise<RpgGamesPage> {
    return await unwrap(api.GET('/api/rpg/sessions/{session_id}/games', {
      params: { path: { session_id: sessionId } },
    })) as RpgGamesPage;
  },
};
