import { RpgBuildOffers } from './RpgBuildOffers';
import type { RpgWorkHerePreview } from './rpgPlaces';

/** The work to be done where the hero is, beside the people here (building-and-places.md, 14): who pays for each, what
 * it still lacks, and its buttons, which play their reading as a turn. */
export function RpgWorksHere({ onCardAction, onSelectCommand, works }: {
  onCardAction?: (command: string, card: Record<string, unknown>) => void;
  onSelectCommand: (command: string) => void;
  works?: RpgWorkHerePreview[];
}) {
  if (!works?.length) return null;
  return (
    <section className="rpg-here-asks" aria-label="Work to be done here">
      <p className="eyebrow">Work to be done here</p>
      {works.map((work) => (
        <div key={work.id} className="rpg-here-ask">
          <p><strong>{work.name}</strong>: {[work.far, work.waits].filter(Boolean).join(', ')}.</p>
          {work.pays ? <p className="rpg-here-ask-note">Paid by {work.pays}.</p> : null}
          {work.coin || work.goods ? (
            <p className="rpg-here-ask-note">Still lacks {[work.coin, work.goods].filter(Boolean).join(', ')}.</p>
          ) : null}
          <RpgBuildOffers label={`What you can do for ${work.name}`} offers={work.offers} onCardAction={onCardAction} onSelectCommand={onSelectCommand} />
        </div>
      ))}
    </section>
  );
}
