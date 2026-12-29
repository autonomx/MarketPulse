import { useEffect, useRef, useState } from 'react';
import { discardRpgTurnUiSubmission, forgetRpgSessionRead, useRpgTurnUiEntries } from './rpgTurnUiStore';
import type { RpgStoryMessagePreview } from './rpgUiTypes';

/** When the campaign is read again after a turn got no answer: the gateway may still have been resolving it. */
const REREAD_AFTER_MS = [2000, 5000, 15_000, 30_000, 60_000];

/**
 * A turn whose answer was lost (play-screen-look.md, 7.2) may still be taken, now or a little later. The campaign is
 * read again until a new turn with the player's own words is in it; then that turn stands in the log in place of the
 * line that got no answer, and `onTaken` runs with those words. A turn is saved before its story is written, so the
 * reading goes on until the story is there.
 */
export function useRpgUnansweredTurn(
  sessionId: string, read: readonly RpgStoryMessagePreview[], reread: () => unknown, onTaken: (words: string) => void,
): void {
  const lost = useRpgTurnUiEntries(sessionId).filter((entry) => entry.failure === 'unknown' && entry.tone === 'player');
  // What the story held when each was lost: an older turn in the same words is not the answer.
  const known = useRef(new Map<string, Set<string | undefined>>());
  for (const { submissionId } of lost) {
    if (!known.current.has(submissionId)) known.current.set(submissionId, new Set(read.map((line) => line.interactionId)));
  }
  const found = new Map<string, RpgStoryMessagePreview>();
  for (const entry of lost) {
    const turn = read.find((line) => line.tone === 'player' && line.interactionId && sameTurn(entry.text, line.text)
      && !known.current.get(entry.submissionId)?.has(line.interactionId) && ![...found.values()].includes(line));
    if (turn) found.set(entry.submissionId, turn);
  }
  const [untold, setUntold] = useState<readonly string[]>([]);
  const waiting = [
    ...lost.map((entry) => entry.submissionId),
    ...read.filter((line) => line.storyToCome && untold.includes(line.interactionId ?? '')).map((line) => line.interactionId),
  ].join('|');
  const foundKey = [...found.keys()].join('|');
  const latest = useRef({ found, onTaken, reread });
  useEffect(() => { latest.current = { found, onTaken, reread }; });

  useEffect(() => {
    if (!foundKey) return;
    for (const [submissionId, turn] of latest.current.found) {
      discardRpgTurnUiSubmission(sessionId, submissionId);
      if (turn.storyToCome) setUntold((current) => [...current, turn.interactionId ?? '']);
      latest.current.onTaken(turn.text.trim());
    }
  }, [foundKey, sessionId]);

  useEffect(() => {
    if (!waiting) return undefined;
    const timers = REREAD_AFTER_MS.map((after) => window.setTimeout(() => {
      forgetRpgSessionRead(sessionId);
      void latest.current.reread();
    }, after));
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [sessionId, waiting]);
}

/** Whether a turn in the campaign is the one the player sent: an undo or a return is kept in the game's words for it. */
export function sameTurn(sent: string, taken: string): boolean {
  const savePoint = /^Return to “(.+)”$/.exec(sent.trim())?.[1];
  const words = sent.trim() === 'Undo my last turn' ? 'I undo my last turn.' : savePoint ? `I return to ${savePoint}.` : sent.trim();
  return taken.trim() === words;
}
