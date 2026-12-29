import { useState } from 'react';

import { rpgTalkClient, type RpgUndertakingMoveRequest } from './api/rpgTalkClient';
import { firstArray, recordValue, textOf } from './rpgUiRecords';
import type { RpgSession } from './rpgUiTypes';
import './RpgUndertakingCards.css';
import './RpgLifeStoryCards.css';

/** A move the hero could make now, as the server offered it, with what it costs. */
interface RpgLifeStoryCardMove {
  request: RpgUndertakingMoveRequest;
  label: string;
  cost: string;
}

/** A plan under way that is part of it, as far as the hero knows. */
interface RpgLifeStoryPlan {
  id: string;
  title: string;
  due: string;
  part: string;
  moves: RpgLifeStoryCardMove[];
}

/** A chapter to read, or one that has come and whose words aren't there yet. */
interface RpgLifeStoryChapter {
  n: number;
  title: string;
  text: string;
  writing: boolean;
}

/** The story of someone's life the hero has a part in (docs/rpg/design/life-stories.md, 2): its chapters so far, with no
 * objective and no count of steps. */
export interface RpgLifeStoryCard {
  id: string;
  who: string;
  name: string;
  state: 'open' | 'aside' | 'over';
  chapters: RpgLifeStoryChapter[];
  notes: string[];
  plans: RpgLifeStoryPlan[];
  moves: RpgLifeStoryCardMove[];
}

/** Whom the hero follows, and whose stories they could follow: what a person's card asks. */
export interface RpgLifeStoryFollowing {
  followed: string;
  canFollow: string[];
  /** What the hero could do beside any plan with each person who is here, by who they are. */
  personMoves: Record<string, RpgLifeStoryCardMove[]>;
  /** How it stands between a person and another the hero has come between, by who they are. */
  personNotes: Record<string, string[]>;
}

function moves(rows: unknown, undertakingId?: string): RpgLifeStoryCardMove[] {
  return firstArray(rows).flatMap((item) => {
    const move = recordValue(item);
    const name = textOf(move?.move);
    const label = textOf(move?.label);
    if (!move || !name || !label) return [];
    const request: RpgUndertakingMoveRequest = { move: name };
    if (undertakingId) request.undertaking_id = undertakingId;
    for (const key of ['target', 'step', 'choice', 'trouble_id', 'money'] as const) {
      const value = textOf(move[key]);
      if (value) request[key] = value;
    }
    return [{ request, label, cost: textOf(move.cost) }];
  });
}

/** The cards the server made; what the hero hasn't heard of never reaches the page. */
export function buildLifeStoryCards(session: RpgSession | undefined): RpgLifeStoryCard[] {
  const sent = recordValue((session as Record<string, unknown> | undefined)?.life_stories);
  return firstArray(sent?.stories).flatMap((row) => {
    const card = recordValue(row);
    const life = recordValue(card?.life);
    const id = textOf(card?.id);
    if (!card || !id) return [];
    const state = textOf(card.state);
    return [{
      id,
      who: textOf(life?.who),
      name: textOf(life?.name) || 'Someone',
      state: state === 'aside' || state === 'over' ? state : 'open',
      chapters: firstArray(card.chapters).flatMap((item) => {
        const chapter = recordValue(item);
        const told = textOf(chapter?.text);
        const writing = !told && chapter?.writing === true;
        if (!chapter || (!told && !writing)) return [];
        return [{ n: Number(chapter.n) || 0, title: writing ? '' : textOf(chapter.title), text: told, writing }];
      }),
      notes: firstArray(card.notes).map(textOf).filter(Boolean),
      plans: firstArray(card.plans).flatMap((item) => {
        const plan = recordValue(item);
        const planId = textOf(plan?.id);
        if (!plan || !planId) return [];
        return [{
          id: planId, title: textOf(plan.title), due: textOf(plan.due), part: textOf(plan.part),
          moves: moves(plan.moves, planId),
        }];
      }),
      moves: moves(card.moves),
    }];
  });
}

export function buildLifeStoryFollowing(session: RpgSession | undefined): RpgLifeStoryFollowing {
  const sent = recordValue((session as Record<string, unknown> | undefined)?.life_stories);
  const byPerson = recordValue((session as Record<string, unknown> | undefined)?.person_moves) ?? {};
  const notes = recordValue((session as Record<string, unknown> | undefined)?.person_notes) ?? {};
  return {
    followed: buildLifeStoryCards(session).find((card) => card.state === 'open')?.who ?? '',
    canFollow: firstArray(sent?.can_follow).map(textOf).filter(Boolean),
    personMoves: Object.fromEntries(Object.entries(byPerson).map(([who, rows]) => [who, moves(rows)])),
    personNotes: Object.fromEntries(Object.entries(notes).map(([who, rows]) => [who, firstArray(rows).map(textOf).filter(Boolean)])),
  };
}

const NOT_NOW = 'That cannot be done just now.';

/** One turn at a time from a set of buttons: why the last one was refused, if it was. */
function useTurns(onChanged?: () => void) {
  const [refused, setRefused] = useState('');
  const [busy, setBusy] = useState(false);
  const take = async (turn: () => Promise<string>) => {
    if (busy) return;
    setBusy(true);
    setRefused(await turn().catch(() => NOT_NOW));
    setBusy(false);
    onChanged?.();
  };
  return { busy, refused, take };
}

function Chapters({ card }: { card: RpgLifeStoryCard }) {
  return (
    <ol className="rpg-life-chapters">
      {card.chapters.map((chapter) => (
        <li key={chapter.n}>
          {chapter.title ? <h4>{chapter.title}</h4> : null}
          {chapter.writing ? <p className="rpg-undertaking-over">This chapter is being written.</p> : <p>{chapter.text}</p>}
        </li>
      ))}
    </ol>
  );
}

function Moves({ busy, label, moves: rows, onMove }: {
  busy: boolean; label: string; moves: RpgLifeStoryCardMove[]; onMove: (move: RpgLifeStoryCardMove) => void;
}) {
  if (!rows.length) return null;
  return (
    <ul aria-label={label} className="rpg-undertaking-moves">
      {rows.map((move, index) => (
        <li key={index}>
          <button disabled={busy} onClick={() => onMove(move)} type="button">{move.label}</button>
          {move.cost ? <small>{move.cost}</small> : null}
        </li>
      ))}
    </ul>
  );
}

function LifeStory({ card, onChanged, sessionId }: { card: RpgLifeStoryCard; onChanged?: () => void; sessionId?: string }) {
  const { busy, refused, take } = useTurns(onChanged);
  const act = (move: RpgLifeStoryCardMove) => {
    if (sessionId) void take(() => rpgTalkClient.undertakingMove(sessionId, move.request));
  };
  const choose = (move: 'follow' | 'stop') => {
    if (sessionId) void take(() => rpgTalkClient.lifeStory(sessionId, { move, npc_id: card.who }));
  };
  return (
    <article aria-label={card.name} className="rpg-quest-card" data-tone={card.state === 'open' ? 'active' : 'done'}>
      <header className="rpg-quest-card-head">
        <h3>{card.name}</h3>
        {card.state === 'aside' ? <span className="rpg-quest-status">Put aside</span> : null}
      </header>
      <Chapters card={card} />
      {card.notes.map((note) => <p className="rpg-undertaking-over" key={note}>{note}</p>)}
      {card.plans.map((plan) => (
        <div className="rpg-life-plan" key={plan.id}>
          <p><strong>{plan.title}</strong>{plan.due ? ` (${plan.due})` : ''}</p>
          {plan.part ? <p className="rpg-undertaking-over">{plan.part}</p> : null}
          {sessionId ? <Moves busy={busy} label={`What you could do: ${plan.title}`} moves={plan.moves} onMove={act} /> : null}
        </div>
      ))}
      {sessionId ? <Moves busy={busy} label="What you could do" moves={card.moves} onMove={act} /> : null}
      {sessionId && card.state !== 'over' ? (
        <button className="rpg-life-choice" disabled={busy} onClick={() => choose(card.state === 'open' ? 'stop' : 'follow')} type="button">
          {card.state === 'open' ? 'Stop following' : 'Follow'}
        </button>
      ) : null}
      {refused ? <p className="rpg-talk-refused" role="alert">{refused}</p> : null}
    </article>
  );
}

/** *Whose story you follow*, in the Quests tab: one open at a time, those put aside, and those that are over, folded. */
export function RpgLifeStoryCards({ cards, onChanged, sessionId }: {
  cards: RpgLifeStoryCard[]; onChanged?: () => void; sessionId?: string;
}) {
  if (!cards.length) return null;
  const over = cards.filter((card) => card.state === 'over');
  return (
    <section aria-label="Life stories" className="rpg-undertaking-cards">
      <h4 className="rpg-quest-section">Life stories</h4>
      {cards.filter((card) => card.state !== 'over').map((card) => (
        <LifeStory card={card} key={card.id} onChanged={onChanged} sessionId={sessionId} />
      ))}
      {over.length ? (
        <details className="rpg-life-over">
          <summary>Stories that have ended ({over.length})</summary>
          {over.map((card) => <LifeStory card={card} key={card.id} />)}
        </details>
      ) : null}
    </section>
  );
}

/** What the hero could do for a person, or between them and another, and how that stands, on that person's own card. */
export function RpgPersonMoves({ following, name, npcId, onChanged, sessionId }: {
  following?: RpgLifeStoryFollowing; name: string; npcId: string; onChanged?: () => void; sessionId?: string;
}) {
  const { busy, refused, take } = useTurns(onChanged);
  const rows = following?.personMoves[npcId] ?? [];
  const notes = following?.personNotes[npcId] ?? [];
  if (!sessionId || (!rows.length && !notes.length && !refused)) return null;
  return (
    <>
      {notes.map((note) => <p className="rpg-undertaking-over" key={note}>{note}</p>)}
      <Moves busy={busy} label={`What you could do with ${name}`} moves={rows}
        onMove={(move) => void take(() => rpgTalkClient.undertakingMove(sessionId, move.request))} />
      {refused ? <p className="rpg-talk-refused" role="alert">{refused}</p> : null}
    </>
  );
}

/** *Follow*, on a person's own card, for anyone whose story there is to follow. */
export function RpgFollowButton({ following, name, npcId, onChanged, sessionId }: {
  following?: RpgLifeStoryFollowing; name: string; npcId: string; onChanged?: () => void; sessionId?: string;
}) {
  const { busy, refused, take } = useTurns(onChanged);
  if (!following || !sessionId) return null;
  if (following.followed === npcId) {
    return <p className="rpg-lore-entry-talking">You follow the story of {name}. It is in your quests.</p>;
  }
  if (!following.canFollow.includes(npcId)) return null;
  return (
    <>
      <button className="rpg-lore-entry-talk" disabled={busy} type="button"
        onClick={() => void take(() => rpgTalkClient.lifeStory(sessionId, { move: 'follow', npc_id: npcId }))}>
        Follow the story of {name}
      </button>
      {refused ? <p className="rpg-talk-refused" role="alert">{refused}</p> : null}
    </>
  );
}
