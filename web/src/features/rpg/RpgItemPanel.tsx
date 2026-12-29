import type { RpgInventoryItemPreview } from './rpgUiTypes';
import type { RpgItemDetailPreview, RpgItemUiAction } from './rpgItemUiState';
import { buildItemDetailPreview } from './rpgItemUiState';
import { useRpgItemDescription } from './useRpgItemDescription';
import './RpgItemPanel.css';

interface RpgItemPanelProps {
  actions: RpgItemUiAction[];
  isPending?: boolean;
  item?: RpgInventoryItemPreview;
  onApplyAction?: (action: RpgItemUiAction) => void;
  /** The campaign: a thing with no description of its own is shown the one written for its world (Q-129). */
  sessionId?: string;
}

const actionIcons: Record<string, string> = {
  use: '✨',
  equip: '🛡️',
  unequip: '🎒',
  drop: '⬇️',
  sell: '🪙',
  hand: '🤝',
  read: '📜',
};

/** The selected item: what the world says of it, and what the hero can do with it. */
export function RpgItemPanel({ actions, isPending = false, item, onApplyAction, sessionId = '' }: RpgItemPanelProps) {
  const written = useRpgItemDescription(sessionId, item?.itemId ?? '', Boolean(item && !item.description));
  const detail = buildItemDetailPreview(item && written.description ? { ...item, description: written.description } : item,
    { writing: written.pending });

  return (
    <section className="rpg-item-panel" aria-label="Selected item">
      {detail ? <ItemDetailCard detail={detail} /> : null}

      {actions.length ? (
        <div role="group" className="rpg-item-actions" aria-label="Selected item actions">
          <div className="rpg-item-action-toolbar" role="toolbar" aria-label="Selected item contextual actions">
            {actions.map((action) => {
              const disabledReason = isPending
                ? 'Another action is on its way.'
                : action.disabled
                  ? 'Start or load a campaign first.'
                  : null;
              return (
                <button
                  aria-label={action.label}
                  className={`rpg-item-action-icon-button rpg-item-action-${action.kind}`}
                  disabled={Boolean(disabledReason)}
                  key={action.id}
                  onClick={() => onApplyAction?.(action)}
                  title={`${action.label}: ${disabledReason ?? action.detail}`}
                  type="button"
                >
                  <span aria-hidden="true">{actionIcons[action.kind] ?? '•'}</span>
                  <span aria-hidden="true">{action.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <p className="rpg-item-empty">Select something you carry.</p>
      )}
    </section>
  );
}

const RARITIES = new Set(['uncommon', 'rare', 'epic', 'legendary']);  // common has no colour of its own

/** Its rarity, and "unique" when it is one: a plain thing (a trophy, a curio) has no rarity but may be unique. */
function rarityOf(card: RpgItemDetailPreview['card']): string {
  if (!card) return '';
  if (card.rarity) return card.unique ? `${card.rarity}, unique` : card.rarity;
  return card.unique ? 'unique' : '';
}

function ItemDetailCard({ detail }: { detail: RpgItemDetailPreview }) {
  const card = detail.card;
  const rarity = card?.rarity && RARITIES.has(card.rarity) ? card.rarity : undefined;
  return (
    <article className={`rpg-item-detail-card${rarity ? ` rpg-item-rarity-${rarity}` : ''}`}
      aria-label={`Selected item details: ${detail.itemName}`}>
      <header>
        <span className="rpg-item-detail-icon" aria-hidden="true">{detail.icon}</span>
        <div>
          {detail.category || rarityOf(card) ? (
            <p className="eyebrow">
              {rarityOf(card) ? <span className="rpg-item-rarity">{rarityOf(card)}</span> : null}
              {rarityOf(card) && detail.category ? ' ' : null}
              {detail.category}
            </p>
          ) : null}
          {detail.size ? <p className="rpg-item-size">{detail.size}</p> : null}
          <h4>{detail.itemName}</h4>
        </div>
        <small>{detail.countLabel}</small>
      </header>
      <p>{detail.summary}</p>
      <dl>
        <div>
          <dt>Status</dt>
          <dd>{detail.status}</dd>
        </div>
        {card?.now?.length ? (
          <div>
            <dt>Now</dt>
            <dd>{card.now.join(', ')}</dd>
          </div>
        ) : null}
        {card?.full?.length && card.fullLevel ? (
          <div>
            <dt>At level {card.fullLevel}</dt>
            <dd>{card.full.join(', ')}</dd>
          </div>
        ) : null}
        {card?.price ? (
          <div>
            <dt>In a fight</dt>
            <dd>{card.price}</dd>
          </div>
        ) : null}
        {card?.ammunition ? (
          <div>
            <dt>Ammunition</dt>
            <dd>{card.ammunition}</dd>
          </div>
        ) : null}
        {card?.handling?.length ? (
          <div>
            <dt>Handling</dt>
            <dd>{card.handling.join(', ')}</dd>
          </div>
        ) : null}
        {card?.properties?.map((property) => (
          <div key={property.name}>
            <dt>{property.name}</dt>
            <dd>{property.gives}{property.full && card.fullLevel ? ` (${property.full} at level ${card.fullLevel})` : ''}</dd>
          </div>
        ))}
        {card?.madeFor ? (
          <div>
            <dt>For</dt>
            <dd>{card.madeFor}</dd>
          </div>
        ) : null}
        {card?.material ? (
          <div>
            <dt>Made of</dt>
            <dd>{card.material}</dd>
          </div>
        ) : null}
        {card?.use ? (
          <div>
            <dt>Use</dt>
            <dd>{card.use}</dd>
          </div>
        ) : null}
        {card?.compare ? (
          <div className="rpg-item-compare">
            <dt>Against worn</dt>
            <dd>
              {card.compare.changes.length ? (
                <ul aria-label={`Against ${card.compare.against}`}>
                  {card.compare.changes.map((change) => (
                    <li className={change.startsWith('-') ? 'rpg-item-loss' : change.startsWith('+') ? 'rpg-item-gain' : undefined}
                      key={change}>{change}</li>
                  ))}
                </ul>
              ) : null}
              <small>{card.compare.changes.length ? `against ${card.compare.against}` : card.compare.text}</small>
            </dd>
          </div>
        ) : null}
      </dl>
    </article>
  );
}
