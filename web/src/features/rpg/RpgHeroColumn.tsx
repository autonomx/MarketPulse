import { rpgTalkClient } from './api/rpgTalkClient';
import { RpgColumnSeparator } from './RpgColumnSeparator';
import { RpgPlayerRail } from './RpgPlayerRail';
import { speakTalk } from './rpgVoices';
import { HERO_WIDTH } from './useRpgColumnWidths';
import type { RpgPlay } from './useRpgPlay';

/** The hero's column: who they are, how they fare, who is with them, and the talk around them. */
export function RpgHeroColumn({ play }: { play: RpgPlay }) {
  const { loadout, screen, sessionId, state, story, talk, turn } = play;
  const listen = async (target: Parameters<typeof rpgTalkClient.listen>[1]) => {
    if (turn.isPending) return 'Wait for the turn to end.';
    const refused = await rpgTalkClient.listen(sessionId, target).catch(() => 'You could not listen just now.');
    turn.refreshAfterTurn();
    return refused;
  };
  return (
    <>
      <RpgPlayerRail
        activeQuests={state.activeQuests}
        className="rpg-rail-expanded"
        heroStats={state.heroStats}
        heroSummary={state.heroSummary}
        onOpenLevelChoice={() => screen.choosePanel('character', { character: 'abilities' })}
        onOpenQuests={() => screen.choosePanel('journal', { journal: 'quests' })}
        onApplyLoadoutAction={loadout.apply}
        onSelectCommand={play.selectCommand}
        partyMembers={state.partyMembers}
        sessionId={sessionId}
        scene={{
          place: state.selectedSessionSummary.location, moment: story.at(-1)?.interactionId ?? '',
          joining: Boolean(talk.chatter),
          busy: Boolean(play.fight) || loadout.feedback.isPending || turn.isRunning,
        }}
        onJoinTalk={(thread, addressee) => talk.join?.(addressee, thread.id)}
        onJoinChatter={talk.joinChatter}
        onCardAction={turn.playCard}
        onPlayTalk={(thread) => void speakTalk(sessionId, thread)}
        onListenTalk={listen}
        survival={state.survival}
      />
      {screen.isNarrow ? null : (
        <RpgColumnSeparator
          className="rpg-separator-hero" controls="rpg-hero-column"
          grows="right" label="Resize the hero column" max={HERO_WIDTH.max} min={HERO_WIDTH.min} value={screen.widths.hero}
          onChange={screen.widths.setHero} onReset={() => screen.widths.setHero(null)}
        />
      )}
    </>
  );
}
