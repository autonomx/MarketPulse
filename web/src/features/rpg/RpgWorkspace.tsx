// What the play screen's components build on loads before them; RpgWorkspace.css (below) after their own styles.
import './rpgStyles';
import { RpgLoreLinksProvider } from './rpgLoreLinks';
import { RpgPicturesProvider } from './figures/pictures';
import { useState } from 'react';
import type { OmnixModuleDefinition } from '../../app/modules';
import { WorkspacePanel } from '../../design/primitives';
import { RpgStoryColumn } from './RpgStoryColumn';
import '../../design/motion.css';
import { RpgHeroColumn } from './RpgHeroColumn';
import { RpgLiveDataStatus } from './RpgLiveDataStatus';
import { RpgPanelColumn } from './RpgPanelColumn';
import { RpgSavePoints } from './RpgSavePoints';
import { RpgTableThemeNotice } from './RpgTableThemeNotice';
import { RpgWorkspaceHeader } from './RpgWorkspaceHeader';
import type { RpgCampaignEntry } from './rpgUiTypes';
import { useRpgPlay } from './useRpgPlay';
import { useRpgPromptInspector } from './useRpgPromptInspector';
import { useRpgTableTheme } from './useRpgTableTheme';
import './RpgWorkspace.css';

export interface RpgWorkspaceProps {
  module: OmnixModuleDefinition;
  /** The campaign the opening entered: the only one this screen reads. Another one is another workspace. */
  campaign: RpgCampaignEntry;
  /** The campaign could not be read, before it ever was. */
  onFailed: (error: unknown) => void;
  /** The campaign has been read: there is something to show. */
  onReady: () => void;
  onTitleScreen: () => void;
}

/** The play screen: the campaign's menu above its three columns, the hero, the story and the panels. */
export function RpgWorkspace({ module, campaign, onFailed, onReady, onTitleScreen }: RpgWorkspaceProps) {
  const [isHeroHidden, setIsHeroHidden] = useState(false);
  const [isLiveDataExpanded, setIsLiveDataExpanded] = useState(false);
  const play = useRpgPlay(campaign, { onFailed, onReady });
  const tableTheme = useRpgTableTheme(true, play.reads.table);
  const showsPrompts = useRpgPromptInspector(true);
  const { screen, sessionId, turn } = play;

  return (
    <RpgLoreLinksProvider onOpen={screen.openLore} sessionId={sessionId}><RpgPicturesProvider sessionId={sessionId}>
    <WorkspacePanel labelledBy="module-title" className="rpg-workstation" panelRef={screen.workstationRef} style={tableTheme.style}
      data={{ 'data-layout': screen.layout, ...tableTheme.attributes }}>
      <h2 id="module-title" className="workspace-module-heading">{module.label}</h2>
      <header className="rpg-unified-header" aria-label="Campaign menu header">
        <RpgSavePoints isPending={turn.isWaiting} liveSessionId={sessionId} onReturned={turn.refreshAfterTurn} />
        <RpgWorkspaceHeader
          isLiveDataExpanded={isLiveDataExpanded}
          isPlayerRailCollapsed={isHeroHidden}
          module={module}
          developerTools={play.developerTools}
          onOpenGameMaster={() => screen.choosePanel('game-master')}
          onOpenPrompts={showsPrompts ? () => screen.choosePanel('prompts') : undefined}
          onOpenSettings={() => screen.choosePanel('settings')}
          onOpenTableTheme={() => screen.choosePanel('settings')}
          onOpenVoices={() => screen.choosePanel('voices')}
          onTitleScreen={onTitleScreen}
          onToggleDeveloperTools={play.toggleDeveloperTools}
          onToggleLiveData={() => setIsLiveDataExpanded((value) => !value)}
          onTogglePlayerRail={() => setIsHeroHidden((value) => !value)}
          selectedSessionSummary={play.state.selectedSessionSummary}
          submitStatus={turn.submitStatus}
        />
      </header>

      <RpgTableThemeNotice label={tableTheme.theme.label} when={tableTheme.notice} />

      <RpgLiveDataStatus
        cards={play.reads.liveDataCards}
        expanded={isLiveDataExpanded}
        hideWhenCollapsed
        onExpandedChange={setIsLiveDataExpanded}
        showToggle={false}
      />

      <div className="rpg-dashboard-grid" data-hero={isHeroHidden ? 'hidden' : 'shown'} data-panel={screen.openPanel ? 'open' : 'folded'}
        style={screen.gridStyle}>
        {isHeroHidden ? null : <RpgHeroColumn play={play} />}
        <RpgStoryColumn play={play} />
        <RpgPanelColumn play={play} tableTheme={tableTheme} />
      </div>
    </WorkspacePanel>
    </RpgPicturesProvider></RpgLoreLinksProvider>
  );
}
