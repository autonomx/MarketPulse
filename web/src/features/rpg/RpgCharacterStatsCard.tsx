import type { RpgGearSheet, RpgGearTotal, RpgHeroSummaryPreview } from './rpgUiTypes';
import './RpgCharacterStatsCard.css';

interface RpgCharacterStatsCardProps {
  hero: Pick<RpgHeroSummaryPreview, 'attributes' | 'pointsWaiting' | 'gearSheet'>;
}

/** The hero's six attributes and their modifiers. Points raise them on the Growth tab (ability-trees.md). */
export function RpgCharacterStatsCard({ hero }: RpgCharacterStatsCardProps) {
  return (
    <section className="rpg-card rpg-character-stats-card" aria-label="Character stats">
      <div className="rpg-section-heading">
        <p className="eyebrow">Attributes</p>
      </div>
      {hero.pointsWaiting > 0 ? (
        <p className="rpg-level-choice-note" role="status">
          <strong>{hero.pointsWaiting === 1 ? 'A point is waiting.' : `${hero.pointsWaiting} points are waiting.`}</strong>{' '}
          Spend them on the Growth tab: a skill's next rank, an ability, or +1 to an attribute.
        </p>
      ) : null}
      {hero.attributes.length ? (
        <div className="rpg-attribute-list">
          {hero.attributes.map((attribute) => (
            <div className="rpg-attribute-row" key={attribute.id}>
              <span className="rpg-attribute-name">{attribute.label}</span>
              <strong aria-label={`${attribute.label} ${attribute.value}, modifier ${attribute.modifier}`}>
                {attribute.value} <small>({attribute.modifier})</small>
              </strong>
              {attribute.growth ? <small className="rpg-attribute-growth">{attribute.growth}</small> : null}
            </div>
          ))}
        </div>
      ) : (
        <p className="rpg-level-choice-note">This character has no attributes on their sheet.</p>
      )}
      {hero.gearSheet ? <GearTotals sheet={hero.gearSheet} /> : null}
      <small>
        Each level adds 5 health and 5 stamina plus your constitution modifier, and 5 of your second pool plus the
        better of your intelligence and wisdom modifiers (at least 1 each), and 2 points to spend. Raising an attribute
        also counts for levels you already have.
      </small>
    </section>
  );
}

function TotalRow({ row }: { row: RpgGearTotal }) {
  const sources = row.from.map((source) => `${source.name} ${source.amount}`).join(', ');
  return (
    <div className="rpg-attribute-row">
      <span className="rpg-attribute-name">{row.label}</span>
      <strong aria-label={`${row.label} ${row.total}${sources ? `: ${sources}` : ''}`}>{row.total}</strong>
      {sources || row.next ? <small className="rpg-attribute-growth">{[sources, row.next].filter(Boolean).join('. Next: ')}</small> : null}
    </div>
  );
}

/** What fights and checks add up, and where each part comes from (gear-and-items.md section 9). */
function GearTotals({ sheet }: { sheet: RpgGearSheet }) {
  return (
    <>
      <div className="rpg-section-heading">
        <p className="eyebrow">In a fight</p>
      </div>
      <div className="rpg-attribute-list" aria-label="Fighting totals">
        {sheet.fights.map((row) => <TotalRow key={row.label} row={row} />)}
      </div>
      {sheet.checks.length ? (
        <>
          <div className="rpg-section-heading">
            <p className="eyebrow">Gear's help with checks</p>
          </div>
          <div className="rpg-attribute-list" aria-label="Gear's help with checks">
            {sheet.checks.map((row) => <TotalRow key={row.label} row={row} />)}
          </div>
        </>
      ) : null}
    </>
  );
}
