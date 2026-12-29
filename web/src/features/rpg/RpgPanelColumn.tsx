import type { useRpgTableTheme } from './useRpgTableTheme';
import { RpgColumnSeparator } from './RpgColumnSeparator';
import { RpgPlayPanelContent } from './RpgPlayPanelContent';
import { RpgPlayPanels } from './RpgPlayPanels';
import { RpgWorldRail } from './RpgWorldRail';
import { PANEL_WIDTH } from './useRpgColumnWidths';
import type { RpgPlay } from './useRpgPlay';

/** The place the hero is in: the map, who is here, and the platform's work for developers. */
function WorldHere({ play }: { play: RpgPlay }) {
  const { autoplay, reads, state } = play;
  return (
    <RpgWorldRail
      developerTools={play.developerTools}
      autoplayRunning={autoplay.isRunning}
      autoplayStatusLabel={autoplay.statusLabel}
      className="rpg-rail-expanded"
      checkpointSummary={state.checkpointSummary}
      here={state.here}
      isAutoplayPending={autoplay.isPending}
      isRefreshingJobs={reads.isRefreshing}
      jobCards={state.jobCards}
      onRefreshJobs={() => void reads.refreshAll()}
      onPickPerson={play.pickPerson}
      onCardAction={play.turn.playCard}
      onSelectCommand={play.selectCommand}
      onToggleAutoplay={autoplay.toggle}
      rpgAssets={state.rpgAssets}
      rpgJobCount={state.rpgJobs.length}
      selectedSessionSummary={state.selectedSessionSummary}
      worldStateRows={state.worldStateRows}
    />
  );
}

/** The panel open beside the story (or over it, as a sheet), and the bar that opens one. */
export function RpgPanelColumn({ play, tableTheme }: { play: RpgPlay; tableTheme: ReturnType<typeof useRpgTableTheme> }) {
  const { loadout, screen, selectCommand, sessionId, state, talk, turn } = play;
  const { playCard, refreshAfterTurn } = turn;
  return (
    <>
      {!screen.isNarrow && screen.openPanel ? (
        <RpgColumnSeparator
          className="rpg-separator-panel" controls="rpg-play-panel"
          grows="left" label="Resize the panel" max={PANEL_WIDTH.max} min={PANEL_WIDTH.min} value={screen.widths.panel}
          onChange={screen.widths.setPanel} onReset={() => screen.widths.setPanel(null)}
        />
      ) : null}
      <RpgPlayPanels
        focusOnOpen={screen.focusPanelOnOpen}
        icons={tableTheme.theme.kit?.icons}
        layout={screen.layout}
        open={screen.openPanel}
        onChange={(panel) => screen.choosePanel(panel)}
      >
        <RpgPlayPanelContent
          characterTab={screen.characterTab} gameMasterTab={screen.gameMasterTab} heroSummary={state.heroSummary}
          journal={{
            bestiary: state.bestiary, journalDetail: state.journalDetail, journalEntries: state.journalEntries,
            logEntries: state.narrativeLogEntries, quests: state.activeQuests, recentEvents: state.recentEvents,
            worldChanges: state.worldChanges, stories: state.storyCards, onStoryChanged: refreshAfterTurn,
            brokers: state.brokerCards, undertakings: state.undertakingCards, lifeStories: state.lifeStoryCards,
            oldStories: state.oldStories, papers: state.papers, sessionId,
            // A log action is a turn like any other: the card names the quest and what to do with it.
            onQuestAction: playCard,
          }}
          journalTab={screen.journalTab}
          loadout={{
            hotbarAbilities: state.hotbarAbilities,
            inventoryItems: state.inventoryItems,
            isApplyingLoadoutAction: loadout.feedback.isPending,
            onApplyLoadoutAction: loadout.apply,
            onSelectCommand: selectCommand,
            partyMembers: state.partyMembers,
            onCardAction: playCard && ((command, card) => { screen.closeSheet(); playCard(command, card); }),
            // A typed turn from the pack (selling): the story is where its outcome shows.
            onSubmitCommand: (command) => { screen.closeSheet(); turn.submit({ sessionId, command }); },
            selectedSessionId: sessionId,
          }}
          loadoutFeedback={loadout.feedback}
          onCardAction={playCard}
          onSelectCommand={selectCommand}
          onTurnApplied={refreshAfterTurn}
          panel={screen.openPanel} sessionId={sessionId} tableThemeFollows={tableTheme.worldTheme}
          survival={state.survival}
          world={{
            family: state.family, loreReturn: screen.loreReturn, npcRelationships: state.npcRelationships,
            partyMembers: state.partyMembers, politics: state.politics, talk: { ...talk, pick: play.pickPerson },
            worldStateRows: state.worldStateRows,
            follow: { following: state.following, sessionId, onChanged: refreshAfterTurn },
          }}
          worldHere={<WorldHere play={play} />}
        />
      </RpgPlayPanels>
    </>
  );
}
