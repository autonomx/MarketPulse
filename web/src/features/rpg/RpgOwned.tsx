import { RpgBuildOffers } from './RpgBuildOffers';
import type { RpgHoldingPreview, RpgOwnedPreview } from './rpgPlaces';
import './RpgYourCharacter.css';

/** "A house, The Long House, in Haven": a bought one that is no building of the world has only its town. */
function named(row: RpgHoldingPreview): string {
  const kind = `A ${row.tenure === 'rent' ? 'rented ' : ''}${row.kind}`;
  return [kind, row.name].filter(Boolean).join(', ') + (row.town ? ` in ${row.town}` : '');
}

/** *What you own* on the hero's sheet (building-and-places.md, 14): what they hold and how it stands as they last
 * knew it, with the rooms that can be added, and each work they pay for, with the button that gives it up where that
 * can be said. */
export function RpgOwnedCard({ onCardAction, onSelectCommand, owned }: {
  onCardAction?: (command: string, card: Record<string, unknown>) => void;
  onSelectCommand: (command: string) => void;
  owned: RpgOwnedPreview;
}) {
  return (
    <section aria-label="What you own" className="rpg-card rpg-your-character">
      <div className="rpg-section-heading">
        <p className="eyebrow">What you own</p>
      </div>
      {owned.holdings.length ? (
        <ul className="rpg-character-words" aria-label="Your holdings">
          {owned.holdings.map((row) => (
            <li key={row.id}>
              <strong>{named(row)}</strong>{row.rooms ? `, with ${row.rooms}` : ''}{row.label ? <>: {row.label.toLowerCase()}</> : null}
              {row.costs || row.owed ? (
                <small> {[row.costs, row.owed ? `you owe ${row.owed}` : ''].filter(Boolean).join('; ')}</small>
              ) : null}
              <RpgBuildOffers label={`What you can do about ${row.name || `the ${row.kind}`}`} offers={row.offers} onCardAction={onCardAction} onSelectCommand={onSelectCommand} />
            </li>
          ))}
        </ul>
      ) : null}
      {owned.works.length ? (
        <ul className="rpg-character-words" aria-label="The works you pay for">
          {owned.works.map((row) => (
            <li key={row.id}>
              <strong>{row.name}</strong>{row.town ? ` in ${row.town}` : ''}: {[row.far, row.waits].filter(Boolean).join(', ')}.
              <small> You have put in {row.paid}{row.more ? `; it can still ask for ${row.more}` : ''}.</small>
              <RpgBuildOffers label={`What you can do about ${row.name}`} offers={row.offers} onCardAction={onCardAction} onSelectCommand={onSelectCommand} />
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
