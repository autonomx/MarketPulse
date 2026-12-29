import { useMutation } from '@tanstack/react-query';
import { errorText, musicClient, type MusicSong } from './api/musicClient';
import { useRefresh } from './useMusic';

/** A song's own cover: the image generator paints it, and it can be stopped or taken off again. */
export function useCover(song: MusicSong) {
  const refresh = useRefresh();
  const make = useMutation({ mutationFn: (idea: string) => musicClient.makeCover(song.id, idea.trim()), onSettled: refresh });
  const remove = useMutation({ mutationFn: (waitingOnly: boolean) => musicClient.removeCover(song.id, waitingOnly), onSettled: refresh });
  const error = make.error ?? remove.error;
  return {
    make: (idea = '') => make.mutate(idea),
    stop: () => remove.mutate(true),
    remove: () => remove.mutate(false),
    busy: make.isPending || remove.isPending,
    making: song.cover_state === 'making',
    label: song.cover_url ? 'Paint another cover' : 'Paint a cover',
    problem: error ? errorText(error) : song.cover_state === 'failed' ? song.cover_message || 'The cover couldn’t be painted.' : '',
  };
}
