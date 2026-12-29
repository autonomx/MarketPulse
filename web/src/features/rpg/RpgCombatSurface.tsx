import { CreatureFigure } from './figures/CreatureFigure';
import { PersonBadge } from './figures/PersonBadge';
import { RpgActionPoints, RpgShotsLeft } from './RpgActionPoints';
import { usePicture } from './figures/pictures';
import type { RpgFighterFigure, RpgFightPreview } from './rpgCombatState';
import './RpgCombatSurface.css';

interface RpgCombatSurfaceProps {
  fight: RpgFightPreview | null;
}

/** A creature's card above its name; decoration, as its name says who it is. */
function FighterCard({ figure }: { figure: Extract<RpgFighterFigure, { kind: 'creature' }> }) {
  const picture = usePicture(`creature:${figure.seed}`);
  return (
    <span aria-hidden="true" className="rpg-combatant-figure">
      {picture ? <img alt="" loading="lazy" src={picture} /> : <CreatureFigure label="" look={figure.look} seed={figure.seed} />}
    </span>
  );
}

/** The fight on: whose turn it is and how everyone stands. Its moves are the composer's suggestions. */
export function RpgCombatSurface({ fight }: RpgCombatSurfaceProps) {
  if (!fight) return null;
  return (
    <section className="rpg-card rpg-combat-surface" aria-labelledby="rpg-fight-title">
      <div className="rpg-section-heading">
        <div>
          <p className="eyebrow">Fight · round {fight.round}</p>
          <h2 id="rpg-fight-title">{fight.yourTurn ? 'Your turn' : `${fight.currentName}'s turn`}</h2>
        </div>
        {fight.points || fight.ammunition ? (
          <div className="rpg-fight-means">
            {fight.points ? <RpgActionPoints left={fight.points.left} most={fight.points.most} /> : null}
            {fight.ammunition ? <RpgShotsLeft {...fight.ammunition} /> : null}
          </div>
        ) : null}
      </div>

      <ol className="rpg-combat-grid" aria-label="Turn order">
        {fight.fighters.map((fighter) => (
          <li
            aria-current={fighter.current ? 'step' : undefined}
            className={`rpg-combatant-card rpg-combatant-${fighter.side === 'enemy' ? 'enemy' : 'ally'}${fighter.down ? ' is-down' : ''}`}
            key={fighter.id}
          >
            {fighter.figure?.kind === 'creature' ? <FighterCard figure={fighter.figure} /> : null}
            <div>
              <strong>{fighter.figure?.kind === 'person' ? <PersonBadge look={fighter.figure.look} seed={fighter.figure.seed} /> : null}{fighter.name}</strong>
              <small>{fighter.side === 'enemy' ? 'Foe' : 'Your side'}</small>
            </div>
            <span
              aria-label={`${fighter.name}: ${fighter.hp} of ${fighter.maxHp} health`}
              className="rpg-party-health"
              role="img"
            >
              <span style={{ width: `${fighter.percent}%` }} />
            </span>
            <small>
              {fighter.down ? 'Out of the fight' : `${fighter.hp} / ${fighter.maxHp}`}
              {fighter.conditions.length ? ` • ${fighter.conditions.join(', ')}` : ''}
            </small>
            {fighter.habit ? <small>{fighter.habit}</small> : null}
            {fighter.gathering ? <small className="rpg-combatant-gathering">Gathering {fighter.gathering}: let loose on its next turn</small> : null}
          </li>
        ))}
      </ol>
    </section>
  );
}
