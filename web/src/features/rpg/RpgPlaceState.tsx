import type { RpgPlaceStatePreview } from './rpgPlaces';
import './RpgPlaceState.css';

/** The scene heading's words for a damaged, closed or ruined place and the work on it (building-and-places.md, 14). */
export function RpgPlaceState({ state }: { state: RpgPlaceStatePreview }) {
  const when = [state.since, state.why ? `after ${state.why}` : ''].filter(Boolean).join(', ');
  const work = state.work;
  return (
    <p aria-label="How this place stands" className="rpg-place-state" data-condition={state.condition} role="note">
      {state.label ? <strong>{state.label}</strong> : null}
      {when ? <span> {when}</span> : null}
      {state.line ? <span className="rpg-place-state-line">{state.line}</span> : null}
      {work ? (
        <span className="rpg-place-state-line">
          {`Work here: ${[work.what, work.far, work.waits].filter(Boolean).join(', ')}.`}
          {work.pays ? ` Paid by ${work.pays}.` : ''}
        </span>
      ) : null}
    </p>
  );
}
