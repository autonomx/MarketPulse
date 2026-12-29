import { jsonInit, rpgRequest } from './rpgRequest';

import type { components } from './generated';
export type RpgWorldImageAttempt = components['schemas']['RpgWorldImageAttempt'];

export type RpgWorldImageTarget = components['schemas']['RpgWorldImageTarget'];

type RpgWorldImageTargetsResponse = components['schemas']['RpgWorldImageTargetsResponse'];

export const rpgWorldImageClient = {
  list(worldId: string): Promise<RpgWorldImageTargetsResponse> {
    return rpgRequest(`/api/rpg/worlds/${encodeURIComponent(worldId)}/image-targets`);
  },

  generate(
    worldId: string,
    body: Record<string, unknown>,
  ): Promise<{ ok: boolean; world_id: string; jobs: Array<Record<string, unknown>> }> {
    return rpgRequest(
      `/api/rpg/worlds/${encodeURIComponent(worldId)}/image-generation`,
      jsonInit('POST', body),
    );
  },

  regeneratePrompts(
    worldId: string,
    body: Record<string, unknown>,
  ): Promise<{ ok: boolean; world_id: string; targets: RpgWorldImageTarget[] }> {
    return rpgRequest(
      `/api/rpg/worlds/${encodeURIComponent(worldId)}/image-prompts/regenerate`,
      jsonInit('POST', body),
    );
  },

  update(
    worldId: string,
    targetId: string,
    body: Record<string, unknown>,
  ): Promise<RpgWorldImageTargetsResponse> {
    return rpgRequest(
      `/api/rpg/worlds/${encodeURIComponent(worldId)}/image-targets/${encodeURIComponent(targetId)}`,
      jsonInit('PATCH', body),
    );
  },

  regenerate(
    worldId: string,
    targetId: string,
    body: Record<string, unknown>,
  ): Promise<{ ok: boolean; world_id: string; jobs: Array<Record<string, unknown>> }> {
    return rpgRequest(
      `/api/rpg/worlds/${encodeURIComponent(worldId)}/image-targets/${encodeURIComponent(targetId)}/regenerate`,
      jsonInit('POST', body),
    );
  },
};
