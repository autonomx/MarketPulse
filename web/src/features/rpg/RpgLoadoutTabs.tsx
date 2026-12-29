import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { rpgSessionClient, type RpgLoadoutActionRequest } from './api/rpgSessionClient';
import { buildSelectedItemActions, type RpgItemUiAction } from './rpgItemUiState';
import type { RpgHotbarAbilityPreview, RpgInventoryItemPreview, RpgPartyMemberPreview } from './rpgUiTypes';
import './RpgLoadoutTabs.css';
import { EffectsPanel, HotbarPanel, InventoryPanel } from './RpgLoadoutPanels';
import { RpgGrowthTree } from './RpgGrowthTree';
import { RpgTradesTab } from './RpgTradesTab';
import { buildAbilityOverview } from './rpgAbilityOverview';
import { parseGrowthTree } from './rpgGrowthModel';

/** The Character panel's tabs; `abilities` is the growth tree (ability-trees.md, Q-45: one tree view). */
export type RpgCharacterTab = 'status' | 'stats' | 'abilities' | 'trades' | 'hotbar' | 'effects';

export interface RpgLoadoutTabsProps {
  inventoryItems: RpgInventoryItemPreview[];
  hotbarAbilities: RpgHotbarAbilityPreview[];
  isApplyingLoadoutAction?: boolean;
  onApplyLoadoutAction?: (request: RpgLoadoutActionRequest) => void;
  /** Plays a card of the game's as it is: an act of a trade (professions.md, 10.3). */
  onCardAction?: (command: string, card: Record<string, unknown>) => void;
  onSelectCommand: (command: string) => void;
  /** The party, for handing a thing to a member (party.md, 5). */
  partyMembers?: RpgPartyMemberPreview[];
  /** Sends a typed turn, as the composer would (selling from the pack). */
  onSubmitCommand?: (command: string) => void;
  selectedSessionId?: string | null;
  /** The bar's two panels: what is carried, or who the hero is. */
  section: 'pack' | 'character';
  /** The Character panel's first tab: how the hero stands. */
  statusPanel?: ReactNode;
  /** The Character panel's attributes. */
  statsPanel?: ReactNode;
  /** The tab the Character panel opens on (points waiting open the growth tree). */
  initialTab?: RpgCharacterTab;
}

const tabs: Array<{ id: RpgCharacterTab; label: string }> = [
  { id: 'status', label: 'Status' },
  { id: 'stats', label: 'Stats' },
  { id: 'abilities', label: 'Growth' },
  { id: 'trades', label: 'Trades' },
  { id: 'hotbar', label: 'Hotbar' },
  { id: 'effects', label: 'Effects' },
];

export function RpgLoadoutTabs({ inventoryItems, hotbarAbilities, isApplyingLoadoutAction = false, onApplyLoadoutAction, onCardAction, onSelectCommand, onSubmitCommand, partyMembers = [], section, selectedSessionId, statsPanel, statusPanel, initialTab }: RpgLoadoutTabsProps) {
  const [activeTab, setActiveTab] = useState<RpgCharacterTab>(
    initialTab === 'stats' && !statsPanel ? 'abilities' : initialTab ?? (statusPanel ? 'status' : 'abilities'),
  );
  const [activeInventoryIndex, setActiveInventoryIndex] = useState(0);
  const [activeHotbarSlot, setActiveHotbarSlot] = useState('1');
  const wasApplyingAction = useRef(false);

  const sessionQuery = useQuery({
    enabled: Boolean(selectedSessionId),
    queryKey: ['feature', 'rpg', 'ability-tree-session', selectedSessionId],
    queryFn: () => rpgSessionClient.getRpgSession(selectedSessionId ?? ''),
    staleTime: 0,
  });
  const abilityOverview = useMemo(
    () => buildAbilityOverview(sessionQuery.data, hotbarAbilities),
    [hotbarAbilities, sessionQuery.data],
  );
  const growthTree = useMemo(() => parseGrowthTree(sessionQuery.data), [sessionQuery.data]);
  const displayedHotbarAbilities = abilityOverview.hotbarAbilities.length ? abilityOverview.hotbarAbilities : hotbarAbilities;
  const activeItem = inventoryItems[Math.min(activeInventoryIndex, Math.max(inventoryItems.length - 1, 0))];

  const panelDisabled = isApplyingLoadoutAction || sessionQuery.isFetching;
  // Each pack action is a turn: the loadout's (use, equip, take off, drop), a typed one (sell), or a trade's card.
  const applyItemAction = (action: RpgItemUiAction) => {
    if (!selectedSessionId) return;
    if (action.mode === 'turn') {
      onSubmitCommand?.(action.command);
      return;
    }
    if (action.mode === 'card') {
      onCardAction?.(action.command, action.payload);
      return;
    }
    onApplyLoadoutAction?.(action.payload as unknown as RpgLoadoutActionRequest);
  };

  useEffect(() => {
    if (wasApplyingAction.current && !isApplyingLoadoutAction && selectedSessionId) {
      void sessionQuery.refetch();
    }
    wasApplyingAction.current = isApplyingLoadoutAction;
  }, [isApplyingLoadoutAction, selectedSessionId, sessionQuery]);

  if (section === 'pack') {
    return (
      <section className="rpg-card rpg-inventory-card" aria-label="Carried items">
        <InventoryPanel
          activeItemIndex={activeInventoryIndex}
          hotbarAbilities={displayedHotbarAbilities}
          inventoryItems={inventoryItems}
          isApplyingLoadoutAction={isApplyingLoadoutAction}
          itemActions={buildSelectedItemActions({ item: activeItem, selectedSessionId, members: partyMembers.flatMap((member) => (member.npcId && !member.waiting ? [{ npcId: member.npcId, name: member.name }] : [])) })}
          onApplyItemAction={applyItemAction}
          onApplyLoadoutAction={onApplyLoadoutAction}
          onSelectCommand={onSelectCommand}
          onSelectItem={setActiveInventoryIndex}
          selectedSessionId={selectedSessionId}
        />
      </section>
    );
  }

  return (
    <section className="rpg-card rpg-inventory-card">
      <div className="rpg-tabs" role="tablist" aria-label="Character tabs">
        {tabs.filter((tab) => (tab.id !== 'status' || statusPanel) && (tab.id !== 'stats' || statsPanel)).map((tab) => (
          <button
            aria-controls={`rpg-${tab.id}-loadout-panel`}
            aria-selected={activeTab === tab.id}
            className={activeTab === tab.id ? 'active' : undefined}
            id={`rpg-${tab.id}-loadout-tab`}
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            role="tab"
            type="button"
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'status' ? (
        <div aria-labelledby="rpg-status-loadout-tab" id="rpg-status-loadout-panel" role="tabpanel">{statusPanel}</div>
      ) : null}
      {activeTab === 'stats' ? (
        <div aria-labelledby="rpg-stats-loadout-tab" id="rpg-stats-loadout-panel" role="tabpanel">{statsPanel}</div>
      ) : null}
      {activeTab === 'abilities' ? (
        <div aria-labelledby="rpg-abilities-loadout-tab" id="rpg-abilities-loadout-panel" role="tabpanel">
          <RpgGrowthTree
            disabled={panelDisabled}
            key={`${selectedSessionId ?? 'none'}-${growthTree ? 'ready' : 'waiting'}`}
            onApplyLoadoutAction={onApplyLoadoutAction}
            onSelectCommand={onSelectCommand}
            selectedSessionId={selectedSessionId}
            tree={growthTree}
          />
        </div>
      ) : null}
      {activeTab === 'trades' ? (
        <div aria-labelledby="rpg-trades-loadout-tab" id="rpg-trades-loadout-panel" role="tabpanel">
          <RpgTradesTab onCardAction={isApplyingLoadoutAction ? undefined : onCardAction} selectedSessionId={selectedSessionId} />
        </div>
      ) : null}
      {activeTab === 'hotbar' ? (
        <HotbarPanel
          abilityOverview={abilityOverview}
          activeHotbarSlot={activeHotbarSlot}
          isApplyingLoadoutAction={panelDisabled}
          onApplyLoadoutAction={onApplyLoadoutAction}
          onSelectCommand={onSelectCommand}
          onSelectSlot={setActiveHotbarSlot}
          selectedSessionId={selectedSessionId}
        />
      ) : null}
      {activeTab === 'effects' ? <EffectsPanel disabled={panelDisabled} effects={abilityOverview.activeEffects} onSelectCommand={onSelectCommand} /> : null}
    </section>
  );
}
