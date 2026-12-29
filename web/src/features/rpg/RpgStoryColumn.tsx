import { FeatureSubmitFeedback, FeatureValidationMessage } from '../../shared/FeatureSubmitFeedback';
import { RpgActionComposer } from './RpgActionComposer';
import { RpgCombatSurface } from './RpgCombatSurface';
import { RpgDeveloperTools } from './RpgDeveloperTools';
import { aimedOnTheGrid } from './rpgGridAiming';
import { rpgLocalMap } from './rpgLocalMap';
import { RpgMusic } from './sceneMusic/RpgMusic';
import { RpgStoryScene } from './RpgStoryScene';
import { RpgTacticalGrid } from './RpgTacticalGrid';
import { useRpgFailureInLog } from './rpgTurnUiStore';
import type { RpgPlay } from './useRpgPlay';

/** The fight on, with its grid when the hero stands on a local map; nothing in peace. */
function FightStage({ play }: { play: RpgPlay }) {
  const { fight, reads, sessionId, state, turn } = play;
  if (!fight) return null;
  const map = rpgLocalMap(reads.session, state.selectedSessionSummary.id);
  return (
    <>
      <RpgCombatSurface fight={fight} />
      {map.mapInstanceId ? (
        <RpgTacticalGrid heroName={map.heroName} mapInstanceId={map.mapInstanceId} playerActorId={map.playerActorId}
          sessionId={sessionId} onCommand={turn.isReconciling ? undefined : turn.playCard} />
      ) : null}
    </>
  );
}

/** The line the player writes. */
function Composer({ play }: { play: RpgPlay }) {
  const { line, screen, sessionId, talk, turn } = play;
  return (
    <RpgActionComposer
      commandRegistration={line.register('command', { required: true })}
      hasCommandError={line.hasError}
      isPending={turn.isWaiting}
      liveSessionId={sessionId}
      onAskGameMaster={() => screen.choosePanel('game-master', { gameMaster: 'ask' })}
      onQuickAction={(action) => {
        if (aimedOnTheGrid(action.card)) return;  // it wants a place: the grid in the story asks for it
        if (!action.card) play.selectCommand(action.command);
        else turn.submit({ sessionId, command: action.command, card: action.card });
      }}
      onSubmit={line.submit}
      onTurnApplied={turn.refreshAfterTurn}
      quickActions={play.hermes.responseOptions}
      talk={talk}
      selectedSessionId={sessionId}
      sessionRegistration={line.register('sessionId')}
    />
  );
}

/** What went wrong with the line, or that its turn is still being looked for. */
function TurnFeedback({ play }: { play: RpgPlay }) {
  const { developerTools, line, sessionId, turn } = play;
  const failureInLog = useRpgFailureInLog(sessionId);
  return (
    <>
      <FeatureValidationMessage show={line.hasError} message="Type what you want to do first." />
      <FeatureValidationMessage show={turn.failed} message={turn.failureMessage} />
      <FeatureSubmitFeedback
        error={turn.error}
        errorPrefix="Your turn"
        isError={turn.queueFailed && !failureInLog}
        isPending={turn.isReconciling}
        jobId={turn.failed || !developerTools ? undefined : turn.job?.id}
        pendingMessage="Still checking on your turn…" successPrefix="Turn job"
      />
    </>
  );
}

/** The story, the fight on it, and the line the player writes next. */
export function RpgStoryColumn({ play }: { play: RpgPlay }) {
  const { developerTools, hermes, state } = play;
  return (
    // A section, not <main>: the app shell's canvas is the page's main region (RQ-7.6, axe).
    <section className="rpg-center-stage" aria-label="Story scene and actions" id="rpg-story-column">
      <RpgMusic campaignId={play.sessionId} cues={state.musicCues} />
      <RpgStoryScene
        developerTools={developerTools}
        onRoll={play.turn.roll}
        placeState={state.placeState}
        scene={state.scene}
        settlementWorks={state.settlementWorks}
        recentEvents={state.recentEvents}
        selectedSessionSummary={state.selectedSessionSummary}
        stage={play.fight ? <FightStage play={play} /> : null}
        storyLoaded={play.reads.isLoaded}
        storyMessages={play.story}
        timeLabel={state.worldStateRows.find((row) => row.label === 'Day / Time')?.value}
      >
        <Composer play={play} />
        <TurnFeedback play={play} />
      </RpgStoryScene>

      {developerTools ? (
        <RpgDeveloperTools
          activeJob={hermes.activeHermesSequenceJob}
          executionResult={null}
          isPending={hermes.hermesSequenceJobMutation.isPending}
          onJobAction={(action) => hermes.hermesSequenceJobMutation.mutate(action)}
        />
      ) : null}
    </section>
  );
}
