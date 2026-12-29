import type { RpgLoadoutActionRequest } from './api/rpgSessionClient';
import type { RpgHeldAbility } from './rpgUiTypes';
import './RpgHeldAbilities.css';

interface RpgHeldAbilitiesProps {
  abilities: RpgHeldAbility[];
  onApplyLoadoutAction?: (request: RpgLoadoutActionRequest) => void;
}

/** What the hero holds, which they may let go of at no cost, and what waits for their next try. */
export function RpgHeldAbilities({ abilities, onApplyLoadoutAction }: RpgHeldAbilitiesProps) {
  if (!abilities.length) return null;
  return (
    <ul className="rpg-held-abilities" aria-label="Abilities held and ready">
      {abilities.map((ability) => (
        <li key={`${ability.id}:${ability.helps}`}>
          <span>{ability.held ? 'Holding' : 'Ready'} <strong>{ability.name}</strong>, {ability.helps}</span>
          <small>{ability.timeLeft} left{ability.held ? '' : ', for your next try'}</small>
          {ability.held ? (
            <button
              aria-label={`Let go of ${ability.name}`}
              className="rpg-secondary-button"
              disabled={!onApplyLoadoutAction}
              onClick={() => onApplyLoadoutAction?.({ action: 'let_go', ability_id: ability.id, ability_name: ability.name })}
              type="button"
            >
              Let go
            </button>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
