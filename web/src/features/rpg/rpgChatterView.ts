import { useQuery } from '@tanstack/react-query';
import { rpgChatterClient, type RpgChatterView } from './api/rpgChatterClient';

export function chatterQueryKey(sessionId: string) {
  return ['feature', 'rpg', 'chatter', sessionId] as const;
}

/** The card's last conversations, and what the settings show of chatter. */
export function useRpgChatterView(sessionId: string): RpgChatterView | undefined {
  return useQuery({
    queryKey: chatterQueryKey(sessionId),
    queryFn: () => rpgChatterClient.view(sessionId),
    enabled: Boolean(sessionId),
    retry: false,  // the card stands without it, and asks again at the next turn
  }).data;
}

const PAUSED: Record<string, string> = {
  limit: 'the model’s limit was reached', slow: 'the model took too long', unanswered: 'the model didn’t answer',
};

/** Why nobody talks though it is on; nothing when all is well. */
export function chatterTrouble(view: RpgChatterView | undefined): string {
  if (!view) return '';
  if (!view.model.ready) return 'Nobody chats yet: no language model is set up.';
  if (view.model.cannot_stop) {
    return 'Off with this model: it runs on your own computer and can’t be stopped in the middle, so your turns would wait for it.';
  }
  if (view.ceiling && view.ceiling.used >= view.ceiling.limit) return `Resting: your ${view.ceiling.limit} for this hour are used up.`;
  if (view.pause) return `Paused: ${PAUSED[view.pause.why] ?? PAUSED.unanswered}.`;
  return '';
}
