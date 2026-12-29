import type { RpgBuildOfferPreview } from './rpgPlaces';

/** The buttons of a work, a plot or a holding (building-and-places.md, 14): each plays its reading as a turn, or puts
 * its line in the composer where no turn can be played. */
export function RpgBuildOffers({ label, offers, onCardAction, onSelectCommand }: {
  label: string;
  offers: RpgBuildOfferPreview[];
  onCardAction?: (command: string, card: Record<string, unknown>) => void;
  onSelectCommand: (command: string) => void;
}) {
  if (!offers.length) return null;
  const play = ({ card, command }: RpgBuildOfferPreview) => (
    card && onCardAction ? onCardAction(command, card) : onSelectCommand(command));
  return (
    <div role="group" className="rpg-here-list" aria-label={label}>
      {offers.map((offer) => (
        <button key={offer.label} onClick={() => play(offer)} title={offer.command} type="button">{offer.label}</button>
      ))}
    </div>
  );
}
