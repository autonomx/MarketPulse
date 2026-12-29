import { useState } from 'react';
import { RPG_NARRATION_STYLES, rpgNarrationStyle, type RpgNarrationStyle } from './rpgNarrationStyle';
import { useRpgTakes } from './useRpgTakes';
import './RpgTakes.css';

interface RpgTakesProps {
  sessionId: string;
  /** The turn's interaction id: the story's latest turn, its narration finished. */
  turnId: string;
}

/**
 * Under the latest turn's narration: tell it again in other words, at any narration style, and keep the telling that
 * reads best. What happened, the rolls and the numbers never change. A turn whose words are part of the record (a
 * person's line, the game's own line) shows nothing.
 */
export function RpgTakes({ sessionId, turnId }: RpgTakesProps) {
  const { takes, writing, message, ask, choose } = useRpgTakes(sessionId, turnId);
  const [style, setStyle] = useState<RpgNarrationStyle>(rpgNarrationStyle);
  if (!takes?.takes.length) return null;
  const ready = takes.takes.filter((row) => row.status === 'ready');
  const current = rpgNarrationStyle();
  const styles = [...RPG_NARRATION_STYLES].sort((a, b) => Number(b.value === current) - Number(a.value === current));
  return (
    <div className="rpg-takes" role="group" aria-label="Tellings of this turn">
      {ready.length > 1 ? (
        <span className="rpg-takes-chooser">
          {ready.map((row, index) => (
            <button key={row.take} type="button" aria-pressed={row.take === takes.chosen} disabled={writing}
              aria-label={`Telling ${index + 1}`} onClick={() => choose(row.take)}>{index + 1}</button>
          ))}
        </span>
      ) : null}
      {takes.can_ask || writing ? (
        <>
          <button type="button" className="rpg-takes-ask" disabled={writing} onClick={() => ask(style)}
            title="The same moment in other words: nothing that happened changes">
            {writing ? 'Telling it again…' : 'Another take'}
          </button>
          <select aria-label="How much the new take says" value={style} disabled={writing}
            onChange={(event) => setStyle(event.currentTarget.value as RpgNarrationStyle)}>
            {styles.map((row) => <option key={row.value} value={row.value}>{row.label}</option>)}
          </select>
        </>
      ) : null}
      <span role="status">{message || (takes.can_ask || writing ? '' : takes.message)}</span>
    </div>
  );
}
