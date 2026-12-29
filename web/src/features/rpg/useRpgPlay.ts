import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { ApiError } from '../../api/client';
import { isJobActive } from '../../api/jobs';
import { rpgSessionClient, type RpgLoadoutActionRequest } from './api/rpgSessionClient';
import { buildRpgFight } from './rpgCombatState';
import { withSubmittedTurn } from './rpgTurnJobs';
import { showRpgTurnCharacter } from './rpgTurnUiStore';
import type { RpgCampaignEntry } from './rpgUiTypes';
import {
  buildSubmittedTurnStoryMessages, readStoredDeveloperTools, writeStoredDeveloperTools, type RpgFormValues,
} from './rpgWorkspaceSupport';
import { useRpgAddressee } from './useRpgAddressee';
import { useRpgAutoplay } from './useRpgAutoplay';
import { useRpgHermesAssist } from './useRpgHermesAssist';
import { useRpgPlayScreen } from './useRpgPlayScreen';
import { useRpgResumeAfterAway } from './useRpgResumeAfterAway';
import { useRpgTurnSubmission } from './useRpgTurnSubmission';
import { useRpgUnansweredTurn } from './useRpgUnansweredTurn';
import { useRpgWorkspaceReads } from './useRpgWorkspaceReads';

/** Hermes sequence tools and job ids are for developers; players see the story (RQ-7.1). */
function useDeveloperTools(): [boolean, () => void] {
  const [shown, setShown] = useState(readStoredDeveloperTools);
  return [shown, () => setShown((value) => {
    writeStoredDeveloperTools(!value);
    return !value;
  })];
}

/** A change to the pack or the sheet, run as a turn of its own. */
function useLoadoutAction(sessionId: string, onDone: () => void) {
  const { error, isError, isPending, mutate } = useMutation({
    mutationFn: (request: RpgLoadoutActionRequest) => rpgSessionClient.applyRpgLoadoutAction(sessionId, request),
    onSuccess: (done) => {
      showRpgTurnCharacter(sessionId, done.your_character ?? null);
      onDone();
    },
  });
  return { apply: (request: RpgLoadoutActionRequest) => mutate(request), feedback: { error, isError, isPending } };
}

/**
 * One campaign being played: what is read of it, the line being written and whom it is said to, the turn under way,
 * and what the player can do. The play screen's columns are each a view of this.
 */
export function useRpgPlay(campaign: RpgCampaignEntry, callbacks: Parameters<typeof useRpgWorkspaceReads>[1]) {
  const sessionId = campaign.id;
  const queryClient = useQueryClient();
  const screen = useRpgPlayScreen();
  const [developerTools, toggleDeveloperTools] = useDeveloperTools();
  const reads = useRpgWorkspaceReads(campaign, callbacks);
  const { state } = reads;

  const {
    register, handleSubmit, reset, setFocus, setValue, getValues,
    formState: { errors },
  } = useForm<RpgFormValues>({ defaultValues: { sessionId, command: '' } });
  const talk = useRpgAddressee(state.here, sessionId, () => setFocus('command'), state.storyMessages.at(-1)?.interactionId);

  const turn = useRpgTurnSubmission(sessionId, reads, () => reset({ sessionId, command: '' }));
  const { refreshAfterTurn } = turn;
  useRpgResumeAfterAway(sessionId, campaign.lastPlayedMs, refreshAfterTurn);
  useRpgUnansweredTurn(sessionId, state.storyMessages, reads.refetchCampaign, (words) => {
    refreshAfterTurn();
    if (getValues('command').trim() === words) setValue('command', ''); // taken: not to be sent again
  });
  const loadout = useLoadoutAction(sessionId, refreshAfterTurn);
  const hermes = useRpgHermesAssist({
    selectedLiveSessionId: sessionId, selectedSessionSummary: state.selectedSessionSummary, quickActions: state.quickActions,
    latestCompletedTurnJobId: turn.latestCompletedJobId, rpgJobs: state.rpgJobs, sceneSuggestions: reads.suggestions,
    onJobChanged: reads.refreshAll,
  });
  const autoplayJob = state.rpgJobs.find((job) => job.type === 'rpg.autoplay' && isJobActive(job.status));
  const autoplay = useRpgAutoplay({ activeJob: autoplayJob, onChanged: reads.refreshAll, sessionId });

  // The line typed goes to the one addressed, and joins the conversation chosen, once.
  const submitLine = handleSubmit((values) => {
    turn.submit({ ...values, addressee: talk.addressee, joining: talk.joining, chatter: talk.chatter }, {
      onError: (error) => {  // the conversation ended, or the hero moved: the strip shows it as it stands
        if (error instanceof ApiError && error.status === 409 && error.body.includes('rpg_talk_not_joinable')) {
          void queryClient.invalidateQueries({ queryKey: ['feature', 'rpg', 'around-you'] });
        }
      },
    });
    talk.spendJoining?.();  // the line that joins is sent once; then it is ordinary talk
  });

  return {
    campaign,
    sessionId,
    autoplay: { ...autoplay, isRunning: Boolean(autoplayJob) },
    developerTools,
    toggleDeveloperTools,
    fight: buildRpgFight(reads.session, state.heroSummary.name),
    hermes,
    line: { hasError: Boolean(errors.command), register, submit: submitLine },
    loadout,
    /** Their line is typed in the story. */
    pickPerson: (id: string) => {
      screen.closeSheet();
      talk.pick(id);
    },
    reads,
    screen,
    /** A command chosen from a panel or the rail waits in the composer for the player to send. */
    selectCommand: (command: string) => {
      setValue('command', command, { shouldDirty: true, shouldValidate: true });
      screen.closeSheet();
      if (!screen.isNarrow) requestAnimationFrame(() => setFocus('command'));
    },
    state,
    story: withSubmittedTurn(state.storyMessages, buildSubmittedTurnStoryMessages(
      turn.job, state.heroSummary.name, state.heroSummary.avatar, sessionId,
    )),
    talk,
    turn,
  };
}

export type RpgPlay = ReturnType<typeof useRpgPlay>;
