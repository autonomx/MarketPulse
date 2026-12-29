import { useQuery } from '@tanstack/react-query';
import { api } from './api/gateway';

/**
 * Whether the play screen shows Prompts: the workspace's operator has switched the prompt inspector on, and this is
 * the operator (docs/rpg/design/takes-inspector-pacing-settings.md, 2.2). Off, or not theirs, nothing is offered.
 */
export function useRpgPromptInspector(enabled: boolean): boolean {
  const state = useQuery({
    enabled,
    queryKey: ['feature', 'rpg', 'prompt-inspector'],
    queryFn: async () => {
      const { data } = await api.GET('/api/rpg/prompt-inspector');
      return data ?? null;
    },
    retry: false,
    staleTime: 60_000,
  });
  return state.data?.enabled === true && state.data.operator === true;
}
