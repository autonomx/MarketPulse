import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { RpgLoadoutActionRequest } from './api/rpgSessionClient';
import { fetchRpgAbilityDetails } from './rpgItemApi';
import { ItemIcon, type ItemLook } from './figures/ItemIcon';
import { usePicture } from './figures/pictures';
import { RpgItemPanel } from './RpgItemPanel';
import type { RpgItemUiAction } from './rpgItemUiState';
import type { RpgHotbarAbilityPreview } from './rpgUiTypes';
import type { RpgLoadoutTabsProps } from './RpgLoadoutTabs';
import { abilityDetail, firstString, formatAbilityCost } from './rpgAbilityOverview';
import type { AbilityOverview, EffectPreview } from './rpgAbilityOverview';
import './RpgLoadoutPanels.css';
import { firstNumber, recordValue } from './rpgUiRecords';

/** An item's icon in its slot: its kind's painted picture in a painted world once one is ready, its drawing otherwise
 * (docs/rpg/design/looks.md). */
function SlotFigure({ look }: { look: ItemLook }) {
  const picture = usePicture(`item:${look.kind}:${look.material}`);
  return picture
    ? <img alt="" className="rpg-item-slot-figure" loading="lazy" src={picture} />
    : <ItemIcon className="rpg-item-slot-figure" label="" look={look} />;
}

interface LoadoutDetailAction {
  label: string;
  command: string;
  apply?: () => void;
}

interface InventoryPanelProps extends Pick<RpgLoadoutTabsProps, 'inventoryItems' | 'isApplyingLoadoutAction' | 'onApplyLoadoutAction' | 'onSelectCommand' | 'selectedSessionId'> {
  activeItemIndex: number;
  hotbarAbilities: RpgHotbarAbilityPreview[];
  itemActions: RpgItemUiAction[];
  onApplyItemAction: (action: RpgItemUiAction) => void;
  onSelectItem: (index: number) => void;
}

export function InventoryPanel({
  activeItemIndex,
  inventoryItems,
  hotbarAbilities,
  isApplyingLoadoutAction,
  itemActions,
  onApplyItemAction,
  onApplyLoadoutAction,
  onSelectCommand,
  onSelectItem,
  selectedSessionId,
}: InventoryPanelProps) {
  return (
    <div className="rpg-loadout-layout rpg-item-loadout-layout">
      <div className="rpg-inventory-column">
        <div role="group" className="rpg-inventory-grid" aria-label="Inventory item slots">
          {inventoryItems.map((item, index) => (
            <button
              aria-label={item.label}
              aria-pressed={activeItemIndex === index}
              className="rpg-item-slot"
              key={`${item.label}-${index}`}
              onClick={() => onSelectItem(index)}
              type="button"
            >
              <span className="rpg-item-slot-icon" aria-hidden="true">
                {item.look ? <SlotFigure look={item.look} /> : item.icon}
              </span>
              <span className="rpg-item-slot-name" aria-hidden="true">{item.label}</span>
              {item.worn ? <small className="rpg-item-worn" aria-hidden="true">Worn</small> : null}
              <small aria-hidden="true">×{item.count}</small>
            </button>
          ))}
        </div>
        <button
          className="rpg-secondary-button rpg-inventory-search"
          disabled={isApplyingLoadoutAction}
          onClick={() => onSelectCommand('Search the area for useful supplies I can pick up and add to my inventory.')}
          title="Search for useful supplies through the next RPG turn."
          type="button"
          aria-label="Search for inventory supplies"
        >
          + Search for supplies
        </button>
        <section className="rpg-quick-slots" aria-label="Quick slots">
          <h4>Quick slots</h4>
          <div role="group" className="rpg-hotbar" aria-label="Ability hotbar">
            {hotbarAbilities.map((ability) => (
              <InventoryHotbarAbilityButton
                ability={ability}
                disabled={Boolean(isApplyingLoadoutAction)}
                key={ability.key}
                onActivate={() =>
                  selectedSessionId && onApplyLoadoutAction
                    ? onApplyLoadoutAction({ action: 'hotbar', hotbar_slot: ability.key })
                    : onSelectCommand(`Use ${ability.label} from hotbar slot ${ability.key} when it is tactically useful.`)
                }
                selectedSessionId={selectedSessionId}
              />
            ))}
          </div>
        </section>
      </div>

      <RpgItemPanel
        actions={itemActions}
        isPending={isApplyingLoadoutAction}
        item={inventoryItems[Math.min(activeItemIndex, Math.max(inventoryItems.length - 1, 0))]}
        onApplyAction={onApplyItemAction}
        sessionId={selectedSessionId ?? ''}
      />
    </div>
  );
}

function InventoryHotbarAbilityButton({
  ability,
  disabled,
  onActivate,
  selectedSessionId,
}: {
  ability: RpgHotbarAbilityPreview;
  disabled: boolean;
  onActivate: () => void;
  selectedSessionId?: string | null;
}) {
  const [detailRequested, setDetailRequested] = useState(false);
  const tooltipId = `rpg-hotbar-tooltip-${ability.key}`;
  const detailQuery = useQuery({
    enabled: Boolean(selectedSessionId && detailRequested),
    queryKey: ['feature', 'rpg', 'ability-detail-v1', selectedSessionId, ability.abilityId ?? ability.label],
    queryFn: () =>
      fetchRpgAbilityDetails(selectedSessionId ?? '', {
        abilityName: ability.label,
        abilityId: ability.abilityId,
      }),
    retry: false,
    staleTime: 5 * 60_000,
  });
  const detail = recordValue(detailQuery.data?.ability_detail);
  const description = firstString(detail?.summary, ability.description) ?? 'No ability description is available.';
  const cost = formatAbilityCost(recordValue(detail?.resource_cost));
  const cooldown = firstNumber(detail?.cooldown_turns);
  const isLoading = Boolean(selectedSessionId && detailRequested && detailQuery.isFetching);

  return (
    <button
      aria-describedby={tooltipId}
      aria-label={ability.label}
      disabled={disabled}
      onClick={onActivate}
      onFocus={() => setDetailRequested(true)}
      onMouseEnter={() => setDetailRequested(true)}
      type="button"
    >
      <small>{ability.key}</small>
      <span>{ability.icon}</span>
      <div className="rpg-hotbar-ability-tooltip" id={tooltipId} role="tooltip">
        <strong>{ability.label}</strong>
        <p>{isLoading ? 'Generating an ability description with the configured LLM.' : description}</p>
        {cost || cooldown !== undefined ? (
          <div className="rpg-hotbar-ability-meta">
            {cost ? <span>{cost}</span> : null}
            {cooldown !== undefined ? <span>{cooldown > 0 ? `${cooldown}-turn cooldown` : 'No cooldown'}</span> : null}
          </div>
        ) : null}
      </div>
    </button>
  );
}

interface HotbarPanelProps extends Pick<RpgLoadoutTabsProps, 'isApplyingLoadoutAction' | 'onApplyLoadoutAction' | 'onSelectCommand' | 'selectedSessionId'> {
  abilityOverview: AbilityOverview;
  activeHotbarSlot: string;
  onSelectSlot: (slot: string) => void;
}

export function HotbarPanel({ abilityOverview, activeHotbarSlot, isApplyingLoadoutAction, onApplyLoadoutAction, onSelectCommand, onSelectSlot, selectedSessionId }: HotbarPanelProps) {
  const selectedSlot = abilityOverview.hotbarSlots.find((slot) => slot.slot === activeHotbarSlot);
  const selectedAbility = selectedSlot?.ability;
  const applyHotbarAction = (request: Record<string, unknown>, fallbackCommand: string) => {
    if (selectedSessionId && onApplyLoadoutAction) {
      onApplyLoadoutAction(request as unknown as RpgLoadoutActionRequest);
      return;
    }
    onSelectCommand(fallbackCommand);
  };

  return (
    <div aria-labelledby="rpg-hotbar-loadout-tab" className="rpg-loadout-layout" id="rpg-hotbar-loadout-panel" role="tabpanel">
      <div role="group" className="rpg-hotbar-slot-list" aria-label="Active ability hotbar">
        {abilityOverview.hotbarSlots.map((slot) => (
          <article className="rpg-hotbar-slot-row" key={slot.slot}>
            <button
              type="button"
              aria-pressed={activeHotbarSlot === slot.slot}
              disabled={isApplyingLoadoutAction || !slot.ability}
              onClick={() => {
                onSelectSlot(slot.slot);
                if (slot.ability) {
                  applyHotbarAction({ action: 'hotbar', hotbar_slot: slot.slot }, `Use ${slot.ability.name} from hotbar slot ${slot.slot} on the best available target.`);
                }
              }}
            >
              <small>{slot.slot}</small>
              <span>{slot.ability?.icon ?? '+'}</span>
              <strong>{slot.ability?.name ?? 'Empty slot'}</strong>
            </button>
            <button
              className="rpg-mini-button"
              disabled={isApplyingLoadoutAction || !slot.ability}
              onClick={() => applyHotbarAction({ action: 'remove_hotbar', hotbar_slot: slot.slot }, `Remove hotbar slot ${slot.slot}.`)}
              type="button"
            >
              Remove
            </button>
          </article>
        ))}
      </div>
      <LoadoutDetailCard
        eyebrow="Selected hotbar slot"
        title={selectedAbility ? `${selectedSlot?.slot}: ${selectedAbility.name}` : `Slot ${activeHotbarSlot}`}
        detail={selectedAbility ? abilityDetail(selectedAbility) : 'Put an ability on the hotbar from the Growth tab.'}
        actions={
          selectedAbility
            ? [
                { label: 'Use slot', command: `Use ${selectedAbility.name} from hotbar slot ${selectedSlot?.slot}.`, apply: () => applyHotbarAction({ action: 'hotbar', hotbar_slot: selectedSlot?.slot }, `Use ${selectedAbility.name} from hotbar slot ${selectedSlot?.slot}.`) },
                { label: 'Remove', command: `Remove hotbar slot ${selectedSlot?.slot}.`, apply: () => applyHotbarAction({ action: 'remove_hotbar', hotbar_slot: selectedSlot?.slot }, `Remove hotbar slot ${selectedSlot?.slot}.`) },
              ]
            : []
        }
        disabled={isApplyingLoadoutAction}
        onSelectCommand={onSelectCommand}
      />
    </div>
  );
}

export function EffectsPanel({ disabled, effects, onSelectCommand }: { disabled: boolean; effects: EffectPreview[]; onSelectCommand: (command: string) => void }) {
  return (
    <div aria-labelledby="rpg-effects-loadout-tab" className="rpg-list-stack rpg-compact-panel" id="rpg-effects-loadout-panel" role="tabpanel">
      {effects.length ? (
        effects.map((effect) => (
          <article className="rpg-list-row" key={effect.id}>
            <span className="rpg-icon-tile" aria-hidden="true">✦</span>
            <div>
              <strong>{effect.name}</strong>
              <span>{effect.detail}{effect.remaining !== undefined ? ` • ${effect.remaining} turn(s) remaining` : ''}</span>
              <div role="group" className="rpg-loadout-actions" aria-label={`${effect.name} effect actions`}>
                <button className="rpg-mini-button" disabled={disabled} onClick={() => onSelectCommand(`Inspect the active effect ${effect.name} and summarize its current modifier.`)} type="button">
                  Inspect effect
                </button>
                <button className="rpg-mini-button" disabled={disabled} onClick={() => onSelectCommand(`Act while taking advantage of the active effect ${effect.name}.`)} type="button">
                  Use effect
                </button>
              </div>
            </div>
          </article>
        ))
      ) : (
        <article className="rpg-list-row">
          <span className="rpg-icon-tile">✦</span>
          <div>
            <strong>No active effects</strong>
            <span>Temporary ability effects and runtime modifiers appear here after ability use.</span>
            <div role="group" className="rpg-loadout-actions" aria-label="Effect actions">
              <button className="rpg-mini-button" disabled={disabled} onClick={() => onSelectCommand('Inspect current active effects and temporary modifiers.')} type="button">
                Inspect effects
              </button>
            </div>
          </div>
        </article>
      )}
    </div>
  );
}

interface LoadoutDetailCardProps {
  eyebrow: string;
  title: string;
  detail: string;
  actions: LoadoutDetailAction[];
  disabled?: boolean;
  onSelectCommand: (command: string) => void;
}

function LoadoutDetailCard({ actions, detail, disabled, eyebrow, onSelectCommand, title }: LoadoutDetailCardProps) {
  return (
    <aside className="rpg-loadout-detail" aria-label={`${eyebrow}: ${title}`}>
      <p className="eyebrow">{eyebrow}</p>
      <strong>{title}</strong>
      <span>{detail}</span>
      <div role="group" className="rpg-loadout-actions" aria-label={`${title} actions`}>
        {actions.map((action) => (
          <button className="rpg-mini-button" disabled={disabled} key={action.label} onClick={() => (action.apply ? action.apply() : onSelectCommand(action.command))} type="button">
            {action.label}
          </button>
        ))}
      </div>
    </aside>
  );
}
