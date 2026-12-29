import type { RpgAnimalPreview } from './rpgAnimal';
import { RpgBuildOffers } from './RpgBuildOffers';
import './RpgAnimalCard.css';

/** The animal that follows the hero, beside their companions: how it is, where it is, and what it can be told. */
export function RpgAnimalCard({ animal, onCardAction, onSelectCommand }: {
  animal: RpgAnimalPreview;
  onCardAction?: (command: string, card: Record<string, unknown>) => void;
  onSelectCommand?: (command: string) => void;
}) {
  const named = animal.kind && animal.kind.toLowerCase() !== animal.name.toLowerCase();
  const state = [animal.where, animal.guards ? 'guards you' : '', animal.hurt ? 'hurt' : '', animal.hungry ? 'hungry' : ''];
  return (
    <article aria-label={`Your animal, ${animal.name}`} className="rpg-animal-card">
      <p className="rpg-animal-heading">
        <strong>{animal.name}</strong>
        <span title="Health">{animal.health}</span>
      </p>
      <p className="rpg-animal-state">{[named ? animal.kind : '', animal.manner].filter(Boolean).join(' · ')}</p>
      <p className="rpg-animal-state">{state.filter(Boolean).join(' · ')}</p>
      {onSelectCommand ? (
        <RpgBuildOffers label={`What ${animal.name} can be told`} offers={animal.orders} onCardAction={onCardAction}
          onSelectCommand={onSelectCommand} />
      ) : null}
    </article>
  );
}
