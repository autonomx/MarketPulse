/** Starting World Forge: what a run is asked for unless its author says otherwise, and why one couldn't start. */

import { rpgWorldLibraryClient, RpgWorldGenerationRequestError } from './api/rpgWorldLibraryClient';

export const GENERATION_DEFAULTS = {
  depth: 'standard',
  starting_location: '',
  background_expansion: true,
  strategy: 'reuse_unchanged',
  replace_locked: false,
  directives: {},
  entity_manifest: {},
  generator_version: 'world-generator-v1',
  prompt_version: 'world-prompt-v1',
  provider_route: 'configured',
  model: 'configured',
};

/** Writes what the world still lacks; topics that are done and unchanged are kept. */
export const writeWorld = (worldId: string, mode: 'full' | 'stale' = 'full') => (
  rpgWorldLibraryClient.startGeneration(worldId, { ...GENERATION_DEFAULTS, scope: { mode } })
);

/** Writes these topics again, whether or not they changed. One that was edited since it was written is refused, never overwritten. */
export const rewriteTopics = (worldId: string, topicIds: string[]) => (
  rpgWorldLibraryClient.startGeneration(worldId, {
    ...GENERATION_DEFAULTS, strategy: 'force', scope: { mode: 'selected', topic_ids: topicIds },
  })
);

/** Goes on with a run. The world may have been edited since: a run can't go on over that, a new one can. */
export async function goOnWriting(worldId: string, resume: () => Promise<unknown>): Promise<unknown> {
  try {
    return await resume();
  } catch (cause) {
    if (cause instanceof Error && cause.message.includes('world_generation_retry_revision_conflict')) return await writeWorld(worldId);
    throw cause;
  }
}

export function generationErrorFeedback(cause: unknown, fallback: string): string {
  const message = cause instanceof Error ? cause.message : '';
  if (message.includes('world_forge_provider_and_model_required')) {
    return 'World generation needs an AI provider and model. Open Settings, choose a Default LLM provider and its model under AI Providers, save, then return here and generate the world.';
  }
  if (message.includes('generation_topics_locked')) {
    return 'Some of these topics were changed after they were written, so Omnix does not write over them. Open them and change them there.';
  }
  if (cause instanceof RpgWorldGenerationRequestError && cause.retryable) {
    if (cause.code === 'world_generation_database_authentication_failed') {
      return 'PostgreSQL is reachable, but Omnix’s database credential was rejected. Refresh the protected credential and restart Omnix; completed topics remain safe.';
    }
    if (cause.code !== 'world_generation_database_unavailable') return cause.message;
    return 'World generation is paused because Omnix cannot reach PostgreSQL. Completed topics remain safe. Restore database connectivity, then retry this same run.';
  }
  return message || fallback;
}
