import { Suspense, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useQuery } from '@tanstack/react-query';
import type { OmnixModuleDefinition } from '../../app/modules';
import { lazyWithRetry } from '../../app/RouteErrorBoundary';
import { rpgCampaignLoreClient } from './api/rpgCampaignLoreClient';
import { rpgWorldLibraryClient } from './api/rpgWorldLibraryClient';
import { RpgHeaderMoreMenu } from './RpgHeaderMoreMenu';
import { RpgLorePanel } from './RpgLorePanel';
import type { RpgSessionSummaryPreview } from './rpgUiTypes';
import './RpgLoreOverlay.css';
import './RpgPlayFocus.css';
import './RpgWorkspaceHeader.css';

// The world's pages are the World Forge's own, most of them an author's: entering a campaign doesn't download them
// (play-screen-look.md, section 7.1).
const RpgWorldEditorShell = lazyWithRetry(() => import('./RpgWorldEditorShell')
  .then((module) => ({ default: module.RpgWorldEditorShell })));

interface RpgWorkspaceHeaderProps {
  developerTools?: boolean;
  isLiveDataExpanded: boolean;
  isPlayerRailCollapsed: boolean;
  module: OmnixModuleDefinition;
  /** Opens the game master's panel: asking, directing the story, and writing quests (none without a campaign). */
  onOpenGameMaster?: () => void;
  /** Opens the prompt inspector: only for the operator of a workspace that has it switched on. */
  onOpenPrompts?: () => void;
  onOpenSettings?: () => void;
  /** The table theme row, in the panel column or the sheet (play-screen-look.md, 6.7). */
  onOpenTableTheme?: () => void;
  onOpenVoices?: () => void;
  /** Back to the title screen. */
  onTitleScreen: () => void;
  onToggleDeveloperTools?: () => void;
  onToggleLiveData: () => void;
  onTogglePlayerRail: () => void;
  selectedSessionSummary: RpgSessionSummaryPreview;
  submitStatus: string;
}

const RPG_PLAY_FOCUS_CLASS = 'rpg-play-focus-mode';
// The label can also say the count is pending, or a time: neither is a number to match a direction's to.
const TURN_NUMBER = /^Turn \d+$/;

/** A More menu entry that opens one of the play panels (none when the panel cannot open now). */
function RpgMenuPanelButton({ closeMenu, label, onOpen }: { closeMenu: () => void; label: string; onOpen?: () => void }) {
  if (!onOpen) return null;
  return (
    <button
      className="rpg-secondary-button"
      type="button"
      onClick={() => {
        closeMenu();
        onOpen();
      }}
    >
      {label}
    </button>
  );
}

export function RpgWorkspaceHeader(props: RpgWorkspaceHeaderProps) {
  const {
    developerTools = false,
    isLiveDataExpanded,
    isPlayerRailCollapsed,
    onOpenGameMaster,
    onOpenPrompts,
    onOpenSettings,
    onOpenTableTheme,
    onOpenVoices,
    onTitleScreen,
    onToggleDeveloperTools,
    onToggleLiveData,
    onTogglePlayerRail,
    selectedSessionSummary,
  } = props;
  const [isHidden, setIsHidden] = useState(false);
  const [isLoreOpen, setIsLoreOpen] = useState(false);
  const worldLoreQuery = useQuery({
    queryKey: ['feature', 'rpg', 'world-lore', selectedSessionSummary.worldId],
    queryFn: () => rpgWorldLibraryClient.list(),
    enabled: isLoreOpen && Boolean(selectedSessionSummary.worldId),
    staleTime: 30_000,
  });
  const publishedWorld = worldLoreQuery.data?.worlds.find(
    (world) => world.id === selectedSessionSummary.worldId,
  );
  const campaignLoreQuery = useQuery({
    queryKey: ['feature', 'rpg', 'campaign-world-lore', selectedSessionSummary.id],
    queryFn: () => rpgCampaignLoreClient.read(selectedSessionSummary.id),
    enabled: isLoreOpen
      && Boolean(selectedSessionSummary.worldId)
      && Boolean(selectedSessionSummary.id),
    refetchInterval: isLoreOpen ? 5000 : false,
    staleTime: 2000,
  });
  const runtimeLoreCards = Object.values(
    campaignLoreQuery.data?.topic_cards ?? {},
  ).flat().filter((card) => card.metadata.lore_origin === 'gameplay');

  useEffect(() => {
    document.documentElement.classList.toggle(RPG_PLAY_FOCUS_CLASS, isHidden);
    return () => document.documentElement.classList.remove(RPG_PLAY_FOCUS_CLASS);
  }, [isHidden]);

  useEffect(() => {
    if (!isLoreOpen) return undefined;
    const previousOverflow = document.body.style.overflow;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsLoreOpen(false);
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', closeOnEscape);
    };
  }, [isLoreOpen]);

  const closeWorldLore = () => setIsLoreOpen(false);

  return (
    <>
      <div className="rpg-workspace-header-content">
        {TURN_NUMBER.test(selectedSessionSummary.turnLabel) ? (
          <span className="rpg-header-turn" title="How many turns this campaign has had">{selectedSessionSummary.turnLabel}</span>
        ) : null}
        {onOpenGameMaster ? (
          <button className="rpg-secondary-button rpg-game-master-entry-control" type="button" onClick={onOpenGameMaster}>
            Game Master
          </button>
        ) : null}
        <button
          className="rpg-secondary-button rpg-title-screen-control"
          type="button"
          onClick={onTitleScreen}
        >
          Title screen
        </button>
        <RpgHeaderMoreMenu>
          {(closeMenu) => (
            <>
          <button
            className="rpg-secondary-button rpg-lore-entry-control"
            type="button"
            onClick={() => {
              closeMenu();
              setIsLoreOpen(true);
            }}
          >
            World Lore
          </button>
          <RpgMenuPanelButton closeMenu={closeMenu} label="Voices" onOpen={onOpenVoices} />
          <RpgMenuPanelButton closeMenu={closeMenu} label="Settings" onOpen={onOpenSettings} />
          <RpgMenuPanelButton closeMenu={closeMenu} label="Table theme" onOpen={onOpenTableTheme} />
          <RpgMenuPanelButton closeMenu={closeMenu} label="Prompts" onOpen={onOpenPrompts} />
          <button className="rpg-secondary-button rpg-header-toggle" type="button" onClick={() => setIsHidden((value) => !value)}>
            {isHidden ? 'Show header' : 'Hide header'}
          </button>
          <button
            className="rpg-secondary-button"
            type="button"
            aria-pressed={isPlayerRailCollapsed}
            onClick={onTogglePlayerRail}
          >
            {isPlayerRailCollapsed ? 'Show player rail' : 'Hide player rail'}
          </button>
          <button
            className="rpg-secondary-button rpg-live-data-toggle"
            type="button"
            aria-controls="rpg-live-data-status-details"
            aria-expanded={isLiveDataExpanded}
            onClick={onToggleLiveData}
          >
            {isLiveDataExpanded ? 'Collapse live data' : 'Expand live data'}
          </button>
          {onToggleDeveloperTools ? (
            <button
              className="rpg-secondary-button"
              type="button"
              aria-pressed={developerTools}
              onClick={onToggleDeveloperTools}
            >
              Developer tools
            </button>
          ) : null}
            </>
          )}
        </RpgHeaderMoreMenu>
      </div>

      {isLoreOpen && typeof document !== 'undefined' ? createPortal(
        <div className="rpg-lore-overlay" role="dialog" aria-modal="true" aria-labelledby="rpg-lore-overlay-title">
          <div className={`rpg-lore-overlay-shell${publishedWorld ? ' is-world-catalog' : ''}`}>
            {publishedWorld ? (
              <>
                <h2 className="rpg-visually-hidden" id="rpg-lore-overlay-title">
                  {publishedWorld.title} world lore
                </h2>
                <Suspense fallback={<p className="rpg-world-lore-loading" role="status">Loading published world lore…</p>}>
                  <RpgWorldEditorShell
                    backLabel="Back to Play"
                    isInPlay
                    onBack={closeWorldLore}
                    onPlay={closeWorldLore}
                    runtimeLoreCards={runtimeLoreCards}
                    world={publishedWorld}
                    worldId={publishedWorld.id}
                  />
                </Suspense>
              </>
            ) : (
              <>
                <header className="rpg-lore-overlay-heading">
              <div>
                <p className="eyebrow">Campaign bible</p>
                <h2 id="rpg-lore-overlay-title">{selectedSessionSummary.title}</h2>
                <p>{selectedSessionSummary.location} · known world lore and discovered dossiers</p>
              </div>
              <button className="rpg-secondary-button" type="button" onClick={closeWorldLore}>
                Back to Play
              </button>
            </header>
                <div className="rpg-lore-overlay-content">
              {worldLoreQuery.isPending && selectedSessionSummary.worldId ? (
                <div className="rpg-world-lore-loading" role="status">
                  Loading published world lore…
                </div>
              ) : null}
              {worldLoreQuery.isError && selectedSessionSummary.worldId ? (
                <div className="rpg-world-catalog-error" role="alert">
                  Published world lore could not be loaded. Showing discovered Campaign Bible pages.
                </div>
              ) : null}
              <RpgLorePanel
                labelledById="rpg-lore-overlay-title"
                panelId="rpg-lore-overlay-panel"
                role="region"
                sessionId={selectedSessionSummary.id}
              />
                </div>
              </>
            )}
          </div>
        </div>,
        document.body,
      ) : null}
    </>
  );
}
