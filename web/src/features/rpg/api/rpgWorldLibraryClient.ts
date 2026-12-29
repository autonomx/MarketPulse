import { jsonInit, refusalDetail, refusalMessage, rpgRequest, type Refusal } from './rpgRequest';
import { asRecord } from '../rpgValues';
import type { components } from './generated';
export type RpgWorldSummary = components['schemas']['RpgWorldSummary'];

export type RpgScenarioSummary = components['schemas']['RpgScenarioSummary'];

export type RpgWorldCampaignSummary = components['schemas']['RpgWorldCampaignSummary'];

export type RpgWorldGenerationRun = components['schemas']['RpgWorldGenerationRun'];

export type RpgWorldTopic = components['schemas']['RpgWorldTopic'];

export type RpgMapBlueprintRevision = components['schemas']['RpgMapBlueprintRevision'];

export type RpgWorldRevision = components['schemas']['RpgWorldRevision'];

export type RpgWorldRelease = components['schemas']['RpgWorldRelease'];

export type RpgScenarioRevision = components['schemas']['RpgScenarioRevision'];

export type RpgWorldLibraryResponse = components['schemas']['RpgWorldLibraryResponse'];

export type RpgWorldDetailResponse = components['schemas']['RpgWorldDetailResponse'];

export type RpgWorldLaunchRepairResponse = components['schemas']['RpgWorldLaunchRepairResponse'];

export type RpgPublishedLaunchResponse = components['schemas']['RpgPublishedLaunchResponse'];

export type RpgStarterBubbleResponse = components['schemas']['RpgStarterBubbleResponse'];

export type RpgStarterBubblePromotionResponse = components['schemas']['RpgStarterBubblePromotionResponse'];

export type RpgDeferredMaterializationResponse = components['schemas']['RpgDeferredMaterializationResponse'];

export type RpgWorldGenerationMutationResponse = components['schemas']['RpgWorldGenerationMutationResponse'];

export class RpgWorldGenerationRequestError extends Error {
  readonly status: number;
  readonly code: string;
  readonly retryable: boolean;

  constructor(status: number, code: string, message: string, retryable = false) {
    super(message);
    this.name = 'RpgWorldGenerationRequestError';
    this.status = status;
    this.code = code;
    this.retryable = retryable;
  }
}

/** A refused call says its code, whether to try again and, when the server words it, a message; else the code. */
const refusal: Refusal = (status, body) => {
  const detail = refusalDetail(body);
  const said = asRecord(detail);
  return new RpgWorldGenerationRequestError(
    status,
    typeof said.error === 'string' ? said.error : 'world_generation_request_failed',
    refusalMessage(status, [said.message, said.error].find((words) => typeof words === 'string') ?? detail),
    typeof said.retryable === 'boolean' ? said.retryable : false,
  );
};

const send = <T>(path: string, init?: RequestInit): Promise<T> => rpgRequest(path, init, refusal);

export const rpgWorldLibraryClient = {
  list(): Promise<RpgWorldLibraryResponse> {
    return send<RpgWorldLibraryResponse>('/api/rpg/world-library');
  },

  detail(worldId: string): Promise<RpgWorldDetailResponse> {
    return send<RpgWorldDetailResponse>(`/api/rpg/worlds/${encodeURIComponent(worldId)}/library`);
  },

  createWorld(body: Record<string, unknown>): Promise<{ ok: boolean; world: RpgWorldSummary }> {
    return send('/api/rpg/worlds', jsonInit('POST', body));
  },

  saveTopic(
    worldId: string,
    body: Record<string, unknown>,
  ): Promise<{ ok: boolean; topic: RpgWorldTopic }> {
    return send(`/api/rpg/worlds/${encodeURIComponent(worldId)}/topics`, jsonInit('POST', body));
  },

  saveMapBlueprint(
    worldId: string,
    mapId: string,
    body: Record<string, unknown>,
  ): Promise<{ ok: boolean; map_blueprint: RpgMapBlueprintRevision }> {
    return send(
      `/api/rpg/worlds/${encodeURIComponent(worldId)}/map-blueprints/${encodeURIComponent(mapId)}`,
      jsonInit('POST', body),
    );
  },

  materializeMapBlueprints(
    worldId: string,
  ): Promise<{ ok: boolean; created: RpgMapBlueprintRevision[]; created_count: number }> {
    return send(
      `/api/rpg/worlds/${encodeURIComponent(worldId)}/map-blueprints/materialize`,
      jsonInit('POST', {}),
    );
  },

  archiveWorld(worldId: string): Promise<{ ok: boolean; world: RpgWorldSummary; idempotent: boolean }> {
    return send(`/api/rpg/worlds/${encodeURIComponent(worldId)}/archive`, jsonInit('POST', {}));
  },

  restoreWorld(worldId: string): Promise<{ ok: boolean; world: RpgWorldSummary; idempotent: boolean }> {
    return send(`/api/rpg/worlds/${encodeURIComponent(worldId)}/restore`, jsonInit('POST', {}));
  },

  archiveScenario(
    scenarioId: string,
  ): Promise<{ ok: boolean; scenario: RpgScenarioSummary; idempotent: boolean }> {
    return send(`/api/rpg/scenarios/${encodeURIComponent(scenarioId)}/archive`, jsonInit('POST', {}));
  },

  restoreScenario(
    scenarioId: string,
  ): Promise<{ ok: boolean; scenario: RpgScenarioSummary; idempotent: boolean }> {
    return send(`/api/rpg/scenarios/${encodeURIComponent(scenarioId)}/restore`, jsonInit('POST', {}));
  },

  startGeneration(
    worldId: string,
    body: Record<string, unknown>,
  ): Promise<RpgWorldGenerationMutationResponse> {
    return send(`/api/rpg/worlds/${encodeURIComponent(worldId)}/generation`, jsonInit('POST', body));
  },

  retryFailedGeneration(runId: string): Promise<RpgWorldGenerationMutationResponse> {
    return send(
      `/api/rpg/world-generation/${encodeURIComponent(runId)}/retry-failed`,
      jsonInit('POST', {}),
    );
  },

  continueGeneration(runId: string): Promise<RpgWorldGenerationMutationResponse> {
    return send(
      `/api/rpg/world-generation/${encodeURIComponent(runId)}/continue`,
      jsonInit('POST', {}),
    );
  },

  generationDiagnostics(): Promise<{
    ok: boolean;
    path: string;
    format: string;
    contains_generated_content: boolean;
  }> {
    return send('/api/rpg/world-generation/diagnostics');
  },

  generation(runId: string): Promise<{ ok: boolean; run: RpgWorldGenerationRun }> {
    return send(`/api/rpg/world-generation/${encodeURIComponent(runId)}`);
  },

  publishGeneration(
    runId: string,
  ): Promise<{ ok: boolean; status: string; run: RpgWorldGenerationRun; publication: Record<string, unknown> }> {
    return send(`/api/rpg/world-generation/${encodeURIComponent(runId)}/publish`, jsonInit('POST', {}));
  },

  previewStarterBubble(
    worldId: string,
    sourceWorldRevision: number,
    startingLocationId: string,
    neighboringLocationId?: string,
  ): Promise<RpgStarterBubbleResponse> {
    const query = new URLSearchParams({
      source_world_revision: String(sourceWorldRevision),
      starting_location_id: startingLocationId,
    });
    if (neighboringLocationId) query.set('neighboring_location_id', neighboringLocationId);
    return send(
      `/api/rpg/worlds/${encodeURIComponent(worldId)}/starter-bubble/preview?${query.toString()}`,
    );
  },

  promoteStarterBubble(
    worldId: string,
    body: Record<string, unknown>,
  ): Promise<RpgStarterBubblePromotionResponse> {
    return send(
      `/api/rpg/worlds/${encodeURIComponent(worldId)}/starter-bubble/promote`,
      jsonInit('POST', body),
    );
  },

  repairWorldForLaunch(
    worldId: string,
    body: Record<string, unknown>,
  ): Promise<RpgWorldLaunchRepairResponse> {
    return send(
      `/api/rpg/worlds/${encodeURIComponent(worldId)}/repair-for-launch`,
      jsonInit('POST', body),
    );
  },

  prepareOpeningScenariosForLaunch(
    worldId: string,
  ): Promise<{
    ok: boolean;
    world_id: string;
    status?: 'generating' | 'ready' | 'review_required';
    generation_run_id?: string;
    prepared: Array<{ scenario_id: string; title: string }>;
  }> {
    return send(
      `/api/rpg/worlds/${encodeURIComponent(worldId)}/prepare-openings-for-launch`,
      jsonInit('POST', {}),
    );
  },

  materializeDeferredLocation(
    worldId: string,
    locationId: string,
    sourceWorldRevision: number,
  ): Promise<RpgDeferredMaterializationResponse> {
    return send(
      `/api/rpg/worlds/${encodeURIComponent(worldId)}/deferred-locations/${encodeURIComponent(locationId)}/materialize`,
      jsonInit('POST', { source_world_revision: sourceWorldRevision }),
    );
  },

  createScenario(body: Record<string, unknown>): Promise<{ ok: boolean; scenario: RpgScenarioSummary }> {
    return send('/api/rpg/scenarios', jsonInit('POST', body));
  },

  publishScenario(
    scenarioId: string,
    body: Record<string, unknown>,
  ): Promise<{ ok: boolean; scenario_revision: RpgScenarioRevision }> {
    return send(`/api/rpg/scenarios/${encodeURIComponent(scenarioId)}/revisions`, jsonInit('POST', body));
  },

  launchScenario(
    scenarioId: string,
    scenarioRevision: number,
    body: Record<string, unknown>,
  ): Promise<RpgPublishedLaunchResponse> {
    return send(
      `/api/rpg/scenarios/${encodeURIComponent(scenarioId)}/revisions/${scenarioRevision}/launch`,
      jsonInit('POST', body),
    );
  },
};
