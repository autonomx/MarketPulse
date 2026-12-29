/** What can be done with the world's own images: made, made again, chosen or not, and their prompts written again. */

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { rpgWorldImageClient, type RpgWorldImageTarget } from './api/rpgWorldImageClient';
import { picturesCount, worldImagesKey } from './rpgWorldPictures';

const wordsOf = (cause: unknown, otherwise: string) => (cause instanceof Error ? cause.message : otherwise);

export function useRpgWorldImageActions(worldId: string, provider: string) {
  const queryClient = useQueryClient();
  const [feedback, setFeedback] = useState('');
  const [prompts, setPrompts] = useState<Record<string, string>>({});
  const [look, setLook] = useState({ style: 'concept art', width: 768, height: 768 });

  const refresh = () => Promise.all([
    queryClient.invalidateQueries({ queryKey: worldImagesKey(worldId) }),
    queryClient.invalidateQueries({ queryKey: ['feature', 'rpg', 'world-authoring-workspace'] }),
    queryClient.invalidateQueries({ queryKey: ['feature', 'rpg', 'world-authoring-manifest', worldId] }),
  ]);
  const promptOf = (target: RpgWorldImageTarget) => prompts[target.target_id] ?? target.suggested_prompt;
  const settings = { provider_id: provider, ...look };

  const generate = useMutation({
    /** `isFresh`: painted anew even where the same picture was painted before. */
    mutationFn: ({ targets, isFresh }: { targets: RpgWorldImageTarget[]; isFresh: boolean }) => rpgWorldImageClient.generate(worldId, {
      target_ids: targets.map((target) => target.target_id),
      prompts: Object.fromEntries(targets.map((target) => [target.target_id, promptOf(target)])),
      ...settings,
      no_cache: isFresh,
    }),
    onSuccess: async (result) => {
      setFeedback(`${picturesCount(result.jobs.length)} in line to be made.`);
      await refresh();
    },
    onError: (cause) => setFeedback(wordsOf(cause, 'The images could not be sent to be made.')),
  });

  const remake = useMutation({
    mutationFn: (target: RpgWorldImageTarget) => rpgWorldImageClient.regenerate(worldId, target.target_id, {
      prompt: promptOf(target), ...settings, no_cache: true,
    }),
    onSuccess: async () => {
      setFeedback('1 image in line to be made.');
      await refresh();
    },
    onError: (cause) => setFeedback(wordsOf(cause, 'The image could not be sent to be made.')),
  });

  /** An image used in play, or none of them. */
  const choose = useMutation({
    mutationFn: ({ target, assetId }: { target: RpgWorldImageTarget; assetId: string | null }) => rpgWorldImageClient.update(
      worldId, target.target_id, assetId ? { review_state: 'approved', active_asset_id: assetId } : { review_state: 'rejected' },
    ),
    onSuccess: async (_result, { assetId }) => {
      setFeedback(assetId ? 'That image is used now.' : 'That image won’t be used.');
      await refresh();
    },
    onError: (cause) => setFeedback(wordsOf(cause, 'The choice could not be saved.')),
  });

  const rewritePrompts = useMutation({
    mutationFn: (targetIds: string[]) => rpgWorldImageClient.regeneratePrompts(worldId, { target_ids: targetIds }),
    onSuccess: async (_result, targetIds) => {
      setPrompts((current) => Object.fromEntries(Object.entries(current).filter(([targetId]) => !targetIds.includes(targetId))));
      setFeedback(`${picturesCount(targetIds.length, 'prompt')} written again.`);
      await refresh();
    },
    onError: (cause) => setFeedback(wordsOf(cause, 'The prompts could not be written again.')),
  });

  return {
    feedback, look, setLook, promptOf, generate, remake, choose, rewritePrompts,
    setPrompt: (targetId: string, prompt: string) => setPrompts((current) => ({ ...current, [targetId]: prompt })),
  };
}

export type RpgWorldImageActions = ReturnType<typeof useRpgWorldImageActions>;
