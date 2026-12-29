import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { musicClient, musicKeys, type HeardSound, type MusicRequest, type MusicTake, type SongFilter } from './api/musicClient';
import { watchProgress } from './progress';

const UNFINISHED_MS = 2_000;
const ENGINE_MS = 5_000;
/** What an engine stays in until somebody does something. */
const SETTLED = new Set(['empty', 'off']);

export const isUnfinished = (take: MusicTake): boolean => take.state === 'waiting' || take.state === 'making';

const isReading = (heard: HeardSound | undefined): boolean => heard?.words_state === 'waiting' || heard?.words_state === 'making';

const unfinished = (requests: MusicRequest[] | undefined): number => (requests ?? []).reduce((count, request) => count + request.takes.filter(isUnfinished).length, 0);

/** The requests with takes to listen to or wait for, asked for again while one is being made. */
export function useRequests(songId = '') {
  const queryClient = useQueryClient();
  const queryKey = [...musicKeys.requests, songId];
  return useQuery({
    queryKey,
    queryFn: async () => {
      const before = unfinished(queryClient.getQueryData(queryKey));
      const requests = await musicClient.requests(songId);
      watchProgress(requests.flatMap((request) => request.takes));
      // A take that ended may be a version already: a trim and an upload are kept at once.
      if (unfinished(requests) < before) void queryClient.invalidateQueries({ predicate: ({ queryKey: key }) => key[1] === 'music' && ['song', 'songs', 'storage', 'heard'].includes(String(key[2])) });
      return requests;
    },
    refetchInterval: (query) => (unfinished(query.state.data) ? UNFINISHED_MS : false),
  });
}

/** How a recording sounds and what is sung in it, asked for again while its words are being read. */
export function useHeard(versionId: string) {
  const queryClient = useQueryClient();
  const queryKey = musicKeys.heard(versionId);
  return useQuery({
    queryKey,
    queryFn: async () => {
      const before = queryClient.getQueryData<HeardSound>(queryKey);
      const heard = await musicClient.heard(versionId);
      // The words that were read are the song's own.
      if (isReading(before) && !isReading(heard)) void queryClient.invalidateQueries({ predicate: ({ queryKey: key }) => key[1] === 'music' && key[2] === 'song' });
      return heard;
    },
    enabled: Boolean(versionId), retry: false,
    refetchInterval: (query) => (isReading(query.state.data) ? UNFINISHED_MS : false),
  });
}

/** The engine and where it stands, asked for more often while the model is being loaded or used. */
export function useEngine(busy = false) {
  return useQuery({ queryKey: musicKeys.engine, queryFn: () => musicClient.engine(),
    refetchInterval: (query) => (busy || query.state.data?.health.wanted || SETTLED.has(query.state.data?.health.state ?? 'empty') === false ? ENGINE_MS : 6 * ENGINE_MS) });
}

/** The models that songs can be made with, and what each needs. */
export function useEngines() {
  return useQuery({ queryKey: musicKeys.engines, queryFn: () => musicClient.engines(), retry: false, refetchInterval: 6 * ENGINE_MS });
}

export function useProjects() {
  return useQuery({ queryKey: musicKeys.projects, queryFn: () => musicClient.projects() });
}

export function useStorage() {
  return useQuery({ queryKey: musicKeys.storage, queryFn: () => musicClient.storage() });
}

/** The styles that were learnt or are being learnt, asked for again while one is on its way. */
export function useStyles() {
  return useQuery({
    queryKey: musicKeys.styles, queryFn: () => musicClient.styles(),
    refetchInterval: (query) => (query.state.data?.styles.some((style) => style.state === 'waiting' || style.state === 'making') ? ENGINE_MS : false),
  });
}

export function useSongs(filter: SongFilter) {
  return useInfiniteQuery({
    queryKey: [...musicKeys.songs, filter],
    queryFn: ({ pageParam }) => musicClient.songs(filter, pageParam),
    initialPageParam: '',
    getNextPageParam: (page) => page.next_cursor || undefined,
    // A cover is being painted.
    refetchInterval: (query) => (query.state.data?.pages.some((page) => page.items.some((song) => song.cover_state === 'making')) ? ENGINE_MS : false),
  });
}

export function useSong(songId: string, busy = false) {
  return useQuery({ queryKey: musicKeys.song(songId), queryFn: () => musicClient.song(songId),
    refetchInterval: (query) => (busy || query.state.data?.song.cover_state === 'making' ? ENGINE_MS : false) });
}

/** Exports, backups and restores. One that ends changes the space used and, for a restore, the library. */
export function useExports() {
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: musicKeys.exports,
    queryFn: async () => {
      const running = (list: Awaited<ReturnType<typeof musicClient.exports>> | undefined) => (list ?? []).filter((file) => file.state === 'waiting' || file.state === 'making').length;
      const before = running(queryClient.getQueryData(musicKeys.exports));
      const files = await musicClient.exports();
      if (running(files) < before) for (const key of [musicKeys.storage, musicKeys.projects, musicKeys.songs]) void queryClient.invalidateQueries({ queryKey: key });
      return files;
    },
    refetchInterval: (query) => (query.state.data?.some((file) => file.state === 'waiting' || file.state === 'making') ? UNFINISHED_MS : false),
  });
}

/** Ask again for everything the studio shows, after something was changed. */
export function useRefresh(): () => void {
  const queryClient = useQueryClient();
  return useCallback(() => { void queryClient.invalidateQueries({ queryKey: musicKeys.all }); }, [queryClient]);
}
