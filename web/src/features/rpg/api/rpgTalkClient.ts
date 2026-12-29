import { unwrap } from '../../../api/http';
import { api } from './gateway';
import type { components } from './generated';

/** Overheard conversations' lines by id, or the "Around you" strip (docs/rpg/design/ambient-talk.md, 5). */
export type RpgTalkLinesResponse = components['schemas']['RpgTalkLinesResponse'];

export interface RpgTalkLine {
  speaker: string;
  text: string;
}

/** A thread as the strip and the journal show it: who, where, when, the gist, its marks and its lines' state. */
export interface RpgTalkThread {
  id: string;
  place: string;
  place_name: string;
  minute: number;
  kind: string;
  speakers: { id: string; name: string }[];
  lead_speaker: string;
  gist: string;
  learns: boolean;
  /** A live pointer at work someone would offer the hero. */
  work: boolean;
  /** The lead noted from it, as it stands now: pending, a story, lapsed; empty when none was noted. */
  lead: string;
  /** written: its lines are stored; pending: its writer may still write them; gist: none will come. */
  state: 'written' | 'pending' | 'gist';
  lines: RpgTalkLine[];
  /** In the journal: whether it gave the hero something. */
  gave?: boolean;
  /** Two of a plan's people (undertakings.md, 8): the hero may listen closer, a turn. */
  listen?: boolean;
  /** They lowered their voices: nothing was heard, and it can't be joined. */
  hushed?: boolean;
}

/** Whom the hero listens closer to: a thread's two, or the two chatter showed lowering their voices. */
export interface RpgListenTarget {
  conversation_id?: string;
  speakers?: string[];
}

/** The listening turn's fixed line (the server uses its own, whatever is sent). */
export const LISTEN_COMMAND = 'You listen closer.';
/** A move's line, likewise: the server writes the move's own. */
export const UNDERTAKING_COMMAND = 'You take a hand in it.';
/** A quest's own button, likewise (deep-quests.md, 4). */
export const MATTER_COMMAND = 'You act on what you know.';

/** The choice of whose story to follow, likewise (life-stories.md, 2). */
export const LIFE_STORY_COMMAND = 'You choose whose story to follow.';

/** A move the card offered (undertakings.md, 9), sent back as it came. */
export type RpgUndertakingMoveRequest = components['schemas']['RpgUndertakingMove'];

/** Following someone's story, or leaving it where it stands. */
export type RpgLifeStoryMoveRequest = components['schemas']['RpgLifeStoryMove'];

/** The festival's contest where the hero is (leisure.md, 5), as it stands for them now. */
export interface RpgContestState {
  id: string;
  name: string;
  festival: string;
  place: string;
  stage: string;
  said: string;
  /** In words; empty where nothing is paid. */
  fee: string;
  first_prize: string;
  second_prize: string;
  actions: { label: string; command: string; card: Record<string, unknown> }[];
  rounds: { name: string; bouts: { winner: string; loser: string; score: string }[] }[];
}

export interface RpgAroundYouState {
  shown?: boolean;
  threads?: RpgTalkThread[];
  /** What the hero knows of a flood or a wildfire about them (living-nature.md, 8), a sentence each. */
  signs?: string[];
  /** The beast being won with food near here (living-nature.md, 5.2), as ``handlingOf`` reads it. */
  handling?: unknown;
  /** Only on a day with one; shown whether the conversations are or not. */
  contest?: RpgContestState;
  /** A shortened turn reply left the lines out: read them by id. */
  lines_dropped?: boolean;
  /** A shortened turn reply left the strip out: read it again. */
  dropped?: boolean;
}

/** The strip as the last turn's reply carried it (section 5), read once in place of asking again: only by the read
 * the turn's own refresh makes, moments later. Kept longer, it could outlive a turn made elsewhere (the map's travel,
 * the grid), so a strip not read within ``KEPT_MS`` is let go and read afresh. */
const KEPT_MS = 5000;
const fromTheTurn = new Map<string, { strip: RpgAroundYouState; at: number }>();

/** Keep the strip a turn's reply carried, whole: a shortened one (lines or strip left out) is read again instead. */
export function keepAroundYou(sessionId: string, state: unknown): void {
  const strip = state as RpgAroundYouState | null | undefined;
  if (!sessionId) return;
  if (strip && Array.isArray(strip.threads) && !strip.lines_dropped && !strip.dropped) {
    fromTheTurn.set(sessionId, { strip, at: Date.now() });
  }
  else fromTheTurn.delete(sessionId);
}

/** Why the server refused a turn, in the game's words: its answer holds them at either depth. */
function refusal(error: unknown, fallback: string): string {
  const detail = (error as { detail?: unknown }).detail;
  const said = typeof detail === 'object' && detail ? (detail as { detail?: unknown }).detail : detail;
  return typeof said === 'string' && said ? said : fallback;
}

/** A turn on an undertaking, listening closer included: why it was refused, in the game's words, or "". */
async function undertakingTurn(
  sessionId: string,
  command: string,
  undertaking: RpgUndertakingMoveRequest,
  fallback: string,
): Promise<string> {
  const { error } = await api.POST('/api/rpg/sessions/{session_id}/turn', {
    params: { path: { session_id: sessionId } },
    body: { command, undertaking },
  });
  return error ? refusal(error, fallback) : '';
}

export const rpgTalkClient = {
  async aroundYou(sessionId: string): Promise<RpgAroundYouState> {
    const kept = fromTheTurn.get(sessionId);
    fromTheTurn.delete(sessionId);
    if (kept && Date.now() - kept.at < KEPT_MS) {  // the turn's reply had it: no second read (a pending thread is
      return kept.strip;                           // read again by the strip's poll)
    }
    const response = await unwrap(api.GET('/api/rpg/sessions/{session_id}/talk-lines', {
      params: { path: { session_id: sessionId }, query: { ids: '' } },
    })) as RpgTalkLinesResponse;
    return (response.around_you ?? {}) as RpgAroundYouState;
  },

  /** Listening closer is a turn (undertakings.md, 8): the hero's check, then one more fact, or being noticed. Why it
   * couldn't be taken, in the game's words, or "" when it was. */
  listen: (sessionId: string, target: RpgListenTarget): Promise<string> =>
    undertakingTurn(sessionId, LISTEN_COMMAND, { move: 'listen', ...target }, 'There is nothing there to listen to just now.'),

  /** A move on what someone is up to (undertakings.md, 9), as its card offered it: a turn. Why it couldn't be made,
   * in the game's words, or "" when it was. */
  undertakingMove: (sessionId: string, move: RpgUndertakingMoveRequest): Promise<string> =>
    undertakingTurn(sessionId, UNDERTAKING_COMMAND, move, 'That cannot be done just now.'),

  /** A button of a quest that is a question (deep-quests.md, 4), as the log offered it: a turn. Why it couldn't be
   * done, in the game's words, or "" when it was. */
  async matter(sessionId: string, matterId: string): Promise<string> {
    const { error } = await api.POST('/api/rpg/sessions/{session_id}/turn', {
      params: { path: { session_id: sessionId } },
      body: { command: MATTER_COMMAND, matter: { matter_id: matterId } },
    });
    return error ? refusal(error, 'That cannot be done just now.') : '';
  },

  /** Following the story of someone's life, or no longer (life-stories.md, 2). Why it couldn't be done, in the game's
   * words, or "" when it was. */
  async lifeStory(sessionId: string, move: RpgLifeStoryMoveRequest): Promise<string> {
    const { error } = await api.POST('/api/rpg/sessions/{session_id}/turn', {
      params: { path: { session_id: sessionId } },
      body: { command: LIFE_STORY_COMMAND, life_story: move },
    });
    return error ? refusal(error, 'That cannot be done just now.') : '';
  },

  async overheard(sessionId: string): Promise<RpgTalkThread[]> {
    const response = await unwrap(api.GET('/api/rpg/sessions/{session_id}/overheard', {
      params: { path: { session_id: sessionId } },
    }));
    return ((response as { overheard?: unknown[] }).overheard ?? []) as RpgTalkThread[];
  },
};
