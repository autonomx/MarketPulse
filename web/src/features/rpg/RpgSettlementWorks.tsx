import type { RpgSettlementWorksPreview } from './rpgPlaces';
import './RpgPlaceState.css';

/** The public works of the settlement, folded under the scene's heading (building-and-places.md, 14). */
export function RpgSettlementWorks({ works }: { works: RpgSettlementWorksPreview }) {
  const { open, stands, town } = works;
  return (
    <details className="rpg-place-state">
      <summary>{`Public works${town ? ` of ${town}` : ''}`}</summary>
      {stands.length ? (
        <span className="rpg-place-state-line">
          {`Standing: ${stands.map((work) => `${work.name}${work.outOfUse ? ' (out of use)' : ''}`).join(', ')}.`}
        </span>
      ) : null}
      {open ? (
        <span className="rpg-place-state-line">
          {`Being built: ${[open.name, open.far, open.waits].filter(Boolean).join(', ')}.`}
          {open.pays ? ` Paid by ${open.pays}.` : ''}
        </span>
      ) : null}
    </details>
  );
}
