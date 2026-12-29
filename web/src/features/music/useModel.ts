import { useMutation, useQueryClient } from '@tanstack/react-query';
import { musicClient, musicKeys, type EngineView } from './api/musicClient';
import { useEngine, useEngines, useRefresh } from './useMusic';

/** The states in which music has the graphics card, so that chat replies may come without a voice. */
const HOLDS_THE_CARD = new Set(['holding', 'loading', 'ready', 'making']);

/** The music model, which only its owner's button loads. */
export function useModel() {
  const refresh = useRefresh();
  const queryClient = useQueryClient();
  const engine = useEngine().data;
  const mayLoad = useEngines().data?.may_choose === true;
  const change = useMutation({
    mutationFn: (loaded: boolean) => (loaded ? musicClient.loadModel() : musicClient.unloadModel()),
    onSuccess: (health) => queryClient.setQueryData<EngineView>(musicKeys.engine, (now) => (now ? { ...now, health } : now)),
    onSettled: refresh,
  });
  const held = HOLDS_THE_CARD.has(engine?.health.state ?? '');
  const waiting = !held && Boolean(engine?.health.wanted);
  return {
    engine, mayLoad, held, waiting,
    /** Nobody loaded it, so what is asked for waits. */
    idle: Boolean(engine) && !held && !waiting,
    load: () => change.mutate(true), unload: () => change.mutate(false), busy: change.isPending, error: change.error,
  };
}
