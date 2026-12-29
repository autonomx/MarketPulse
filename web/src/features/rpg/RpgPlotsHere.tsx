import { RpgBuildOffers } from './RpgBuildOffers';
import type { RpgPlotsPreview } from './rpgPlaces';
import './RpgYourCharacter.css';

/** The plots to build on, where somebody here answers for them (building-and-places.md, 8 and 14): what a building of
 * each kind costs, each free plot with the buttons that ask for it, and the public works the hero could give. */
export function RpgPlotsHere({ onCardAction, onSelectCommand, plots }: {
  onCardAction?: (command: string, card: Record<string, unknown>) => void;
  onSelectCommand: (command: string) => void;
  plots?: RpgPlotsPreview;
}) {
  if (!plots) return null;
  return (
    <details className="rpg-here-asks rpg-here-plots">
      <summary className="eyebrow">Plots to build on</summary>
      {plots.asked ? <p className="rpg-here-ask-note">You ask {plots.asked}.</p> : null}
      {plots.whyNot ? <p>{plots.whyNot}</p> : null}
      {plots.kinds.length ? (
        <ul className="rpg-character-words" aria-label="What building costs">
          {plots.kinds.map((row) => (
            <li key={row.kind}>
              <strong>A {row.kind}</strong>: the plot {row.plot}, the building at most {row.building}; at least {row.least} when you order it.
            </li>
          ))}
        </ul>
      ) : null}
      {plots.plots.map((plot) => (
        <div key={plot.id} className="rpg-here-ask">
          <p>{plot.where}</p>
          <RpgBuildOffers label={`What you can have built: ${plot.where}`} offers={plot.offers} onCardAction={onCardAction} onSelectCommand={onSelectCommand} />
        </div>
      ))}
      {plots.gifts.length ? (
        <div className="rpg-here-ask">
          <p>What you could give the settlement</p>
          <ul className="rpg-character-words" aria-label="What a public work costs">
            {plots.gifts.map((gift) => (
              <li key={gift.kind}>
                {gift.name}: at most {gift.cost}, at least {gift.least} at once
                <RpgBuildOffers label={`Give ${gift.name}`} offers={gift.offers} onCardAction={onCardAction} onSelectCommand={onSelectCommand} />
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </details>
  );
}
