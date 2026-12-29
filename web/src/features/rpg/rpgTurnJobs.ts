// The queued job of a turn: finding it, its lines in the story, and playing the roll the game offered.
import { ApiError } from '../../api/client';
import type { RpgJob, RpgRollOfferPreview } from './rpgUiTypes';
import {
  RPG_TURN_RECOVERY_WINDOW_MS, isRpgTurnJobType, timestampMs, type PendingRpgTurnSubmission, type RpgFormValues,
} from './rpgWorkspaceSupport';

type RpgTurnMutate = (values: RpgFormValues, options?: { onError?: (error: unknown) => void }) => void;

/** Roll (dice.md, Q-124): the roll the game showed is played as its card. A roll shown for an earlier moment is
 * refused; the line is asked again, so the player rolls against the numbers as they now stand. */
export function rollOffered(mutate: RpgTurnMutate, sessionId: string, offer: RpgRollOfferPreview): void {
  mutate({ sessionId, command: offer.command, card: offer.card }, {
    onError: (error) => {
      if (error instanceof ApiError && error.status === 409 && error.body.includes('stale_card') && offer.command) {
        mutate({ sessionId, command: offer.command });
      }
    },
  });
}

/** The story with the submitted turn's lines its log does not hold yet. */
export function withSubmittedTurn<Line extends { interactionId?: string; text: string }>(story: Line[], submitted: Line[]): Line[] {
  const missing = submitted.filter((line) => !story.some((message) => (
    (line.interactionId && line.interactionId === message.interactionId) || line.text === message.text
  )));
  return missing.length ? [...story, ...missing].slice(-40) : story;
}

/** The campaign's newest finished turn. */
export function lastCompletedTurnJob(jobs: RpgJob[], sessionId: string): RpgJob | undefined {
  return jobs
    .filter((job) => isRpgTurnJobType(job.type) && job.status === 'completed' && job.input_ref?.session_id === sessionId)
    .sort((left, right) => right.updated_at.localeCompare(left.updated_at))[0];
}

/** The job of a turn whose queue request never answered: the same line of the same campaign, made about then. */
export function recoveredTurnJob(jobs: RpgJob[], pending: PendingRpgTurnSubmission | null): RpgJob | undefined {
  if (!pending) return undefined;
  const [recoveryStart, recoveryEnd] = [pending.submittedAt - 5_000, pending.submittedAt + RPG_TURN_RECOVERY_WINDOW_MS];
  return jobs
    .filter((job) => {
      const sessionId = typeof job.input_ref?.session_id === 'string' ? job.input_ref.session_id : '';
      const command = typeof job.input_payload?.command === 'string' ? job.input_payload.command.trim() : '';
      const createdAt = timestampMs(job.created_at);
      return isRpgTurnJobType(job.type)
        && sessionId === pending.sessionId
        && command === pending.command
        && (!createdAt || (createdAt >= recoveryStart && createdAt <= recoveryEnd));
    })
    .sort((left, right) => timestampMs(right.created_at) - timestampMs(left.created_at))[0];
}
