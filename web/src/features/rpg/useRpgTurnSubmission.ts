import { useEffect, useRef } from 'react';
import { useMutation } from '@tanstack/react-query';
import { ApiTimeoutError } from '../../api/client';
import { isJobActive } from '../../api/jobs';
import { useJob } from '../../shared/useJob';
import { rpgSessionClient } from './api/rpgSessionClient';
import { lastCompletedTurnJob, recoveredTurnJob, rollOffered } from './rpgTurnJobs';
import type { RpgRollOfferPreview } from './rpgUiTypes';
import {
  RPG_TURN_QUEUE_TIMEOUT_MS, isRpgTurnJobType, rpgTurnJobRequest, type PendingRpgTurnSubmission, type RpgFormValues,
} from './rpgWorkspaceSupport';
import type { RpgWorkspaceReads } from './useRpgWorkspaceReads';

/**
 * A turn sent as a job: queueing it, following its job until it settles, and finding the job again when the queue's
 * answer was lost. The campaign is read again once for each finished turn, whichever way it was heard of.
 */
export function useRpgTurnSubmission(sessionId: string, reads: RpgWorkspaceReads, onQueued: () => void) {
  const { rpgJobs } = reads.state;
  const { refetchJobs, refreshAll, refreshForTurnJob } = reads;
  const refreshedJobRef = useRef<string | null>(null);
  const pendingRef = useRef<PendingRpgTurnSubmission | null>(null);

  const latestCompletedJobId = lastCompletedTurnJob(rpgJobs, sessionId)?.id;
  useEffect(() => {
    if (!latestCompletedJobId || refreshedJobRef.current === latestCompletedJobId) return;
    refreshedJobRef.current = latestCompletedJobId;
    void refreshForTurnJob();
  }, [latestCompletedJobId, refreshForTurnJob]);

  // After a turn run outside the composer's job (an undo, a return to a save point, coming back after time away).
  const refreshAfterTurn = () => {
    if (mutation.isError) mutation.reset(); // an earlier turn's failure is no longer the news
    void refreshAll();
  };
  const mutation = useMutation({
    mutationFn: (values: RpgFormValues) => rpgSessionClient.submitTurnJob(
      rpgTurnJobRequest(values.sessionId || sessionId, values),
      {
        timeoutMs: RPG_TURN_QUEUE_TIMEOUT_MS,
        timeoutMessage: 'The RPG turn queue request is taking longer than expected. The workspace will keep checking the RPG job queue for this turn.',
      },
    ),
    onMutate: (values) => {
      pendingRef.current = {
        command: values.command.trim(), sessionId: values.sessionId || sessionId, submittedAt: Date.now(),
      };
    },
    onSuccess: () => {
      onQueued();
      refreshAfterTurn(); // the hero, the place and the pack as the turn left them
    },
    onError: refreshAfterTurn, // the turn may have been taken with its answer lost
  });

  // Polled until the turn's job settles; a finished turn is not fetched again.
  const { data: followed } = useJob(mutation.data?.id, { intervalMs: 1500 });
  const followedDoneId = followed && isRpgTurnJobType(followed.type) && followed.status === 'completed' ? followed.id : undefined;
  useEffect(() => {
    if (!followedDoneId || refreshedJobRef.current === followedDoneId) return;
    refreshedJobRef.current = followedDoneId;
    void Promise.all([refreshForTurnJob(), refetchJobs()]);
  }, [followedDoneId, refetchJobs, refreshForTurnJob]);

  const queued = mutation.data;
  const recovered = recoveredTurnJob(rpgJobs, pendingRef.current);
  const job = queued ? followed ?? rpgJobs.find((row) => row.id === queued.id) ?? queued : recovered;
  const failed = job ? ['failed', 'canceled', 'stale'].includes(job.status) : false;
  const isReconciling = Boolean(mutation.error instanceof ApiTimeoutError && !job);
  const isWaiting = mutation.isPending || isReconciling;
  // The queue's own failure is news only while no job of the turn has been found and none is still looked for.
  const queueFailed = mutation.isError && !isReconciling && !(!queued && recovered);

  const status = () => {
    if (mutation.isPending) return 'queueing';
    if (failed) return 'error';
    if (job) return job.status;
    if (isReconciling) return 'reconciling';
    return mutation.isError ? 'error' : 'ready';
  };

  return {
    error: queueFailed ? mutation.error : null,
    failed,
    failureMessage: failed ? `RPG turn ${job?.status}: ${job?.error?.message ?? 'The turn did not produce a response.'}` : '',
    isPending: mutation.isPending,
    isReconciling,
    /** The turn is being queued, or its lost job is still looked for. */
    isWaiting,
    isRunning: isWaiting || Boolean(job && isJobActive(job.status)),
    job,
    latestCompletedJobId,
    queueFailed,
    refreshAfterTurn,
    submit: mutation.mutate,
    submitStatus: status(),
    /** Plays a card the game made as a turn; none while a turn is under way. */
    playCard: mutation.isPending ? undefined : (command: string, card: Record<string, unknown>) => {
      mutation.mutate({ sessionId, command, card });
    },
    /** Roll waits while a turn is on its way. */
    roll: isWaiting ? undefined : (offer: RpgRollOfferPreview) => rollOffered(mutation.mutate, sessionId, offer),
  };
}
