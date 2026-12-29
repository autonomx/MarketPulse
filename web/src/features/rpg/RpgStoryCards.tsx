import { useState } from 'react';
import { api } from './api/gateway';
import { firstArray, firstString, recordValue } from './rpgUiRecords';
import type { RpgSession } from './rpgUiTypes';
import './RpgStoryCards.css';

/** A record entry the hero saw happen: an act's ending, a move as its rumour, a crossing or a merge. */
export interface RpgStoryRecordEntry {
  kind: string;
  title?: string;
  told?: string;
}

/** A revealed story thread, as the player view projects it (docs/rpg/design/main-story.md, 4). */
export interface RpgStoryCard {
  id: string;
  main: boolean;
  status: string;
  title: string;
  link?: string;
  premise?: string;
  question?: string;
  force?: { name: string; word: string };
  record: RpgStoryRecordEntry[];
  choices: string[];
  ending?: string;
  /** A sequel's one-line offer, waiting for Begin or Decline. */
  offer?: string;
  /** A story the hero does not know is a story, which waits on a choice: nothing more of it is shown. */
  waiting: boolean;
  titleHistory: string[];
}

const CHOICE_LABELS: Record<string, string> = {
  retry: 'Retry',
  let_go: 'Let it go',
  begin: 'Begin the new story',
  decline: 'Decline',
};

// The turn's command is a fixed line naming the choice; the thread and the choice travel in ``story``.
const CHOICE_COMMANDS: Record<string, string> = {
  retry: 'Try that story again.',
  let_go: 'Let that story go.',
  begin: 'Begin the new story.',
  decline: 'Decline the new story.',
};

function recordEntry(row: unknown): RpgStoryRecordEntry[] {
  const entry = recordValue(row);
  const kind = firstString(entry?.kind);
  if (!entry || !kind) return [];
  if (kind === 'act' || kind === 'woven') {
    const ending = recordValue(entry.ending);
    return [{ kind, title: firstString(entry.title), told: firstString(ending?.told, ending?.title) }];
  }
  if (kind === 'move') return [{ kind, told: firstString(entry.rumour) }];
  if (kind === 'interruption') return [{ kind, title: firstString(entry.title), told: 'Interrupted by another story.' }];
  if (kind === 'crossing') return [{ kind, told: firstString(entry.through) ?? 'This story crossed another.' }];
  if (kind === 'merge') return [{ kind, told: 'Another story became part of this one.' }];
  if (kind === 'person') {
    const name = firstString(entry.name);
    const line = firstString(entry.line);
    return name && line ? [{ kind, title: name, told: line }] : [];
  }
  return [];
}

/** The player view's ``stories``: each revealed thread's card, the main thread first. */
export function buildStoryCards(session: RpgSession | undefined): RpgStoryCard[] {
  if (!session) return [];
  return firstArray((session as Record<string, unknown>).stories).flatMap((row) => {
    const card = recordValue(row);
    const id = firstString(card?.id);
    if (!card || !id) return [];
    const force = recordValue(card.force);
    const forceName = firstString(force?.name);
    const waiting = card.waiting === true;
    return [{
      id,
      main: card.main === true,
      status: firstString(card.status) ?? 'running',
      title: waiting ? 'A story waits on the Game Master' : firstString(card.title, card.link) ?? 'A story',
      link: firstString(card.link),
      premise: firstString(card.premise),
      question: firstString(card.question),
      force: forceName ? { name: forceName, word: firstString(force?.word) ?? '' } : undefined,
      record: firstArray(card.record).flatMap(recordEntry),
      choices: firstArray(card.choices).filter((choice): choice is string => typeof choice === 'string' && choice in CHOICE_LABELS),
      ending: firstString(card.ending),
      offer: firstString(card.offer),
      waiting,
      titleHistory: firstArray(card.title_history).filter((title): title is string => typeof title === 'string'),
    }];
  });
}

/** The quest cards' colours for where a story stands. */
const TONES: Record<string, string> = {
  resolved: 'done', lost: 'failed', merged: 'muted', faded: 'muted', stalled: 'waiting', waiting: 'waiting',
};

function statusLine(card: RpgStoryCard): string {
  switch (card.status) {
    case 'resolved': return 'Ended';
    case 'lost': return 'Lost';
    case 'merged': return 'Became part of another story';
    case 'faded': return 'Faded';
    case 'stalled':
    case 'waiting': return 'Waiting on the Game Master';
    default: return 'Under way';
  }
}

interface RpgStoryCardsProps {
  cards: RpgStoryCard[];
  /** After a choice was taken (a turn): the story as it left it. */
  onChanged?: () => void;
  sessionId?: string;
}

/** The Stories cards above the quest log: the threads the hero knows of, only as far as they know them. */
export function RpgStoryCards({ cards, onChanged, sessionId }: RpgStoryCardsProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (!cards.length) return null;

  const choose = async (card: RpgStoryCard, choice: string) => {
    if (!sessionId) return;
    setBusy(true);
    setError('');
    try {
      const { error: failed } = await api.POST('/api/rpg/sessions/{session_id}/turn', {
        params: { path: { session_id: sessionId } },
        body: { command: CHOICE_COMMANDS[choice], story: { thread_id: card.id, choice } },
      });
      if (failed) {
        setError('That story offers no such choice now.');
        return;
      }
      onChanged?.();
    } catch {
      setError('The choice could not be taken just now.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rpg-story-cards" aria-label="Stories">
      <h4 className="rpg-quest-section">Stories</h4>
      {error ? <p className="rpg-story-cards-error" role="alert">{error}</p> : null}
      {cards.map((card) => (
        <article className="rpg-thread-card rpg-quest-card" data-tone={TONES[card.status] ?? 'active'} key={card.id} aria-label={card.title}>
          <header className="rpg-quest-card-head">
            <h3>{card.title}</h3>
            <span className="rpg-quest-badges">
              {card.main ? <span className="rpg-quest-status">Main story</span> : null}
              <span className="rpg-quest-status" data-tone={TONES[card.status] ?? 'active'}>{statusLine(card)}</span>
            </span>
          </header>
          {card.titleHistory.length ? <small>Once known as {card.titleHistory.join(', ')}</small> : null}
          {card.link ? <p>{card.link}</p> : null}
          {card.premise ? <p>{card.premise}</p> : null}
          {card.question ? <p className="rpg-thread-card-question">{card.question}</p> : null}
          {card.force ? <p className="rpg-thread-card-force">{card.force.name}: {card.force.word}</p> : null}
          {card.ending ? <p className="rpg-thread-card-ending">{card.ending}</p> : null}
          {card.offer ? <p className="rpg-thread-card-offer">{card.offer}</p> : null}
          {card.record.length ? (
            <ol className="rpg-thread-card-record">
              {card.record.map((entry, index) => (
                <li key={`${entry.kind}-${index}`}>
                  {entry.title ? <strong>{entry.title}</strong> : null}
                  {entry.title && entry.told ? ': ' : null}
                  {entry.told}
                </li>
              ))}
            </ol>
          ) : null}
          {card.choices.length && sessionId ? (
            <div className="rpg-quest-actions">
              {card.choices.map((choice) => (
                <button className="rpg-quest-action" key={choice} type="button" disabled={busy} onClick={() => void choose(card, choice)}>
                  {CHOICE_LABELS[choice]}
                </button>
              ))}
            </div>
          ) : null}
        </article>
      ))}
    </section>
  );
}
