 
import { registerFetchMiddleware } from '../../api/fetchPipeline';
import { useEffect, useState } from 'react';
import type { RpgStoryMessagePreview } from './rpgUiTypes';
import {
  CONSIDERING,
  rpgCharacterEntries,
  rpgNarrationEntries,
  rpgTurnChangedDomains,
  rpgRollOfferEntry,
  rpgTurnEntriesFromPayload,
  STORYTELLER_WRITING,
  type RpgTurnFailure,
  type RpgTurnResponseV2,
  type RpgTurnUiEntry,
  type RpgVisibleResponseV2,
} from './rpgTurnEntries';
import {
  beginRpgTurnDiagnostics,
  completeRpgTurnDiagnostics,
  nowRpgClientMs,
  resetRpgTurnDiagnosticsForTests,
  type RpgTurnClientMilestones,
} from './rpgTurnDiagnostics';
import { recordRpgTurnOffers, resetRpgTurnOffersForTests } from './rpgTurnOffers';
import { rpgNarrationStyle } from './rpgNarrationStyle';
import { rpgClickToRoll } from './rpgDiceSettings';

interface BeginSubmissionInput {
  sessionId: string;
  submissionId: string;
  command: string;
}

interface CompleteSubmissionInput {
  sessionId: string;
  submissionId: string;
  payload: RpgTurnResponseV2;
  responseHeaders?: Headers;
  milestones?: RpgTurnClientMilestones;
}

interface CachedResponse {
  body: string;
  headers: [string, string][];
  status: number;
  statusText: string;
}

const entriesBySession = new Map<string, RpgTurnUiEntry[]>();
const sessionResponseCache = new Map<string, CachedResponse>();
const listeners = new Set<() => void>();
const MAX_ENTRIES_PER_SESSION = 24;
const MAX_SESSION_CACHE_ENTRIES = 12;
let removeTurnMiddleware: (() => void) | null = null;

export function createRpgSubmissionId(): string {
  const cryptoValue = globalThis.crypto;
  if (cryptoValue?.randomUUID) {
    return `submit:${cryptoValue.randomUUID().replace(/-/g, '')}`;
  }
  return `submit:${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
}

export function beginRpgTurnUiSubmission(input: BeginSubmissionInput): void {
  // A roll shown and not rolled falls away when the player does anything else, or rolls it (dice.md).
  const current = getRpgTurnUiEntries(input.sessionId).filter(
    (entry) => entry.submissionId !== input.submissionId && entry.status !== 'offered',
  );
  const playerEntry: RpgTurnUiEntry = {
    id: `${input.submissionId}:player`,
    sessionId: input.sessionId,
    submissionId: input.submissionId,
    status: 'optimistic',
    avatar: 'Y',
    speaker: 'You',
    text: input.command,
    tone: 'player',
    messageKind: 'player',
    messageIndex: 0,
  };
  const pendingEntry: RpgTurnUiEntry = {
    id: `${input.submissionId}:pending`,
    sessionId: input.sessionId,
    submissionId: input.submissionId,
    status: 'pending',
    avatar: 'O',
    speaker: 'Omnix',
    text: CONSIDERING,
    tone: 'narrator',
    messageKind: 'pending',
    messageIndex: 0,
  };
  setSessionEntries(input.sessionId, input.command ? [...current, playerEntry, pendingEntry] : [...current, pendingEntry]);
}

export function completeRpgTurnUiSubmission(input: CompleteSubmissionInput): string[] {
  const current = getRpgTurnUiEntries(input.sessionId);
  const interactionId = input.payload.interaction_id?.trim() || input.submissionId;
  const playerEntry = current.find(
    (entry) => entry.submissionId === input.submissionId && entry.tone === 'player',
  );
  const remaining = current.filter((entry) => entry.submissionId !== input.submissionId);
  const offer = input.payload.turn_taken === false ? input.payload.roll_offer : undefined;
  if (offer) {
    // The game shows the roll first (dice.md, Q-124): no turn was taken, so nothing changed and nothing is refreshed.
    const command = playerEntry?.text ?? '';
    setSessionEntries(input.sessionId, [
      ...remaining,
      ...(playerEntry ? [{ ...playerEntry, status: 'offered' as const }] : []),
      rpgRollOfferEntry(input.sessionId, input.submissionId, command, offer),
    ]);
    return [];
  }
  const completedPlayer = playerEntry
    ? {
        ...playerEntry,
        id: `${interactionId}:player`,
        interactionId,
        status: 'complete' as const,
      }
    : undefined;
  const responseEntries = rpgTurnEntriesFromPayload(
    input.sessionId,
    input.submissionId,
    interactionId,
    input.payload,
  );
  setSessionEntries(
    input.sessionId,
    [...remaining, ...(completedPlayer ? [completedPlayer] : []), ...responseEntries],
  );
  recordRpgTurnOffers(input.sessionId, input.payload.outcome?.presentation);

  if (input.milestones && input.responseHeaders) {
    completeRpgTurnDiagnostics({
      sessionId: input.sessionId,
      submissionId: input.submissionId,
      interactionId,
      traceId: input.payload.trace_id,
      responseHeaders: input.responseHeaders,
      milestones: { ...input.milestones, storeUpdatedMs: nowRpgClientMs() },
      changedDomains: rpgTurnChangedDomains(input.payload),
      serverPayloadTiming: input.payload.timing,
      serverPerformance: input.payload.performance,
      serverModelCalls: input.payload.outcome?.model_calls?.total,
    });
  }
  return rpgTurnChangedDomains(input.payload);
}

/** The narration written so far for a turn still running, shown in place of its pending line. */
export function draftRpgTurnUiSubmission(sessionId: string, submissionId: string, text: string): void {
  const draft = text.trim();
  if (!draft) return;
  const current = getRpgTurnUiEntries(sessionId);
  let changed = false;
  const next = current.map((entry) => {
    if (entry.submissionId !== submissionId || entry.tone === 'player' || entry.status !== 'pending' || entry.text === draft) {
      return entry;
    }
    changed = true;
    return { ...entry, text: draft };
  });
  if (changed) setSessionEntries(sessionId, next);
}

/** Said when no answer came: the turn may stand, so the player is never told to send it again. */
const OUTCOME_UNKNOWN = 'No answer came back, so your turn may or may not have been taken. If it was, it will show here in a moment.';

export function failRpgTurnUiSubmission(
  sessionId: string,
  submissionId: string,
  errorMessage: string,
  failure: RpgTurnFailure = 'refused',
): void {
  const current = getRpgTurnUiEntries(sessionId);
  const next = current.map((entry) => {
    if (entry.submissionId !== submissionId) return entry;
    if (entry.tone === 'player') return { ...entry, status: 'failed' as const, failure };
    return {
      ...entry,
      status: 'failed' as const,
      failure,
      text: errorMessage || 'The turn could not be completed.',
    };
  });
  setSessionEntries(sessionId, next);
}

export function discardRpgTurnUiSubmission(sessionId: string, submissionId: string): void {
  setSessionEntries(
    sessionId,
    getRpgTurnUiEntries(sessionId).filter((entry) => entry.submissionId !== submissionId),
  );
}

/** The campaign's next read goes to the gateway, not to the answer kept from the last one. */
export function forgetRpgSessionRead(sessionId: string): void {
  sessionResponseCache.delete(`/api/rpg/sessions/${encodeURIComponent(sessionId)}`);
}

export function getRpgTurnUiEntries(sessionId: string): RpgTurnUiEntry[] {
  return [...(entriesBySession.get(sessionId) || [])];
}

export function useRpgTurnUiEntries(sessionId: string): RpgTurnUiEntry[] {
  const [, setVersion] = useState(0);
  useEffect(() => {
    const listener = () => setVersion((value) => value + 1);
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);
  return getRpgTurnUiEntries(sessionId);
}

/**
 * Whether the story log already says the last turn failed, in words: then no second notice says it again
 * (play-screen-look.md, 7.2). A failure that left nothing in the log (a queued job refused) still needs its notice.
 */
export function useRpgFailureInLog(sessionId: string): boolean {
  const entries = useRpgTurnUiEntries(sessionId);
  return entries.at(-1)?.status === 'failed';
}

export function mergeRpgTurnUiMessages(
  baseMessages: RpgStoryMessagePreview[],
  entries: RpgTurnUiEntry[],
): RpgStoryMessagePreview[] {
  if (!entries.length) {
    return baseMessages.map((message, index) => withBaseIdentity(message, index));
  }

  const authoritativeInteractionIds = new Set(
    entries
      .filter((entry) => entry.status === 'complete' && entry.interactionId)
      .map((entry) => entry.interactionId as string),
  );
  const completeTurnCount = authoritativeInteractionIds.size;
  const identifiedBase = baseMessages.map((message, index) => withBaseIdentity(message, index));
  const identityFiltered = identifiedBase.filter(
    (message) => !message.interactionId || !authoritativeInteractionIds.has(message.interactionId),
  );
  // A story that knows its turns (the campaign's interactions) loses only those the store holds. One that does not
  // (told from the turn jobs) is taken to end with them; dropping turns by count from the first lost the turns
  // before them, and a return after time away, which has no player line, lost the hero's last turn.
  const knowsItsTurns = identifiedBase.some((message) => message.interactionId);
  const baseWithoutReplacedTail = knowsItsTurns
    ? identityFiltered
    : removeLatestBaseTurns(identityFiltered, completeTurnCount);
  const seenIds = new Set(baseWithoutReplacedTail.map((message, index) => storyMessageIdentity(message, index)));
  const merged = [...baseWithoutReplacedTail];
  for (const entry of entries) {
    if (seenIds.has(entry.id)) continue;
    seenIds.add(entry.id);
    merged.push(entry);
  }
  return merged.slice(-40);
}

export function useRpgTurnUiMessages(
  sessionId: string,
  baseMessages: RpgStoryMessagePreview[],
): RpgStoryMessagePreview[] {
  return mergeRpgTurnUiMessages(baseMessages, useRpgTurnUiEntries(sessionId));
}

export function storyMessageIdentity(message: RpgStoryMessagePreview, index: number): string {
  return message.id?.trim()
    || [message.interactionId, message.messageKind, message.messageIndex].filter((value) => value !== undefined && value !== '').join(':')
    || `base:${index}`;
}

export function refreshPathsForChangedDomains(sessionId: string, changedDomains: string[]): string[] {
  const domains = new Set(changedDomains);
  const paths = new Set<string>([`/api/rpg/sessions/${encodeURIComponent(sessionId)}`]);
  if ([...domains].some((domain) => ['location', 'world', 'quests', 'journal', 'npcs'].includes(domain))) {
    paths.add('/api/reports');
  }
  return [...paths];
}

const TURN_FAILURE_MESSAGES: Record<string, string> = {
  dialogue_target_unresolved: 'Who are you speaking to?',
  stale_card: 'That was offered for an earlier moment; things have moved on since.',
  target_not_found: 'There is no one or nothing by that name here.',
  insufficient_funds: 'You cannot afford that.',
  campaign_launch_blocked: 'This campaign is not ready to play yet.',
};

/** What the player reads when the turn is refused: the game's own question or reason, never a bare status code. */
export async function turnFailureMessage(response: Response): Promise<string> {
  let detail: Record<string, unknown> = {};
  try {
    const body = (await response.json()) as Record<string, unknown> | null;
    const raw = body && typeof body === 'object' ? body.detail : undefined;
    if (raw && typeof raw === 'object') detail = raw as Record<string, unknown>;
    else if (typeof raw === 'string' && raw.trim()) return raw.trim();
  } catch {
    // Not JSON: fall through to the status.
  }
  for (const key of ['clarification', 'message'] as const) {
    const value = detail[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  const code = typeof detail.error === 'string' ? detail.error : '';
  if (code) return TURN_FAILURE_MESSAGES[code] ?? `The turn could not be resolved: ${code.replaceAll('_', ' ')}.`;
  return `Turn failed (${response.status}).`;
}

/** Returns a function that removes it. `fetchImpl` replaces the rest of the pipeline (tests). */
export function installRpgTurnUiFetchInterceptor(fetchImpl?: typeof fetch): () => void {
  if (removeTurnMiddleware || typeof globalThis.fetch !== 'function') return () => undefined;

  const remove = registerFetchMiddleware('rpg-turn-ui', async (input, init, next) => {
    const originalFetch = fetchImpl ?? next;
    const requestUrl = new URL(requestUrlString(input), globalThis.location?.origin || 'http://localhost');
    // A command, an undo or a return to a save point, and coming back after time away are all turns (rewind.md).
    const turnMatch = requestUrl.pathname.match(/^\/api\/rpg\/sessions\/([^/]+)\/(turn|rewind|resume)$/);
    const sessionMatch = requestUrl.pathname.match(/^\/api\/rpg\/sessions\/([^/]+)$/);
    const method = String(init?.method || (isRequest(input) ? input.method : 'GET')).toUpperCase();

    if (turnMatch && method === 'POST') {
      const sessionId = decodeURIComponent(turnMatch[1]);
      const submissionId = createRpgSubmissionId();
      const requestStartedMs = nowRpgClientMs();
      const command = turnKindCommand(turnMatch[2], init?.body);
      const headers = new Headers(isRequest(input) ? input.headers : undefined);
      new Headers(init?.headers).forEach((value, key) => headers.set(key, value));
      headers.set('X-Omnix-Rpg-Submission-Id', submissionId);
      headers.set('X-Omnix-Rpg-Client-Started', new Date().toISOString());
      // Followed on its stream, the turn answers at its commit and its narration comes after (RQ-6.2).
      const streamed = typeof globalThis.EventSource === 'function';
      if (streamed) headers.set('X-Omnix-Rpg-Turn-Stream', '1');
      // How much the storyteller writes, the player's setting: it tells the turn, never decides it.
      headers.set('X-Omnix-Rpg-Narration-Style', rpgNarrationStyle());
      // The player rolls the hero's dice (dice.md): a turn that rolls is shown first. A card already rolled is not.
      if (turnMatch[2] === 'turn' && rpgClickToRoll()) headers.set('X-Omnix-Rpg-Roll-First', '1');
      beginRpgTurnDiagnostics(sessionId, submissionId, requestStartedMs);
      beginRpgTurnUiSubmission({ sessionId, submissionId, command });
      const draftPolling = { active: !streamed };
      if (!streamed) void pollTurnDraft(originalFetch, sessionId, submissionId, draftPolling);
      try {
        const response = await originalFetch(input, { ...init, headers }).finally(() => {
          draftPolling.active = false;
        });
        const headersReceivedMs = nowRpgClientMs();
        if (!response.ok) {
          if (response.status === 404 || response.status === 405) {
            discardRpgTurnUiSubmission(sessionId, submissionId);
          } else if (response.status < 500 && response.status !== 408) {
            failRpgTurnUiSubmission(sessionId, submissionId, await turnFailureMessage(response.clone()));
          } else {
            // The gateway failed, perhaps after the turn was saved: the campaign is read again to see.
            forgetRpgSessionRead(sessionId);
            failRpgTurnUiSubmission(sessionId, submissionId,
              `${await turnFailureMessage(response.clone())} ${OUTCOME_UNKNOWN}`, 'unknown');
          }
          return response;
        }
        const parsed = await parseTurnResponse(response.clone(), {
          requestStartedMs,
          headersReceivedMs,
        });
        if (parsed.payload.contract_version !== 'rpg_turn_response_v2') {
          discardRpgTurnUiSubmission(sessionId, submissionId);
          return response;
        }
        const changedDomains = completeRpgTurnUiSubmission({
          sessionId,
          submissionId,
          payload: parsed.payload,
          responseHeaders: response.headers,
          milestones: parsed.milestones,
        });
        for (const path of refreshPathsForChangedDomains(sessionId, changedDomains)) {
          sessionResponseCache.delete(path);
        }
        const streamPath = parsed.payload.narration?.status === 'pending' ? parsed.payload.narration.stream_path : '';
        if (streamPath) {
          followTurnNarration(sessionId, submissionId, parsed.payload.interaction_id || parsed.payload.turn_id || submissionId, streamPath);
        }
        return response;
      } catch (error) {
        forgetRpgSessionRead(sessionId);
        failRpgTurnUiSubmission(sessionId, submissionId, OUTCOME_UNKNOWN, 'unknown');
        throw error;
      }
    }

    if (sessionMatch && method === 'GET') {
      const cached = sessionResponseCache.get(requestUrl.pathname);
      if (cached) return restoreResponse(cached);
      const response = await originalFetch(input, init);
      if (response.ok) void cacheSessionResponse(requestUrl.pathname, response.clone());
      return response;
    }

    // Any other change to a campaign (a pack action, a grid move, a save point) leaves its cached read behind.
    const changedSession = method !== 'GET' ? requestUrl.pathname.match(/^\/api\/rpg\/sessions\/([^/]+)\//) : null;
    if (changedSession) {
      const response = await originalFetch(input, init);
      sessionResponseCache.delete(`/api/rpg/sessions/${changedSession[1]}`);
      return response;
    }
    if (method !== 'GET' && /^\/api\/rpg\/map-instances\/[^/]+\/tactical\//.test(requestUrl.pathname)) {
      const response = await originalFetch(input, init);
      sessionResponseCache.clear(); // a grid turn names its map, not its campaign
      return response;
    }

    return originalFetch(input, init);
  });
  removeTurnMiddleware = remove;
  return () => {
    remove();
    if (removeTurnMiddleware === remove) removeTurnMiddleware = null;
  };
}

export function resetRpgTurnUiStoreForTests(): void {
  entriesBySession.clear();
  sessionResponseCache.clear();
  listeners.clear();
  resetRpgTurnDiagnosticsForTests();
  resetRpgTurnOffersForTests();
  removeTurnMiddleware?.();
  removeTurnMiddleware = null;
}

function withBaseIdentity(message: RpgStoryMessagePreview, index: number): RpgStoryMessagePreview {
  return message.id ? message : { ...message, id: `base:${index}` };
}

function removeLatestBaseTurns(
  messages: RpgStoryMessagePreview[],
  completedTurnCount: number,
): RpgStoryMessagePreview[] {
  if (completedTurnCount <= 0) return messages;
  const groups: RpgStoryMessagePreview[][] = [];
  for (const message of messages) {
    if (message.tone === 'player' || !groups.length) groups.push([message]);
    else groups[groups.length - 1].push(message);
  }
  return groups.slice(0, Math.max(0, groups.length - completedTurnCount)).flat();
}

/** The player's line for a turn: what they typed, what they asked to undo, or none when they come back. */
function turnKindCommand(kind: string, body: BodyInit | null | undefined): string {
  if (kind === 'resume') return '';
  if (kind === 'rewind') {
    const savePoint = typeof body === 'string' ? bodyRecord(body).save_point : undefined;
    return typeof savePoint === 'string' && savePoint.trim() ? `Return to “${savePoint.trim()}”` : 'Undo my last turn';
  }
  return commandFromBody(body);
}

function bodyRecord(body: string): Record<string, unknown> {
  try {
    const payload = JSON.parse(body) as unknown;
    return payload && typeof payload === 'object' ? payload as Record<string, unknown> : {};
  } catch {
    return {};
  }
}

function commandFromBody(body: BodyInit | null | undefined): string {
  if (typeof body !== 'string') return 'Continue the adventure.';
  try {
    const payload = JSON.parse(body) as Record<string, unknown>;
    for (const key of ['command', 'player_input', 'text', 'message']) {
      const value = payload[key];
      if (typeof value === 'string' && value.trim()) return value.trim();
    }
  } catch {
    // Non-JSON bodies are passed through without affecting the request.
  }
  return 'Continue the adventure.';
}

/** The turn's narration on its stream: the draft as it is written, then the narration it ends with (RQ-6.2). */
function followTurnNarration(sessionId: string, submissionId: string, interactionId: string, streamPath: string): void {
  const source = new globalThis.EventSource(streamPath);
  const close = () => source.close();
  let drops = 0;
  source.addEventListener('narration.delta', (event) => {
    drops = 0;
    const text = (JSON.parse((event as MessageEvent<string>).data) as { text?: unknown }).text;
    if (typeof text === 'string') draftRpgTurnUiSubmission(sessionId, submissionId, text);
  });
  source.addEventListener('narration.final', (event) => {
    const data = JSON.parse((event as MessageEvent<string>).data) as { visible_response?: RpgVisibleResponseV2 };
    finishRpgTurnNarration(sessionId, submissionId, rpgNarrationEntries(sessionId, submissionId, interactionId, data.visible_response || {}));
    close();
  });
  source.addEventListener('error', (event) => {
    const raw = (event as MessageEvent<string>).data;
    if (typeof raw === 'string' && raw) {
      // The turn stands; only its narration failed. Reading the campaign later shows what it holds.
      const { error, message } = JSON.parse(raw) as { error?: unknown; message?: unknown };
      // A gateway started again since no longer holds the stream: what came before it is cut short.
      if (error === 'turn_stream_not_found') finishRpgTurnNarration(sessionId, submissionId, [], STREAM_LOST, true);
      else finishRpgTurnNarration(sessionId, submissionId, [], typeof message === 'string' ? message : STORYTELLER_SILENT);
    } else {
      // A dropped connection: the browser takes the stream up again after the last event it had. When it cannot, the
      // line must not stand as still being written.
      drops += 1;
      if (source.readyState === STREAM_CONNECTING && drops < MAX_STREAM_DROPS) return;
      finishRpgTurnNarration(sessionId, submissionId, [], STREAM_LOST, true);
    }
    close();
  });
}

const STREAM_CONNECTING = 0;  // EventSource.CONNECTING
const MAX_STREAM_DROPS = 10;
const STREAM_LOST = 'The connection was lost while the storyteller was writing. The turn stands; reload the page to read the rest of it.';
const STORYTELLER_SILENT = 'The storyteller could not narrate this turn; what happened is in the outcome above.';

/** The turn's pending narration replaced by what the stream ended with. */
export function finishRpgTurnNarration(
  sessionId: string,
  submissionId: string,
  narration: RpgTurnUiEntry[],
  failure?: string,
  /** What was written so far is only a part of it, so the failure is said under it. */
  cutShort = false,
): void {
  const current = getRpgTurnUiEntries(sessionId);
  const at = current.findIndex((entry) => entry.submissionId === submissionId && entry.status === 'pending' && entry.tone !== 'player');
  if (at < 0) return;
  // A failed narration keeps the game's plain account when one stood in for it.
  const standIn = current[at].text !== STORYTELLER_WRITING ? current[at].text : '';
  const replacement = narration.length
    ? narration
    : [{ ...current[at], status: 'complete' as const, text: standIn || failure || STORYTELLER_SILENT },
      ...(cutShort && standIn && failure ? [{
        ...current[at], id: `${current[at].id}:cut-short`, status: 'complete' as const, speaker: 'Omnix', text: failure,
        messageKind: 'storyteller_unavailable',
      }] : [])];
  setSessionEntries(sessionId, [...current.slice(0, at), ...replacement, ...current.slice(at + 1)]);
}

/**
 * A turn the store holds, told in the words of another take of it: its narration and its people's lines give way,
 * the player's line, the dice and the outcome stay. A turn it does not hold is read with the campaign.
 */
export function showRpgTurnTelling(sessionId: string, interactionId: string, visible: RpgVisibleResponseV2): void {
  const current = getRpgTurnUiEntries(sessionId);
  const told = (entry: RpgTurnUiEntry) => entry.interactionId === interactionId && (entry.id === `${interactionId}:narration`
    || entry.id === `${interactionId}:response` || entry.id.startsWith(`${interactionId}:message:`));
  const at = current.findIndex(told);
  if (at < 0) return;
  const telling = rpgNarrationEntries(sessionId, current[at].submissionId, interactionId, visible);
  if (!telling.length) return;
  setSessionEntries(sessionId, [...current.slice(0, at), ...telling, ...current.slice(at).filter((entry) => !told(entry))]);
}

/** A turn taken off the grid, the map or the pack tells no story of its own here; what it said of the hero's character
 * is still theirs to read. It names no interaction, so the story the campaign keeps for that turn stays. */
export function showRpgTurnCharacter(sessionId: string, said: RpgTurnResponseV2['your_character'] | null): void {
  const submissionId = createRpgSubmissionId();
  const entries = said && sessionId ? rpgCharacterEntries({ id: submissionId, sessionId, submissionId }, said) : [];
  if (entries.length) setSessionEntries(sessionId, [...getRpgTurnUiEntries(sessionId), ...entries]);
}

const TURN_DRAFT_POLL_MS = 500;

/** Show the narration as the model writes it, until the turn's answer arrives (it replaces the draft). */
async function pollTurnDraft(
  fetchImpl: typeof fetch,
  sessionId: string,
  submissionId: string,
  polling: { active: boolean },
): Promise<void> {
  const url = `/api/rpg/sessions/${encodeURIComponent(sessionId)}/turn-draft?submission_id=${encodeURIComponent(submissionId)}`;
  while (polling.active) {
    await new Promise((resolve) => setTimeout(resolve, TURN_DRAFT_POLL_MS));
    if (!polling.active) return;
    try {
      const response = await fetchImpl(url);
      if (!response.ok) return;
      const draft = (await response.json()) as { text?: unknown; done?: unknown };
      if (!polling.active) return;
      if (typeof draft.text === 'string') draftRpgTurnUiSubmission(sessionId, submissionId, draft.text);
      if (draft.done === true) return;
    } catch {
      return; // A draft is a convenience: the turn's answer still arrives.
    }
  }
}

async function parseTurnResponse(
  response: Response,
  milestones: RpgTurnClientMilestones,
): Promise<{ payload: RpgTurnResponseV2; milestones: RpgTurnClientMilestones }> {
  try {
    const body = await response.text();
    const bodyReadMs = nowRpgClientMs();
    const payload = JSON.parse(body) as RpgTurnResponseV2;
    const jsonParsedMs = nowRpgClientMs();
    return { payload, milestones: { ...milestones, bodyReadMs, jsonParsedMs } };
  } catch {
    return { payload: {}, milestones: { ...milestones, bodyReadMs: nowRpgClientMs(), jsonParsedMs: nowRpgClientMs() } };
  }
}

function requestUrlString(input: RequestInfo | URL): string {
  if (typeof input === 'string') return input;
  if (input instanceof URL) return input.toString();
  return input.url;
}

function isRequest(input: RequestInfo | URL): input is Request {
  return typeof Request !== 'undefined' && input instanceof Request;
}

async function cacheSessionResponse(pathname: string, response: Response): Promise<void> {
  try {
    sessionResponseCache.set(pathname, {
      body: await response.text(),
      headers: [...response.headers.entries()],
      status: response.status,
      statusText: response.statusText,
    });
    while (sessionResponseCache.size > MAX_SESSION_CACHE_ENTRIES) {
      const oldest = sessionResponseCache.keys().next().value as string | undefined;
      if (!oldest) break;
      sessionResponseCache.delete(oldest);
    }
  } catch {
    // Cache misses fall through to the real refresh and never affect gameplay.
  }
}

function restoreResponse(cached: CachedResponse): Response {
  return new Response(cached.body, {
    status: cached.status,
    statusText: cached.statusText,
    headers: cached.headers,
  });
}

function setSessionEntries(sessionId: string, entries: RpgTurnUiEntry[]): void {
  entriesBySession.set(sessionId, entries.slice(-MAX_ENTRIES_PER_SESSION));
  for (const listener of listeners) listener();
}
