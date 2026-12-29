/**
 * The image model behind the World Forge's pictures: which one paints, whether it is loaded, and loading or freeing
 * it. A picture is painted only by a loaded model, and nothing loads one but the owner's asking, so the Images page
 * says which it is before anything is sent to be painted.
 */

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '../../api/errors';
import { unwrap } from '../../api/http';
import { api } from './api/gateway';
import type { components } from './api/generated';

type ImageModelStatus = components['schemas']['ImageModelStatusResponse'];

/** Where the chosen model stands. `unknown`: the service's answer couldn't be read, which blocks nothing. */
type RpgImageModelState =
  | 'checking' | 'unknown' | 'off' | 'stopped' | 'not-downloaded' | 'downloading' | 'loading' | 'unloaded' | 'loaded';

export interface RpgImageModel {
  state: RpgImageModelState;
  /** The model's provider key, sent with every picture asked for; empty until it is known. */
  provider: string;
  name: string;
  choices: Array<{ provider: string; name: string }>;
  /** Whether what is asked for now can be painted. */
  isReady: boolean;
  /** Whether it can paint after a drawing, as a map's backdrop is painted. */
  followsDrawings: boolean;
  isFreeing: boolean;
  problem: string;
  choose: (provider: string) => void;
  load: () => void;
  free: () => void;
}

const DEFAULT_PROVIDER = 'flux_klein';
const MODEL_KEY = ['feature', 'rpg', 'world-image-model'];
const BUSY_REFETCH_MS = 4_000;
/** The model may be loaded or freed elsewhere (Image Generation, a song). */
const IDLE_REFETCH_MS = 20_000;

/** The service's own sentence where it answered with one (how much memory is short); its bare codes say nothing. */
function problemWords(failure: Error | null, isLoad: boolean): string {
  if (!failure) return '';
  if (failure instanceof ApiError && failure.detail.includes(' ')) return failure.detail;
  return isLoad ? 'The image model could not be loaded. Open Image Generation to see why.' : 'The image model could not be freed.';
}

const providerKey = (value: string | null | undefined) => (value ?? '').replace(/^image:/, '');

function stateOf(status: ImageModelStatus | undefined, provider: string, isLoading: boolean): RpgImageModelState {
  if (isLoading) return 'loading';
  if (!status) return 'unknown';
  if (status.enabled === false) return 'off';
  if (status.state === 'unavailable') return 'stopped';
  const entry = status.models?.find((model) => providerKey(model.provider ?? model.key) === provider)
    ?? (providerKey(status.provider) === provider ? status : undefined);
  if (!entry) return 'unknown';
  if (entry.loaded) return 'loaded';
  if (entry.state === 'loading' || entry.state === 'downloading') return entry.state;
  if (entry.downloaded === false || entry.local_model?.complete === false) return 'not-downloaded';
  return 'unloaded';
}

/** `isPainting`: pictures wait or are being painted, so the model is looked at more often. */
export function useRpgImageModel(isPainting: boolean): RpgImageModel {
  const queryClient = useQueryClient();
  const [chosen, setChosen] = useState('');
  const query = useQuery({
    queryKey: MODEL_KEY,
    queryFn: (): Promise<ImageModelStatus> =>
      unwrap(api.GET('/api/image-generation/model/status', { params: { query: { provider: DEFAULT_PROVIDER } } })),
    refetchInterval: (state) => {
      const isBusy = state.state.data?.models?.some((model) => model.state === 'loading' || model.state === 'downloading');
      return isPainting || isBusy ? BUSY_REFETCH_MS : IDLE_REFETCH_MS;
    },
    retry: false,
  });
  const lookAgain = () => queryClient.invalidateQueries({ queryKey: MODEL_KEY });
  const load = useMutation({
    mutationFn: (provider: string) => unwrap(api.POST('/api/image-generation/model/ensure-loaded', { body: { provider } })),
    onSettled: lookAgain,
  });
  const free = useMutation({
    mutationFn: (provider: string) => unwrap(api.POST('/api/image-generation/model/unload', { body: { provider } })),
    onSettled: lookAgain,
  });

  const status = query.data;
  const choices = (status?.models ?? []).map((model) => {
    const provider = providerKey(model.provider ?? model.key);
    return { provider, name: model.label ?? model.model ?? provider };
  }).filter((model) => model.provider);
  const loaded = status?.models?.find((model) => model.loaded);
  // The model that is loaded is the one that can paint, unless the owner picked another.
  const provider = chosen || providerKey(loaded?.provider ?? loaded?.key) || (status ? providerKey(status.provider) || DEFAULT_PROVIDER : '');
  const state = query.isPending ? 'checking' : stateOf(status, provider, load.isPending);
  return {
    state,
    provider: state === 'unknown' ? chosen : provider,
    name: choices.find((choice) => choice.provider === provider)?.name ?? 'The image model',
    choices,
    isReady: state === 'loaded' || state === 'checking' || state === 'unknown',
    followsDrawings: status?.models?.find((model) => providerKey(model.provider ?? model.key) === provider)?.supports_image_to_image !== false,
    isFreeing: free.isPending,
    problem: problemWords(load.error, true) || problemWords(free.error, false),
    choose: (next) => { load.reset(); free.reset(); setChosen(next); },
    load: () => { free.reset(); load.mutate(provider || DEFAULT_PROVIDER); },
    free: () => { load.reset(); free.mutate(provider); },
  };
}
