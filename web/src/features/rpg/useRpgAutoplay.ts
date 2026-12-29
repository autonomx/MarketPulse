import { useMutation } from '@tanstack/react-query';
import { omnixApiClient } from '../../api/client';

/** Starts the developer's autoplay job for a campaign, or stops the one running. */
export function useRpgAutoplay({ activeJob, onChanged, sessionId }: {
  activeJob: { id: string; status: string } | undefined;
  onChanged: () => Promise<void>;
  sessionId: string | null;
}) {
  const mutation = useMutation({
    mutationFn: () => {
      if (activeJob) return omnixApiClient.cancelJob(activeJob.id, 'Stopped from the RPG workspace autoplay control.');
      return omnixApiClient.createJob({
        module: 'rpg',
        type: 'rpg.autoplay',
        resource_class: 'gpu:llm',
        priority: 0,
        input_ref: sessionId ? { session_id: sessionId } : null,
        input_payload: { determinism_policy: 'replay_preserving', source: 'rpg-workspace', turn_budget: 10 },
        stages: [
          { id: 'load-session', label: 'Load RPG session', resource_class: 'cpu', status: 'queued' },
          { id: 'plan-turns', label: 'Plan deterministic turns', resource_class: 'gpu:llm', status: 'queued' },
          { id: 'run-turns', label: 'Run autoplay turns', resource_class: 'cpu', status: 'queued' },
          { id: 'write-report', label: 'Write autoplay report', resource_class: 'cpu', status: 'queued' },
        ],
      });
    },
    onSuccess: onChanged,
  });
  const statusLabel = mutation.isPending
    ? 'Updating autoplay…'
    : mutation.isError
      ? 'Autoplay control failed.'
      : activeJob ? `${activeJob.status} • ${activeJob.id}` : 'Off';
  return { isPending: mutation.isPending, statusLabel, toggle: () => mutation.mutate() };
}
