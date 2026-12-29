import { useState } from 'react';
import type { FormEvent } from 'react';
import { api } from './api/gateway';
import type { components } from './api/generated';

type GameMasterDirection = components['schemas']['RpgGameMasterDirection'];

/** A direction still standing: the player may withdraw it, and the panel counts it on its tab. */
export const STANDING = new Set(['waiting', 'taken_up', 'could_not']);

// Where a direction stands, as the player reads it: never what the game master planned (Q-54).
function standsAs(direction: GameMasterDirection): string {
  switch (direction.status) {
    case 'waiting': return 'Waiting';
    case 'taken_up': return `Taken up on turn ${direction.taken_turn ?? '?'}; still standing`;
    case 'done': return `Done on turn ${direction.taken_turn ?? '?'}`;
    case 'could_not': return `Could not yet: ${direction.reason || 'nothing the game master may do now fits it'}`;
    case 'withdrawn': return 'Withdrawn';
    default: return direction.status;
  }
}

interface RpgGameMasterDirectionsProps {
  directions: GameMasterDirection[];
  /** After a direction was given or withdrawn (a turn): the panel and the story as it left them. */
  onChanged: () => void;
  sessionId: string;
}

/**
 * The player's directions for the game master (docs/rpg/design/game-master-directions.md): what they would like to
 * happen next, in their own words. Each stands until the game master fulfils it or the player withdraws it; the game
 * master answers one only through what it may already do.
 */
// The turn's command is a fixed line: the player's words go only in ``direction``, never in the turn's input, which
// the journal and later prompts keep (game-master-directions.md: the narrator never sees a direction).
const DIRECTION_COMMAND = 'A direction for the game master.';

export function RpgGameMasterDirections({ directions, onChanged, sessionId }: RpgGameMasterDirectionsProps) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const send = async (body: { command: string; direction: Record<string, string> }) => {
    setBusy(true);
    setError('');
    try {
      const { error: failed } = await api.POST('/api/rpg/sessions/{session_id}/turn', {
        params: { path: { session_id: sessionId } },
        body,
      });
      if (failed) {
        // A refusal says why ({detail: {error, detail}}): an empty one, or one no longer standing.
        const detail = (failed as { detail?: { detail?: unknown } | string }).detail;
        const why = typeof detail === 'string' ? detail : detail?.detail;
        setError(typeof why === 'string' && why ? why : 'The game master could not take that just now.');
        return false;
      }
      onChanged();
      return true;
    } catch {
      setError('The game master could not take that just now.');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const give = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const said = text.trim();
    if (!said) return;
    if (await send({ command: DIRECTION_COMMAND, direction: { text: said } })) setText('');
  };

  return (
    <section aria-labelledby="rpg-gm-directions-title" className="rpg-gm-card rpg-gm-directions">
      <form onSubmit={(event) => void give(event)}>
        <label htmlFor="rpg-gm-direction" id="rpg-gm-directions-title">Tell the game master what you want next</label>
        <textarea
          id="rpg-gm-direction"
          onChange={(event) => setText(event.target.value)}
          placeholder="Make the next scene a chase. I want to run into Mara again."
          rows={2}
          value={text}
        />
        <div className="rpg-gm-form-foot">
          <button disabled={busy || !text.trim()} type="submit">{busy ? 'Noting…' : 'Give direction'}</button>
        </div>
      </form>
      {error ? <p className="rpg-gm-error" role="alert">{error}</p> : null}
      {directions.length ? (
        <ul aria-label="Your directions" className="rpg-gm-direction-list">
          {directions.map((direction) => (
            <li data-status={direction.status} key={direction.id}>
              <p>{direction.text}</p>
              <small>{standsAs(direction)}</small>
              {STANDING.has(direction.status) ? (
                <button
                  disabled={busy}
                  onClick={() => void send({ command: 'Withdraw that direction.', direction: { withdraw: direction.id } })}
                  type="button"
                >
                  Withdraw
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
