import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { rpgWorldFixesClient } from './api/rpgWorldFixesClient';
import type { RpgWorldGenerationRun } from './api/rpgWorldLibraryClient';
import { generationErrorFeedback } from './rpgWorldGenerationStart';
import type { WorldRefusal } from './rpgWorldNextStep';

/** Has Omnix put right what a finished world is refused publication for, and follows it to its end. */
export function useWorldFix(
  run: RpgWorldGenerationRun | undefined, onEnded: () => Promise<void>, setRefusal: Dispatch<SetStateAction<WorldRefusal | null>>,
) {
  const queryClient = useQueryClient();
  const runId = run?.run_id ?? '';
  const queryKey = ['feature', 'rpg', 'world-fixes', runId];
  const { data: fixes } = useQuery({
    queryKey,
    queryFn: () => rpgWorldFixesClient.state(runId),
    enabled: Boolean(runId) && run?.status === 'review',
    refetchInterval: (query) => query.state.data?.running ? 2000 : false,
  });
  const fixing = fixes?.running ?? false;
  const ended = fixes?.result?.finished_at ?? '';
  /** The fix whose report was closed, or answered by a later press. */
  const [read, setRead] = useState('');

  const wasFixing = useRef(false);
  useEffect(() => {
    if (wasFixing.current && !fixing) void onEnded();
    wasFixing.current = fixing;
  }, [fixing, onEnded]);

  const fix = useMutation({
    mutationFn: () => rpgWorldFixesClient.start(runId),
    onSuccess: (state) => {
      setRefusal(null);
      queryClient.setQueryData(queryKey, state);
    },
    onError: (cause) => setRefusal((shown) => ({
      problems: [], ...shown, text: generationErrorFeedback(cause, 'That did not work. Try again.'), fixable: true,
    })),
  });

  return {
    closeReport: () => setRead(ended),
    fix,
    fixes,
    fixing,
    result: !fixing && ended !== read ? fixes?.result ?? null : null,
  };
}
