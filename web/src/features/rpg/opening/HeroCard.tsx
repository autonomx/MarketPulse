import type { RpgReadyHero } from '../api/rpgTitleClient';
import { PersonFigure, personLookOf } from '../figures/PersonFigure';
import { tiltHandlers } from './useTilt';

/** A ready-made hero: who they are, what they are and one sentence (opening-screen.md, 1.2). */
export function HeroCard({ hero, isChosen, isOff, onChoose }: {
  hero: RpgReadyHero; isChosen: boolean; isOff: boolean; onChoose: () => void;
}) {
  const look = personLookOf(hero.look);
  return (
    <button
      type="button"
      className="rpg-opening-campaign rpg-opening-person rpg-opening-tilt"
      aria-pressed={isChosen}
      disabled={isOff}
      onClick={onChoose}
      {...tiltHandlers}
    >
      <span className="rpg-opening-inner-line" aria-hidden="true" />
      {look ? (
        <span className="rpg-opening-bust" aria-hidden="true"><PersonFigure bare look={look} seed={hero.id} label="" /></span>
      ) : null}
      <span className="rpg-opening-person-words">
        <strong>{hero.name}</strong>
        <em>{hero.what}</em>
        <span>{hero.sentence}</span>
      </span>
    </button>
  );
}
