import { Text } from '@mantine/core';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { errorText, musicClient, musicKeys, type EngineView } from './api/musicClient';
import { useEngines, useRefresh } from './useMusic';

/** The model that changes a singer comes and goes with each song. For several songs its owner can load it to stay. */
export function SingerModel({ singer }: { singer: EngineView['health']['singer'] }) {
  const refresh = useRefresh();
  const queryClient = useQueryClient();
  const mayLoad = useEngines().data?.may_choose === true;
  const change = useMutation({
    mutationFn: (loaded: boolean) => (loaded ? musicClient.loadSinger() : musicClient.unloadSinger()),
    onSuccess: (health) => queryClient.setQueryData<EngineView>(musicKeys.engine, (now) => (now ? { ...now, health } : now)),
    onSettled: refresh,
  });
  if (!singer.installed || (!mayLoad && !singer.wanted)) return null;
  const standing = singer.wanted ? (singer.loaded ? 'The singer is loaded and stays for your next songs.' : 'The singer is being loaded.')
    : singer.note || 'The singer is loaded for each song and leaves after it. To change several songs, load it once.';
  return (
    <div className="music-row">
      {mayLoad ? <button type="button" className="music-outline" disabled={change.isPending} onClick={() => change.mutate(!singer.wanted)}>{singer.wanted ? 'Unload singer' : 'Load singer'}</button> : null}
      <Text size="xs" className="music-quiet" role="status">{standing}</Text>
      {change.error ? <Text size="xs" role="alert">{errorText(change.error)}</Text> : null}
    </div>
  );
}
