import { useEffect, useRef, useState } from 'react';
import { STORYTELLER_WRITING } from './rpgTurnEntries';
import type { RpgTurnUiEntry } from './rpgTurnEntries';
import type { RpgStoryMessagePreview } from './rpgUiTypes';

/** How long an outcome stays in the region, and how many it holds at once. */
const KEEP_MS = 8000;
const MAX_HELD = 3;

export interface RpgOutcome {
  /** The turn: one announcement each, however often the screen renders. */
  key: string;
  text: string;
}

type Line = RpgStoryMessagePreview & Partial<Pick<RpgTurnUiEntry, 'failure' | 'status' | 'submissionId'>>;

/**
 * What a screen reader is told about the turns in the log (play-screen-look.md, 7.2, Q-598): one text a turn, once
 * nothing of it is still being written, with everything the log shows of it: the dice, the story, what people said,
 * what changed and any notice; a roll waiting for the player; or why the turn was not taken. Sending says nothing:
 * the player knows what they sent. A turn the turn store never held (a journey on the map, a pack action) is told when
 * the campaign's read brings it, and only the newest: older lines coming back into view are not news.
 */
export function rpgTurnOutcomes(messages: readonly Line[]): RpgOutcome[] {
  const turns = new Map<string, Line[]>();
  let newestRead = '';
  for (const message of messages) {
    const key = message.interactionId || message.submissionId;
    if (!key) continue;
    if (!message.submissionId) newestRead = key;
    turns.set(key, [...(turns.get(key) ?? []), message]);
  }
  return [...turns].flatMap(([key, lines]) => {
    if (key !== newestRead && !lines.some((line) => line.submissionId)) return [];
    const told = lines.filter((line) => line.tone !== 'player');
    if (told.some((line) => line.status === 'pending' || line.status === 'optimistic')) return [];
    const text = told.map(spokenLine).filter(Boolean).join(' ');
    return text ? [{ key, text }] : [];
  });
}

function spokenLine(line: Line): string {
  const text = line.text.trim();
  if (!text || text === STORYTELLER_WRITING) return '';
  if (line.status === 'failed') return line.failure === 'unknown' ? text : `Your turn was not taken. ${text}`;
  if (line.messageKind === 'roll_offer') return `A roll is waiting: ${text}. Press Roll to make it.`;
  if (line.messageKind === 'dice') return `Dice: ${text}.`;
  if (line.messageKind === 'outcome') return `What changed: ${text}.`;
  return line.tone === 'npc' ? `${line.speaker}: ${text}` : text;
}

/**
 * The one announcer (Q-598, Q-617): a visually hidden status region. Each outcome is appended as its own node, in the
 * order it came, so two arriving together are both read; one already said is never said again, and the outcomes there
 * once the campaign is `loaded` are history, not news. A node leaves after a few seconds.
 */
export function RpgAnnouncer({ loaded = true, messages }: { loaded?: boolean; messages: readonly Line[] }) {
  const said = useRef<Set<string> | null>(null);
  const [held, setHeld] = useState<RpgOutcome[]>([]);
  const outcomes = rpgTurnOutcomes(messages);
  const signature = outcomes.map((outcome) => outcome.key).join('|');

  useEffect(() => {
    if (!loaded) return;
    if (!said.current) {
      said.current = new Set(outcomes.map((outcome) => outcome.key));
      return;
    }
    const fresh = outcomes.filter((outcome) => !said.current?.has(outcome.key));
    if (!fresh.length) return;
    for (const outcome of fresh) said.current.add(outcome.key);
    setHeld((current) => [...current, ...fresh].slice(-MAX_HELD));
  }, [loaded, signature]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!held.length) return undefined;
    const timer = window.setTimeout(() => setHeld((current) => current.slice(1)), KEEP_MS);
    return () => window.clearTimeout(timer);
  }, [held]);

  return (
    <div aria-live="polite" className="rpg-announcer visually-hidden" role="status">
      {held.map((outcome) => <p key={outcome.key}>{outcome.text}</p>)}
    </div>
  );
}
