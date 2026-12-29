import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { rpgGamesClient, type RpgGameHere, type RpgGamePerson, type RpgGameStake } from './api/rpgGamesClient';
import './RpgGameTable.css';

type OnCard = ((command: string, card: Record<string, unknown>) => void) | undefined;

const signed = (value: number) => (value < 0 ? `−${Math.abs(value)}` : `+${value}`);

function Stakes({ label, onCard, stakes }: { label: string; onCard: OnCard; stakes: RpgGameStake[] }) {
  return (
    <div role="group" className="rpg-here-list" aria-label={label}>
      {stakes.map((stake) => (
        <button disabled={!onCard} key={stake.label} onClick={() => onCard?.(stake.command, stake.card)} title={stake.command} type="button">
          {stake.label}
        </button>
      ))}
    </div>
  );
}

function Game({ game, name, onCard }: { game: RpgGameHere; name: string; onCard: OnCard }) {
  return (
    <li>
      <p>
        <strong>{game.name}</strong>
        <span> {game.kind}</span>
        {game.lead ? <span title={game.lead_why}>, {signed(game.lead)} on your throws<small> ({game.lead_why})</small></span> : null}
      </p>
      <Stakes label={`Play ${game.name} with ${name} for`} onCard={onCard} stakes={game.stakes} />
      {game.cheats.length ? (
        <details className="rpg-game-cheat">
          <summary>Cheat</summary>
          <p>It wins the game if it comes off. If {name} or anybody else notices, it is an offence, and they won’t play with you for a month.</p>
          <Stakes label={`Cheat ${name} at ${game.name} for`} onCard={onCard} stakes={game.cheats} />
        </details>
      ) : null}
    </li>
  );
}

function Table({ onCard, person }: { onCard: OnCard; person: RpgGamePerson }) {
  if (person.why_not) return <p>{person.why_not}</p>;
  return (
    <>
      <p>{person.most ? `For ${person.most} at most${person.most_why ? `: ${person.most_why}` : '.'}`
        : `For nothing only${person.most_why ? `: ${person.most_why}` : '.'}`}</p>
      <ul>{person.games.map((game) => <Game game={game} key={game.game_id} name={person.name} onCard={onCard} />)}</ul>
    </>
  );
}

/** "Ask for a game" on a person here (docs/rpg/design/leisure.md, section 5): the games, the stake and the most it may
 * be, with cheating apart. Read only once it is opened; every button plays the card the game made, unchanged. */
export function RpgGameTable({ onCardAction, person, sessionId }: {
  onCardAction?: OnCard;
  person: { id: string; name: string };
  sessionId: string;
}) {
  const [open, setOpen] = useState(false);
  const query = useQuery({
    enabled: open && Boolean(sessionId),
    queryKey: ['feature', 'rpg', 'games', sessionId],
    queryFn: () => rpgGamesClient.page(sessionId),
    staleTime: 0,
  });
  const row = query.data?.people.find((one) => one.npc_id === person.id);
  // a card of an earlier turn is refused: none is played while the page is being read again
  const onCard = query.isFetching ? undefined : onCardAction;
  return (
    <details className="rpg-here-memory rpg-game-table" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>Ask {person.name} for a game</summary>
      {query.isError ? <p role="alert">The games could not be read just now.</p>
        : row ? <Table onCard={onCard} person={row} />
          : <p>{query.data ? `${person.name} is not here just now.` : 'Reading the games…'}</p>}
    </details>
  );
}
