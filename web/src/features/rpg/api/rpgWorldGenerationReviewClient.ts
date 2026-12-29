import { jsonInit, rpgRequest, type Refusal } from './rpgRequest';
import type { components } from './generated';
export type RpgWorldGenerationReviewIssue = components['schemas']['RpgWorldGenerationReviewIssue'];

export type RpgWorldGenerationReviewWaiver = components['schemas']['RpgWorldGenerationReviewWaiver'];

export type RpgWorldGenerationValidationAttempt = components['schemas']['RpgWorldGenerationValidationAttempt'];

export type RpgWorldGenerationFindingFingerprint = components['schemas']['RpgWorldGenerationFindingFingerprint'];

export type RpgWorldGenerationRepairEvaluation = components['schemas']['RpgWorldGenerationRepairEvaluation'];

export type RpgWorldGenerationReviewReport = components['schemas']['RpgWorldGenerationReviewReport'];

export type RpgWorldGenerationReviewState = components['schemas']['RpgWorldGenerationReviewState'];

export type RpgWorldGenerationReviewDecision = components['schemas']['RpgWorldGenerationReviewDecision'];

export type RpgWorldGenerationFailureArtifact = components['schemas']['RpgWorldGenerationFailureArtifact'];

export type RpgWorldGenerationTopicResult = components['schemas']['RpgWorldGenerationTopicResult'];

export type RpgWorldGenerationReviewAnalytics = components['schemas']['RpgWorldGenerationReviewAnalytics'];

type ReviewListResponse = components['schemas']['RpgWorldGenerationReviewListResponse'];

const refusal: Refusal = (status, body) => {
  let said = body;
  try {
    const parsed = JSON.parse(body) as { detail?: unknown; error?: unknown };
    said = JSON.stringify(parsed.detail ?? parsed.error ?? parsed);
  } catch {
    // Not JSON: the raw body says it.
  }
  return new Error(`World generation review request failed (${status}): ${said}`);
};

const send = <T>(path: string, init?: RequestInit): Promise<T> => rpgRequest(path, init, refusal);

export const rpgWorldGenerationReviewClient = {
  list(runId: string): Promise<ReviewListResponse> {
    return send(`/api/rpg/world-generation/${encodeURIComponent(runId)}/results`);
  },

  topic(runId: string, topicId: string): Promise<{
    ok: boolean;
    parent_run_id?: string | null;
    topic_result: RpgWorldGenerationTopicResult;
  }> {
    return send(
      `/api/rpg/world-generation/${encodeURIComponent(runId)}/results/${encodeURIComponent(topicId)}`,
    );
  },

  retry(
    runId: string,
    body: {
      topic_ids?: string[];
      retry_scopes?: Record<string, Record<string, unknown>>;
    } = {},
  ): Promise<Record<string, unknown>> {
    return send(
      `/api/rpg/world-generation/${encodeURIComponent(runId)}/retry-review`,
      jsonInit('POST', body),
    );
  },

  accept(
    runId: string,
    topicId: string,
    body: {
      candidate?: Record<string, unknown>;
      expected_candidate_hash?: string;
      waiver_reason?: string;
    } = {},
  ): Promise<Record<string, unknown>> {
    return send(
      `/api/rpg/world-generation/${encodeURIComponent(runId)}/results/${encodeURIComponent(topicId)}/accept`,
      jsonInit('POST', body),
    );
  },

  acceptAll(
    runId: string,
    body: {
      topic_ids?: string[];
      waiver_reason?: string;
      waiver_reasons?: Record<string, string>;
    } = {},
  ): Promise<Record<string, unknown>> {
    return send(
      `/api/rpg/world-generation/${encodeURIComponent(runId)}/accept-all`,
      jsonInit('POST', body),
    );
  },

  decide(
    runId: string,
    topicId: string,
    decision: 'keep' | 'replace',
  ): Promise<Record<string, unknown>> {
    return send(
      `/api/rpg/world-generation/${encodeURIComponent(runId)}/results/${encodeURIComponent(topicId)}/decision`,
      jsonInit('POST', { decision }),
    );
  },
};
