import type { RpgContestState } from './api/rpgTalkClient';
import './RpgGameTable.css';

/** The fair's contest in "Around you" (docs/rpg/design/leisure.md, section 5): what is held today, its fee, prizes and
 * hour, what the hero can do about it now and, once it is decided, its rounds. */
export function RpgContest({ contest, onCardAction }: {
  contest: RpgContestState;
  onCardAction?: (command: string, card: Record<string, unknown>) => void;
}) {
  const prizes = [contest.first_prize && `${contest.first_prize} to the winner`, contest.second_prize && `${contest.second_prize} to the second`]
    .filter(Boolean).join(', ');
  return (
    <section className="rpg-contest" aria-label={contest.name}>
      <p><strong>{contest.name}</strong><small> {[contest.festival, contest.place].filter(Boolean).join(', ')}</small></p>
      <p>{contest.said}{contest.fee ? ` To enter: ${contest.fee}.` : ''}{prizes ? ` Prizes: ${prizes}.` : ''}</p>
      {contest.actions.length ? (
        <div role="group" className="rpg-here-list" aria-label={`What you can do about ${contest.name}`}>
          {contest.actions.map((action) => (
            <button disabled={!onCardAction} key={action.label} onClick={() => onCardAction?.(action.command, action.card)} title={action.command} type="button">
              {action.label}
            </button>
          ))}
        </div>
      ) : null}
      {contest.rounds.length ? (
        <table aria-label={`The rounds of ${contest.name}`}>
          <thead><tr><th scope="col">Round</th><th scope="col">Won</th><th scope="col">Lost</th><th scope="col">Last throw</th></tr></thead>
          <tbody>
            {contest.rounds.flatMap((round) => round.bouts.map((bout) => (
              <tr key={`${round.name}:${bout.winner}`}>
                <th scope="row">{round.name}</th><td>{bout.winner}</td><td>{bout.loser}</td><td>{bout.score}</td>
              </tr>
            )))}
          </tbody>
        </table>
      ) : null}
    </section>
  );
}
