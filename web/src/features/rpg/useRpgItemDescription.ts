import { useQuery } from '@tanstack/react-query';
import { api } from './api/gateway';

const ASK_AGAIN_MS = 3000;

export interface RpgItemDescription {
  /** The words the model wrote for it, once ready; empty until then, or when there are none. */
  description: string;
  /** True while they are being written: the card says so, and asks again. */
  pending: boolean;
}

export const rpgItemDescriptionQueryKey = (sessionId: string, itemId: string) =>
  ['feature', 'rpg', 'item-description', sessionId, itemId];

/**
 * A thing's description written once for its world (roadmap §7 Q-129), for a thing that came with none: asked for
 * the first time it is shown, and asked again while it is being written. ``needed`` false (it has its own) asks
 * nothing.
 */
export function useRpgItemDescription(sessionId: string, itemId: string, needed: boolean): RpgItemDescription {
  const query = useQuery({
    queryKey: rpgItemDescriptionQueryKey(sessionId, itemId),
    queryFn: async () => {
      const { data, error } = await api.GET('/api/rpg/sessions/{session_id}/items/{item_id}/description', {
        params: { path: { session_id: sessionId, item_id: itemId } },
      });
      if (error || !data) throw new Error('item_description_unavailable');
      return { description: data.description, pending: data.pending };
    },
    enabled: Boolean(needed && sessionId && itemId),
    refetchInterval: (current) => (current.state.data?.pending ? ASK_AGAIN_MS : false),
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
  });
  return query.data ?? { description: '', pending: false };
}
