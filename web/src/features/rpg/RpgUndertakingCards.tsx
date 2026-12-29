import { useState } from 'react';

import { rpgTalkClient, type RpgUndertakingMoveRequest } from './api/rpgTalkClient';
import { firstArray, firstString, recordValue } from './rpgUiRecords';
import type { RpgSession } from './rpgUiTypes';
import './RpgUndertakingCards.css';

/** One thing the hero learned of what someone is up to, and how it stands. */
export interface RpgUndertakingFact {
  fact: string;
  text: string;
  from: string;
  state: 'heard' | 'confirmed' | 'contradicted';
}

/** A move the hero can make on it now, with what it costs or risks as far as the hero can tell (section 9). */
export interface RpgUndertakingMove {
  move: string;
  label: string;
  cost?: string;
  target?: string;
  step?: string;
  choice?: string;
}

/** What the world's people are up to, as far as the hero knows (docs/rpg/design/undertakings.md, 8 to 12). */
export interface RpgUndertakingCard {
  id: string;
  title: string;
  facts: RpgUndertakingFact[];
  due: string;
  over?: { result: string; why: string };
  /** The hero's part in it, in the game's words. */
  part?: string;
  /** That one of them has been asking about the hero: the sign before anything lands (section 10). */
  signs: string[];
  moves: RpgUndertakingMove[];
}

const STATE_WORDS: Record<string, string> = { confirmed: 'confirmed', contradicted: 'doubtful' };

/** The cards the server made of what the hero knows; nothing else of anyone's plans ever reaches the page. */
export function buildUndertakingCards(session: RpgSession | undefined): RpgUndertakingCard[] {
  if (!session) return [];
  return firstArray((session as Record<string, unknown>).undertakings).flatMap((row) => {
    const card = recordValue(row);
    const id = firstString(card?.id);
    if (!card || !id) return [];
    const over = recordValue(card.over);
    const result = firstString(over?.result);
    return [{
      id,
      title: firstString(card.title) ?? 'Something someone is up to',
      due: firstString(card.due) ?? '',
      facts: firstArray(card.facts).flatMap((item) => {
        const fact = recordValue(item);
        const text = firstString(fact?.text);
        if (!fact || !text) return [];
        const state = firstString(fact.state);
        return [{
          fact: firstString(fact.fact) ?? '',
          text,
          from: firstString(fact.from) ?? '',
          state: state === 'confirmed' || state === 'contradicted' ? state : 'heard',
        }];
      }),
      ...(result ? { over: { result, why: firstString(over?.why) ?? '' } } : {}),
      ...(firstString(card.part) ? { part: firstString(card.part) } : {}),
      signs: firstArray(card.signs).map((sign) => firstString(sign)).filter(Boolean) as string[],
      moves: firstArray(card.moves).flatMap((item) => {
        const move = recordValue(item);
        const name = firstString(move?.move);
        const label = firstString(move?.label);
        if (!move || !name || !label) return [];
        return [{
          move: name, label, cost: firstString(move.cost), target: firstString(move.target),
          step: firstString(move.step), choice: firstString(move.choice),
        }];
      }),
    }];
  });
}

/** *What people are up to*, in the Quests tab: not quests, with no objective; what the hero knows and from whom, and
 * the moves they can make on it, each a turn. */
export function RpgUndertakingCards({ cards, onChanged, sessionId }: {
  cards: RpgUndertakingCard[];
  onChanged?: () => void;
  sessionId?: string;
}) {
  const [refused, setRefused] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  if (!cards.length) return null;
  const make = async (card: RpgUndertakingCard, move: RpgUndertakingMove) => {
    if (!sessionId || busy) return;
    setBusy(true);
    const request: RpgUndertakingMoveRequest = {
      move: move.move, undertaking_id: card.id, target: move.target, step: move.step, choice: move.choice,
    };
    const why = await rpgTalkClient.undertakingMove(sessionId, request).catch(() => 'That cannot be done just now.');
    setRefused((old) => ({ ...old, [card.id]: why }));
    setBusy(false);
    onChanged?.();
  };
  return (
    <section aria-label="What people are up to" className="rpg-undertaking-cards">
      <h4 className="rpg-quest-section">What people are up to</h4>
      {cards.map((card) => (
        <article aria-label={card.title} className="rpg-quest-card" data-tone={card.over ? 'done' : 'active'} key={card.id}>
          <header className="rpg-quest-card-head">
            <h3>{card.title}</h3>
            {card.due ? <span className="rpg-quest-status">{card.due}</span> : null}
          </header>
          {card.part ? <p className="rpg-undertaking-over">{card.part}</p> : null}
          <ul className="rpg-undertaking-facts">
            {card.facts.map((fact, index) => (
              <li data-state={fact.state} key={`${fact.fact}:${index}`}>
                <strong>{fact.fact.charAt(0).toUpperCase() + fact.fact.slice(1)}:</strong> {fact.text}
                <small> ({fact.from}{STATE_WORDS[fact.state] ? `, ${STATE_WORDS[fact.state]}` : ''})</small>
              </li>
            ))}
          </ul>
          {card.signs.map((sign) => <p className="rpg-undertaking-over" key={sign}><em>{sign}</em></p>)}
          {card.over ? <p className="rpg-undertaking-over">{card.over.result}{card.over.why ? ` ${card.over.why}` : ''}</p> : null}
          {card.moves.length && sessionId ? (
            <ul aria-label="What you could do" className="rpg-undertaking-moves">
              {card.moves.map((move, index) => (
                <li key={index}>
                  <button disabled={busy} onClick={() => void make(card, move)} type="button">{move.label}</button>
                  {move.cost ? <small>{move.cost}</small> : null}
                </li>
              ))}
            </ul>
          ) : null}
          {refused[card.id] ? <p className="rpg-talk-refused" role="alert">{refused[card.id]}</p> : null}
        </article>
      ))}
    </section>
  );
}
