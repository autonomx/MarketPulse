import { useQuery } from '@tanstack/react-query';
import {
  rpgTradesClient, type RpgTradeAction, type RpgTradeGround, type RpgTradeHeld, type RpgTradeKnownOf, type RpgTradeLesson, type RpgTradeMake,
} from './api/rpgTradesClient';
import './RpgTradesTab.css';

interface RpgTradesTabProps {
  /** Plays a card of the page as the game made it; absent while a turn is under way. */
  onCardAction?: (command: string, card: Record<string, unknown>) => void;
  selectedSessionId?: string | null;
}

type OnCard = RpgTradesTabProps['onCardAction'];

const HOURS = (hours: number) => `${Number.isInteger(hours) ? hours : hours.toFixed(1)} hour${hours === 1 ? '' : 's'}`;

function ActionButton({ about, action, onCard }: { about?: string; action: RpgTradeAction; onCard: OnCard }) {
  return (
    <button aria-label={about ? `${action.label}: ${about}` : undefined} className="rpg-secondary-button" disabled={!onCard || Boolean(action.why_not)}
      onClick={() => onCard?.(action.command, action.card)} type="button">
      {action.label}
    </button>
  );
}

function Held({ onCard, trade }: { onCard: OnCard; trade: RpgTradeHeld }) {
  return (
    <li aria-label={trade.word}>
      <header>
        <strong>{trade.word}</strong>
        <span>{trade.level_word}, {trade.practice} practice</span>
        <ActionButton about={trade.word} action={trade.leave} onCard={onCard} />
      </header>
      <p>{trade.next_step}</p>
      {trade.last_learned && trade.level !== 'master' ? <p>You have learned the last of it.</p> : null}
      {trade.masterpiece ? <p>Your masterpiece: {trade.masterpiece}.</p> : null}
      {trade.closed ? <p className="rpg-trades-warning">{trade.closed}</p> : null}
      {trade.ways.length ? (
        <>
          <p>The last of the trade can be learned from:</p>
          <ul className="rpg-trades-ways">
            {trade.ways.map((way) => (
              <li key={way.text}>
                <span>{way.text}</span>
                {way.action ? <ActionButton action={way.action} onCard={onCard} /> : null}
                {way.action?.why_not ? <small>{way.action.why_not}</small> : null}
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </li>
  );
}

function Make({ onCard, row }: { onCard: OnCard; row: RpgTradeMake }) {
  const where = row.at_own ? `at your own ${row.station}` : `at a ${row.station}`;
  const rent = row.rent ? `, rent ${row.rent}` : '';
  const known = row.rent === null && row.stations.length ? ` (you know one in ${row.stations.join(', ')})` : '';
  return (
    <li aria-label={row.name} className={`rpg-item-rarity-${row.rarity}`}>
      <header>
        <strong>{row.amount}</strong>
        <span>{row.rarity}, {row.trade_word}</span>
        <ActionButton about={row.name} action={row.make} onCard={onCard} />
      </header>
      <p>{HOURS(row.hours)} {where}{rent}{known}</p>
      <p>{row.inputs.map((input) => `${input.name} ${input.have} of ${input.need}`).join(', ')}</p>
      <p>Of a hundred tries: {row.odds.rougher} rougher, {row.odds.as_meant} as meant, {row.odds.finer} {row.shots ? 'with less' : 'finer'}</p>
      {row.note ? <p>{row.note}</p> : null}
      {row.specials.length ? (
        <ul aria-label={`Special materials for ${row.name}`}>
          {row.specials.map((special) => (
            <li key={special.name}>
              {special.name}: {special.gives} <ActionButton about={`${row.name}, with ${special.name}`} action={special.use} onCard={onCard} />
              {special.use.why_not ? <small>{special.use.why_not}</small> : null}
            </li>
          ))}
        </ul>
      ) : null}
      {row.make.why_not ? <small>{row.make.why_not}</small> : null}
    </li>
  );
}

function Lesson({ onCard, row }: { onCard: OnCard; row: RpgTradeLesson }) {
  return (
    <li>
      <header>
        <strong>{row.what}</strong>
        <span>{row.who}, {HOURS(row.hours)}, {row.price || 'for nothing'}</span>
        <ActionButton about={`${row.what}, from ${row.who}`} action={row.take} onCard={onCard} />
      </header>
      {row.take.why_not ? <small>{row.take.why_not}</small> : null}
    </li>
  );
}

function Ground({ onCard, row }: { onCard: OnCard; row: RpgTradeGround }) {
  return (
    <li>
      <header>
        <strong>{row.name}</strong>
        <span>{row.units} here, room for {row.room}</span>
        <ActionButton about={row.name} action={row.take} onCard={onCard} />
      </header>
      {row.take.why_not ? <small>{row.take.why_not}</small> : null}
    </li>
  );
}

function KnownOf({ row }: { row: RpgTradeKnownOf }) {
  return (
    <li>
      <strong>{row.name}</strong> <span>{row.rarity}, {row.trade_word}; asks for one who is {row.level_word}</span>
      <p>{row.sources.length ? `Its pattern: ${row.sources.join('; ')}.` : 'You know of nowhere to learn its pattern.'}</p>
    </li>
  );
}

/** What the hero can make, learn and be taught, as far as they know (docs/rpg/design/professions.md, section 10.3).
 *  Every button plays the card the game put on its row, unchanged; a card of an earlier turn is refused and the page is
 *  read again. */
export function RpgTradesTab({ onCardAction, selectedSessionId }: RpgTradesTabProps) {
  const query = useQuery({
    enabled: Boolean(selectedSessionId),
    queryKey: ['feature', 'rpg', 'trades', selectedSessionId],
    queryFn: () => rpgTradesClient.page(selectedSessionId ?? ''),
    staleTime: 0,
  });
  if (!selectedSessionId) return <p>Start or open a campaign to see your trades.</p>;
  if (query.isError) return <p role="alert">Your trades could not be read just now.</p>;
  if (!query.data) return <p>Reading your trades…</p>;
  const page = query.data;
  const onCard = query.isFetching ? undefined : onCardAction;
  return (
    <div className="rpg-trades">
      <p>{page.hours_left > 0 ? `You have ${HOURS(page.hours_left)} of work left in you today.` : 'You have no work left in you today.'}</p>
      <section aria-label="Your trades">
        <h4>Your trades</h4>
        {page.trades.length ? <ul>{page.trades.map((trade) => <Held key={trade.trade} onCard={onCard} trade={trade} />)}</ul>
          : <p>You have no trade yet. Making a plain thing, or a lesson, begins one; you can have three.</p>}
      </section>
      {page.lessons.length ? (
        <section aria-label="Taught here">
          <h4>Taught here</h4>
          <ul>{page.lessons.map((row) => <Lesson key={`${row.npc_id}:${row.what}`} onCard={onCard} row={row} />)}</ul>
        </section>
      ) : null}
      {page.ground.length ? (
        <section aria-label="What this ground gives">
          <h4>What this ground gives</h4>
          <ul>{page.ground.map((row) => <Ground key={row.good} onCard={onCard} row={row} />)}</ul>
        </section>
      ) : null}
      <section aria-label="What you can make">
        <h4>What you can make</h4>
        {page.makes.length ? <ul>{page.makes.map((row) => <Make key={row.definition_id} onCard={onCard} row={row} />)}</ul>
          : <p>You know of nothing yet that you could make.</p>}
      </section>
      {page.known_of.length ? (
        <section aria-label="What you know of">
          <h4>What you know of, and not how it is made</h4>
          <ul>{page.known_of.map((row) => <KnownOf key={row.definition_id} row={row} />)}</ul>
        </section>
      ) : null}
    </div>
  );
}
