/* eslint-disable react-hooks/exhaustive-deps -- baseline WP-9.x */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import {
  rpgWorldAuthoringClient,
  type RpgAuthoringSection,
  type RpgDossierEnrichmentCandidate,
  type RpgWorldTokenUsage,
} from './api/rpgWorldAuthoringClient';
import {
  rpgWorldGenerationReviewClient,
  type RpgWorldGenerationTopicResult,
} from './api/rpgWorldGenerationReviewClient';
import type { RpgWorldGenerationRun } from './api/rpgWorldLibraryClient';
import { RpgWorldGenerationCandidateReview } from './RpgWorldGenerationCandidateReview';
import { RpgWorldGenerationPanel } from './RpgWorldGenerationPanel';
import { RpgWorldProfilePreview } from './RpgWorldProfilePreview';
import './RpgWorldGenerationDashboardDesign.css';
import './RpgWorldGenerationReview.css';
import { asRecord, asText, humanize } from './rpgValues';
import { runProgress } from './rpgWorldNextStep';
import { dossierRepairSummary } from './rpgWorldDossierRepair';

interface RpgWorldGenerationDashboardProps {
  /** The world's latest run, empty when it has none; undefined until that is known. */
  generation?: RpgWorldGenerationRun | Record<string, never>;
  onOpenImages?: () => void;
  onOpenSection?: (sectionId: string) => void;
  onProfileUnsaved?: (unsaved: boolean) => void;
  sections: RpgAuthoringSection[];
  tokenUsage?: RpgWorldTokenUsage;
  /** Goes up when somebody asks for the list of topics: the page scrolls to it. */
  topicsAsked?: number;
  worldId: string;
}

/** Where the world's writing stands, in words, from the small record its run keeps. */
function runSummary(generation: RpgWorldGenerationDashboardProps['generation']): string {
  if (generation === undefined) return 'Loading…';
  if (!('run_id' in generation)) return 'Nothing has been written yet.';
  const { total, done, toReview, toRetry } = runProgress(generation);
  const counts = total ? `${done} of ${total} topics done` : '';
  const open = [
    toReview.length ? `${toReview.length} to review` : '',
    toRetry.length ? `${toRetry.length} not written` : '',
  ];
  const status = asText(generation.status);
  const state = status === 'running' || status === 'planned' ? 'Writing' : status === 'ready' ? 'Published' : status === 'failed' ? 'Stopped' : '';
  return [state, counts, ...open].filter(Boolean).join(' · ');
}

type RetryScope = 'topic' | 'entities' | 'entity_fields';
interface RetryRequest {
  topicIds: string[];
  retryScopes?: Record<string, Record<string, unknown>>;
}

function stringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string' && Boolean(item))
    : [];
}

function splitValues(value: string): string[] {
  return value.split(/[\n,]/).map((item) => item.trim()).filter(Boolean);
}

function statusIcon(status: string): string {
  if (['complete', 'accepted', 'accept', 'replaced'].includes(status)) return '✓';
  if (status === 'accepted_with_override') return '⚠';
  if (status === 'pending_decision' || status === 'needs_review') return '⚑';
  if (status === 'kept') return '↶';
  if (status === 'failed') return '!';
  if (status === 'blocked') return '⊘';
  if (status === 'generating') return '↗';
  return '◷';
}

function tokenLabel(value: number): string {
  return new Intl.NumberFormat().format(Math.max(0, Math.round(value)));
}

interface DossierRepairProgress {
  completed: number;
  failed: number;
  currentTitle: string;
  total: number;
}

function dossierRepairProgressKey(worldId: string) {
  return ['feature', 'rpg', 'world-dossier-repair-progress', worldId] as const;
}

function durationLabel(value: number): string {
  const totalSeconds = Math.max(0, Math.round(value / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor(totalSeconds / 60);
  const remainingMinutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours) return `${hours}h ${remainingMinutes}m ${seconds}s`;
  if (minutes) return `${minutes}m ${seconds}s`;
  return `${seconds}s`;
}

function hasManualDecisionIssue(result: RpgWorldGenerationTopicResult): boolean {
  return result.validation.reason_codes.includes('manual_retry_decision_required');
}

function isPromoted(result: RpgWorldGenerationTopicResult): boolean {
  return result.status === 'accepted'
    || result.decision?.decision === 'accept'
    || result.decision?.decision === 'replace';
}

function isOverridden(result: RpgWorldGenerationTopicResult): boolean {
  return isPromoted(result) && (
    result.review_state?.waiver_status === 'active'
    || result.validation.waiver_status === 'active'
  );
}

function findingCount(result: RpgWorldGenerationTopicResult): number {
  return result.review_state?.outstanding_finding_count
    ?? result.validation.outstanding_findings?.length
    ?? result.validation.issues.length;
}

function resultStatus(result: RpgWorldGenerationTopicResult | undefined): string | undefined {
  if (!result) return undefined;
  if (result.decision?.decision === 'keep') return 'kept';
  if (hasManualDecisionIssue(result)) return 'pending_decision';
  if (isOverridden(result)) return 'accepted_with_override';
  if (result.decision?.decision === 'accept') return 'complete';
  if (result.decision?.decision === 'replace') return 'replaced';
  return result.status === 'accepted' ? 'complete' : result.status;
}

function resultDetails(result: RpgWorldGenerationTopicResult | undefined, entityCount: number): string {
  if (!result) return `${entityCount || 0} entries`;
  if (isOverridden(result)) {
    const count = findingCount(result);
    return `Accepted with ${count} unresolved finding${count === 1 ? '' : 's'}`;
  }
  if (result.decision) return `Decision: ${humanize(result.decision.decision)}`;
  return result.validation.reason_codes.map(humanize).join(', ') || `${entityCount || 0} entries`;
}

function AnalyticsGroup({ title, values }: { title: string; values: Record<string, number> }) {
  const rows = Object.entries(values);
  if (!rows.length) return null;
  return (
    <div className="rpg-generation-review-analytics-group">
      <h4>{title}</h4>
      <div className="rpg-generation-review-reasons">
        {rows.map(([key, count]) => <span key={key}><strong>{humanize(key)}</strong><b>{count}</b></span>)}
      </div>
    </div>
  );
}

/** The repair goes on while somebody looks at another page, so how far it is lives in the query cache. */
function useDossierRepairProgress(worldId: string) {
  const queryClient = useQueryClient();
  const { data } = useQuery<DossierRepairProgress | null>({
    queryKey: dossierRepairProgressKey(worldId),
    queryFn: async () => null,
    enabled: false,
    initialData: null,
    gcTime: Infinity,
  });
  const set = (value: DossierRepairProgress | null) => {
    queryClient.setQueryData(dossierRepairProgressKey(worldId), value);
  };
  return [data, set] as const;
}

function DossierRepairMeter({ progress }: { progress: DossierRepairProgress }) {
  return (
    <div className="rpg-dossier-repair-progress" aria-live="polite">
      <div><strong>Repairing dossiers &amp; headings</strong><span>{progress.completed + progress.failed} of {progress.total}</span></div>
      <div className="rpg-dossier-repair-progress-meter" role="progressbar" aria-valuemin={0} aria-valuemax={progress.total} aria-valuenow={progress.completed + progress.failed}><i style={{ width: `${progress.total ? (progress.completed + progress.failed) / progress.total * 100 : 0}%` }} /></div>
      <small>{progress.currentTitle || 'Preparing next dossier'}{progress.failed ? ` · ${progress.failed} failed` : ''}</small>
    </div>
  );
}

/** Reads again everything a decision on a topic changes. */
async function invalidateReviewed(queryClient: QueryClient, worldId: string) {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: ['feature', 'rpg', 'world-generation-review'] }),
    queryClient.invalidateQueries({ queryKey: ['feature', 'rpg', 'world-authoring-section', worldId] }),
    queryClient.invalidateQueries({ queryKey: ['feature', 'rpg', 'world-authoring-workspace'] }),
    queryClient.invalidateQueries({ queryKey: ['feature', 'rpg', 'world-authoring-manifest', worldId] }),
    queryClient.invalidateQueries({ queryKey: ['feature', 'rpg', 'world-dossier-quality', worldId] }),
  ]);
}

/** Where an opened topic stands, and what is left to choose about it. */
function TopicStanding({ deciding, onDecide, result, reviewReady }: {
  deciding: boolean;
  onDecide: (decision: 'keep' | 'replace') => void;
  result: RpgWorldGenerationTopicResult;
  reviewReady: boolean;
}) {
  return (
    <>
      {reviewReady && hasManualDecisionIssue(result) && !result.decision ? (
        <div className="rpg-generation-review-retry-controls">
          <strong>This retry candidate can replace the prior authoring topic, or the prior topic can be kept.</strong>
          <button type="button" disabled={deciding} onClick={() => onDecide('keep')}>Keep Previous</button>
        </div>
      ) : reviewReady && result.decision?.decision === 'keep' ? (
        <div className="rpg-generation-review-retry-controls">
          <strong>You kept the earlier version of this topic. The world can be published once the new version is used.</strong>
          <button type="button" disabled={deciding} onClick={() => onDecide('replace')}>Use New Version</button>
        </div>
      ) : !reviewReady ? (
        <div className="rpg-generation-review-retry-controls">
          <strong>Generation is continuing without waiting for a decision.</strong>
          <span>Keep, replace, edit, accept, and retry actions unlock after every topic finishes.</span>
        </div>
      ) : null}
      {isOverridden(result) ? (
        <div className="rpg-generation-review-retry-controls">
          <strong>Accepted with {findingCount(result)} unresolved finding{findingCount(result) === 1 ? '' : 's'}.</strong>
          <span>{result.validation.waiver?.reason || 'The validation evidence remains active.'}</span>
        </div>
      ) : null}
    </>
  );
}

export function RpgWorldGenerationDashboard({
  generation,
  onOpenImages,
  onOpenSection,
  onProfileUnsaved,
  sections,
  tokenUsage,
  topicsAsked = 0,
  worldId,
}: RpgWorldGenerationDashboardProps) {
  const queryClient = useQueryClient();
  const [view, setView] = useState<'board' | 'timeline'>('board');
  const [controlsOpen, setControlsOpen] = useState(false);
  const [profileApproved, setProfileApproved] = useState(false);
  const [selectedReviewTopics, setSelectedReviewTopics] = useState<string[]>([]);
  const [inspectedTopicId, setInspectedTopicId] = useState('');
  const [reviewFeedback, setReviewFeedback] = useState('');
  // What an Advanced button did is said beside it, not at the top of a long page.
  const [advancedPressed, setAdvancedPressed] = useState(false);
  const [waiverReason, setWaiverReason] = useState('');
  const [acceptAllArmed, setAcceptAllArmed] = useState(false);
  const [acceptAllDossiersArmed, setAcceptAllDossiersArmed] = useState(false);
  const [dossierRepairProgress, setDossierRepairProgress] = useDossierRepairProgress(worldId);
  const [retryScope, setRetryScope] = useState<RetryScope>('topic');
  const [retryEntityIds, setRetryEntityIds] = useState('');
  const [retryFields, setRetryFields] = useState('');
  const [retryInstructions, setRetryInstructions] = useState('');
  const topicBoard = useRef<HTMLElement>(null);
  const run = generation && 'run_id' in generation ? generation as RpgWorldGenerationRun : undefined;
  const progress = asRecord(run?.progress);
  const counts = runProgress(run);
  const reportedActive = new Set(stringArray(progress.active_topic_ids));
  const topicRows = sections.filter((section) => section.supports_generation);
  const provider = String(asRecord(run?.settings).provider_route ?? 'Not configured');
  const model = String(asRecord(run?.settings).model ?? 'Not configured');
  const reviewReady = Boolean(
    run && (run.status === 'review' || progress.generation_complete === true),
  );
  const imageSections = sections.filter((section) => section.supports_images);
  const imageReady = imageSections.filter((section) => section.operational_status === 'complete').length;

  const reviewQuery = useQuery({
    queryKey: ['feature', 'rpg', 'world-generation-review', run?.run_id],
    queryFn: () => rpgWorldGenerationReviewClient.list(run!.run_id),
    enabled: Boolean(run?.run_id),
    staleTime: run?.status === 'running' ? 2_000 : 10_000,
    refetchInterval: run?.status === 'running' ? 2_000 : false,
  });
  const dossierQualityQuery = useQuery({
    queryKey: ['feature', 'rpg', 'world-dossier-quality', worldId],
    queryFn: () => rpgWorldAuthoringClient.dossierQuality(worldId),
    enabled: Boolean(run?.run_id),
    staleTime: 10_000,
  });
  const results = reviewQuery.data?.topic_results ?? [];
  const resultsLoading = generation === undefined || (Boolean(run) && reviewQuery.isPending);
  // Progress can briefly retain a job after its worker has recorded a terminal
  // result. The result is authoritative for the board: never show a failed or
  // reviewable topic as still generating.
  const active = new Set(
    [...reportedActive].filter(
      (topicId) => !results.some((result) => result.topic_id === topicId),
    ),
  );
  const analytics = reviewQuery.data?.analytics;
  const resultByTopic = useMemo(
    () => new Map(results.map((result) => [result.topic_id, result])),
    [results],
  );
  const sectionLabels = useMemo(
    () => new Map(sections.map((section) => [section.id, section.label])),
    [sections],
  );
  const inspectedResult = resultByTopic.get(inspectedTopicId);
  const inspectedSection = sections.find((section) => section.id === inspectedTopicId);
  const accepted = new Set(results.filter(isPromoted).map((result) => result.topic_id));
  const overridden = new Set(results.filter(isOverridden).map((result) => result.topic_id));
  const unresolvedFindings = results.reduce((total, result) => total + findingCount(result), 0);
  const pendingDecision = new Set(results
    .filter((result) => hasManualDecisionIssue(result) && !result.decision)
    .map((result) => result.topic_id));
  const kept = new Set(results
    .filter((result) => result.decision?.decision === 'keep')
    .map((result) => result.topic_id));
  const flagged = new Set(results
    .filter((result) => result.status === 'needs_review' && !result.decision && !hasManualDecisionIssue(result))
    .map((result) => result.topic_id));
  const failed = new Set(results.filter((result) => result.status === 'failed').map((result) => result.topic_id));
  const blocked = new Set(results.filter((result) => result.status === 'blocked').map((result) => result.topic_id));
  const retryable = new Set([...flagged, ...failed, ...blocked]);
  const automaticRetryTopicIds = [...failed, ...blocked];
  const acceptAllEligible = results.filter((result) => (
    reviewReady && result.status === 'needs_review' && Boolean(result.candidate) && !result.decision
  ));
  const dossierCandidates = dossierQualityQuery.data?.enrichment_candidates ?? [];
  const allTopicsAccepted = topicRows.length > 0 && accepted.size >= topicRows.length;
  const needsDecision = (topicId: string) => retryable.has(topicId) || pendingDecision.has(topicId) || kept.has(topicId);

  useEffect(() => {
    if (topicsAsked) topicBoard.current?.scrollIntoView?.({ block: 'start' });
  }, [topicsAsked]);

  const invalidateReview = () => invalidateReviewed(queryClient, worldId);

  const retryReview = useMutation({
    mutationFn: ({ topicIds, retryScopes }: RetryRequest) => {
      if (!run) throw new Error('No completed generation run is available.');
      if (!reviewReady) throw new Error('Review opens after world generation finishes.');
      return rpgWorldGenerationReviewClient.retry(run.run_id, {
        ...(topicIds.length ? { topic_ids: topicIds } : {}),
        ...(retryScopes ? { retry_scopes: retryScopes } : {}),
      });
    },
    onSuccess: async () => {
      setReviewFeedback('Manual retry child run started. Selected topics and required prerequisites are included; downstream topics will be revalidated separately.');
      setSelectedReviewTopics([]);
      await invalidateReview();
    },
    onError: (cause) => setReviewFeedback(cause instanceof Error ? cause.message : 'Retry failed.'),
  });

  const acceptAllReview = useMutation({
    mutationFn: () => {
      if (!run) throw new Error('No completed generation run is available.');
      if (!reviewReady) throw new Error('Review opens after world generation finishes.');
      return rpgWorldGenerationReviewClient.acceptAll(run.run_id, {
        waiver_reason: waiverReason.trim(),
      });
    },
    onSuccess: async () => {
      setAcceptAllArmed(false);
      setInspectedTopicId('');
      setReviewFeedback('All reviewed candidates were accepted. Validation failures remain visible as active waivers.');
      await invalidateReview();
    },
    onError: (cause) => {
      setAcceptAllArmed(false);
      setReviewFeedback(cause instanceof Error ? cause.message : 'Review candidates could not be accepted.');
    },
  });

  const decideReview = useMutation({
    mutationFn: ({ topicId, decision }: { topicId: string; decision: 'keep' | 'replace' }) => {
      if (!run) throw new Error('No completed generation run is available.');
      if (!reviewReady) throw new Error('Review opens after world generation finishes.');
      return rpgWorldGenerationReviewClient.decide(run.run_id, topicId, decision);
    },
    onSuccess: async (_value, variables) => {
      setReviewFeedback(variables.decision === 'replace'
        ? 'The validated retry candidate was promoted. Publication remains blocked until every affected topic is decided.'
        : 'The previous authoring content was kept. Publication remains blocked for this retry run.');
      setInspectedTopicId('');
      await invalidateReview();
    },
    onError: (cause) => setReviewFeedback(cause instanceof Error ? cause.message : 'Decision failed.'),
  });

  const acceptAllDossiers = useMutation({
    mutationFn: async () => {
      const candidates = dossierCandidates as RpgDossierEnrichmentCandidate[];
      const completed: Array<{ topic_id: string; entity_id: string; content_hash: string }> = [];
      const failed: Array<{ topic_id: string; entity_id: string; error: string }> = [];
      try {
        for (const [index, candidate] of candidates.entries()) {
          setDossierRepairProgress({ completed: completed.length, failed: failed.length, currentTitle: candidate.title, total: candidates.length });
          const result = await rpgWorldAuthoringClient.enrichDossiers(worldId, {
            all_candidates: true,
            candidates: [{ topic_id: candidate.topic_id, entity_id: candidate.entity_id }],
            dry_run: false,
            directives: {
              generation_dashboard_bulk_acceptance: true,
              focus: 'Write complete, distinct long-form lore from accepted canon without changing structured facts, IDs, mechanics, or relationships.',
            },
          });
          completed.push(...(result.completed ?? []));
          failed.push(...(result.failed ?? []));
          await queryClient.invalidateQueries({ queryKey: ['feature', 'rpg', 'world-authoring-manifest', worldId] });
          setDossierRepairProgress({ completed: completed.length, failed: failed.length, currentTitle: index + 1 < candidates.length ? candidates[index + 1].title : candidate.title, total: candidates.length });
        }
        return { completed, failed };
      } finally {
        setDossierRepairProgress(null);
      }
    },
    onMutate: () => {
      setDossierRepairProgress({ completed: 0, failed: 0, currentTitle: dossierCandidates[0]?.title ?? '', total: dossierCandidates.length });
      setReviewFeedback(`Repairing and accepting ${dossierCandidates.length} dossiers and headings. This runs one at a time to preserve canon; keep Omnix open until it finishes.`);
    },
    onSuccess: async (result) => {
      setAcceptAllDossiersArmed(false);
      const titles = new Map((dossierCandidates as RpgDossierEnrichmentCandidate[])
        .map((candidate) => [candidate.entity_id, candidate.title]));
      setReviewFeedback(dossierRepairSummary(result.completed.length, result.failed, titles));
      await invalidateReview();
    },
    onError: (cause) => {
      setAcceptAllDossiersArmed(false);
      setReviewFeedback(cause instanceof Error ? cause.message : 'Dossiers could not be generated and accepted.');
    },
  });

  const rows = topicRows.map((section) => {
    const result = resultByTopic.get(section.id);
    const displayStatus = active.has(section.id)
      ? 'generating'
      : resultStatus(result) ?? section.operational_status;
    return { ...section, result, displayStatus };
  });
  // Once the writing is over, what somebody has to decide on comes first.
  if (reviewReady) rows.sort((left, right) => Number(needsDecision(right.id)) - Number(needsDecision(left.id)));
  const selectableReviewTopicIds = rows
    .filter((section) => reviewReady && retryable.has(section.id))
    .map((section) => section.id);
  const allRetryableTopicsSelected = selectableReviewTopicIds.length > 0
    && selectableReviewTopicIds.every((topicId) => selectedReviewTopics.includes(topicId));

  const toggleAllRetryableTopics = (checked: boolean) => {
    setSelectedReviewTopics((current) => checked
      ? Array.from(new Set([...current, ...selectableReviewTopicIds]))
      : current.filter((topicId) => !selectableReviewTopicIds.includes(topicId)));
  };

  const retryInspectedTopic = () => {
    if (!inspectedResult) return;
    setAdvancedPressed(false);
    const entityIds = splitValues(retryEntityIds);
    const fields = splitValues(retryFields);
    if (retryScope === 'entities' && !entityIds.length) {
      setReviewFeedback('Enter at least one entity ID.');
      return;
    }
    if (retryScope === 'entity_fields' && (!entityIds.length || !fields.length)) {
      setReviewFeedback('Enter entity IDs and field names.');
      return;
    }
    retryReview.mutate({
      topicIds: [inspectedResult.topic_id],
      retryScopes: {
        [inspectedResult.topic_id]: {
          scope: retryScope,
          entity_ids: entityIds,
          fields,
          instructions: splitValues(retryInstructions),
        },
      },
    });
  };

  const handleAcceptAll = () => {
    setAdvancedPressed(false);
    if (!acceptAllArmed) {
      setAcceptAllArmed(true);
      setReviewFeedback(`Confirm acceptance of ${acceptAllEligible.length} candidate${acceptAllEligible.length === 1 ? '' : 's'}. Failed findings will remain visible as waivers.`);
      return;
    }
    acceptAllReview.mutate();
  };

  const handleAcceptAllDossiers = () => {
    setAdvancedPressed(true);
    if (!acceptAllDossiersArmed) {
      setAcceptAllDossiersArmed(true);
      setReviewFeedback(`Confirm repair and acceptance of ${dossierCandidates.length} dossier${dossierCandidates.length === 1 ? '' : 's'}, including placeholder headings, by clicking Repair All Dossiers & Headings again.`);
      return;
    }
    acceptAllDossiers.mutate();
  };

  const feedback = reviewFeedback
    ? <p className="rpg-generation-primary-action-feedback" aria-live="polite">{reviewFeedback}</p>
    : null;

  if (inspectedResult?.candidate && inspectedSection && run) {
    return (
      <div className="rpg-generation-dashboard is-operational-dashboard">
        <TopicStanding
          deciding={decideReview.isPending}
          onDecide={(decision) => decideReview.mutate({ topicId: inspectedResult.topic_id, decision })}
          result={inspectedResult}
          reviewReady={reviewReady}
        />
        <RpgWorldGenerationCandidateReview
          onAccepted={async () => {
            setInspectedTopicId('');
            setReviewFeedback('Candidate accepted. Any unresolved validation findings remain visible as a waiver.');
            await invalidateReview();
          }}
          onClose={() => setInspectedTopicId('')}
          onRetryStarted={async () => {
            setReviewFeedback('Targeted retry started.');
            await invalidateReview();
          }}
          reviewEnabled={reviewReady}
          result={inspectedResult}
          runId={run.run_id}
          section={inspectedSection}
          worldId={worldId}
        />
      </div>
    );
  }

  return (
    <div className="rpg-generation-dashboard is-operational-dashboard">
      <RpgWorldProfilePreview onApprovalChange={setProfileApproved} onUnsavedChange={onProfileUnsaved} worldId={worldId} />
      <section className="rpg-generation-dashboard-header" aria-label="Generation status dashboard">
        <div className="rpg-generation-dashboard-title">
          <span className="rpg-generation-dashboard-emblem" aria-hidden="true">✥</span>
          <div>
            <p className="eyebrow">World forge</p>
            <h2>World Generation</h2>
            <p className="rpg-generation-dashboard-live-status" aria-live="polite">{runSummary(generation)}</p>
          </div>
        </div>
        {onOpenImages ? <button className="rpg-secondary-button" type="button" onClick={onOpenImages}>Generate Images</button> : null}
      </section>

      {acceptAllEligible.length ? (
        <div className="rpg-generation-primary-actions">
          <label>Acceptance reason<input type="text" value={waiverReason} onChange={(event) => setWaiverReason(event.currentTarget.value)} placeholder="Optional reason for unresolved findings" /></label>
          <button type="button" disabled={acceptAllReview.isPending} onClick={handleAcceptAll}>
            {acceptAllReview.isPending
              ? 'Accepting All…'
              : acceptAllArmed
                ? `Confirm Accept All (${acceptAllEligible.length})`
                : `Accept All Canon & Dossiers (${acceptAllEligible.length})`}
          </button>
        </div>
      ) : null}
      {dossierRepairProgress ? <DossierRepairMeter progress={dossierRepairProgress} /> : null}
      {advancedPressed ? null : feedback}

      <section className="rpg-generation-topic-board" ref={topicBoard} aria-label="Topics">
        <header>
          <h3>Topics</h3>
          <div className="rpg-generation-status-chips">
            {resultsLoading ? <span>Loading topics…</span> : null}
            {counts.total ? <span className="is-complete">Done <b>{counts.done} of {counts.total}</b></span> : null}
            {counts.toReview.length ? <span className="is-review">To review <b>{counts.toReview.length}</b></span> : null}
            {active.size ? <span className="is-generating">Being written <b>{active.size}</b></span> : null}
            {counts.toRetry.length ? <span className="is-failed">Not written <b>{counts.toRetry.length}</b></span> : null}
          </div>
          <div className="rpg-generation-view-toggle"><button className={view === 'board' ? 'is-active' : ''} type="button" onClick={() => setView('board')}>Board</button><button className={view === 'timeline' ? 'is-active' : ''} type="button" onClick={() => setView('timeline')}>Timeline</button></div>
        </header>
        {!reviewReady && (pendingDecision.size || retryable.size) ? <p className="rpg-generation-primary-action-feedback">Generation is continuing through provisional results. Final review opens automatically after all topics finish.</p> : null}
        {reviewReady && selectedReviewTopics.length ? <div className="rpg-generation-review-selection"><strong>{selectedReviewTopics.length} selected</strong><button type="button" onClick={() => { setAdvancedPressed(false); retryReview.mutate({ topicIds: selectedReviewTopics }); }}>Retry selected</button><button type="button" onClick={() => setSelectedReviewTopics([])}>Clear</button></div> : null}
        {view === 'board' ? (
          <div className="rpg-generation-topic-table" role="table">
            <div className="rpg-generation-topic-table-head" role="row"><span>{selectableReviewTopicIds.length ? <input aria-label="Select all retryable topics" type="checkbox" checked={allRetryableTopicsSelected} onChange={(event) => toggleAllRetryableTopics(event.currentTarget.checked)} /> : null}Topic</span><span>Status</span><span>Details</span><span>Actions</span></div>
            {rows.map((section) => {
              const result = section.result;
              const selectable = reviewReady && retryable.has(section.id);
              return (
                <div className={`rpg-generation-topic-table-row is-${section.displayStatus}`} role="row" key={section.id}>
                  <div>{selectable ? <input aria-label={`Select ${section.label} for retry`} type="checkbox" checked={selectedReviewTopics.includes(section.id)} onChange={(event) => { const isChecked = event.currentTarget.checked; setSelectedReviewTopics((current) => isChecked ? [...new Set([...current, section.id])] : current.filter((value) => value !== section.id)); }} /> : null}<span className="rpg-generation-topic-icon">{statusIcon(section.displayStatus)}</span><strong>{section.label}</strong></div>
                  <span className="rpg-generation-topic-status">{humanize(section.displayStatus)}</span>
                  <span className="rpg-generation-topic-details">
                    <span>{resultDetails(result, section.entity_count || 0)}</span>
                    {section.dependencies.length ? (
                      <small title={`Depends on: ${section.dependencies.map((topicId) => sectionLabels.get(topicId) ?? humanize(topicId)).join(', ')}`}>
                        Depends on: {section.dependencies.map((topicId) => sectionLabels.get(topicId) ?? humanize(topicId)).join(', ')}
                      </small>
                    ) : null}
                  </span>
                  <div>{result ? <button type="button" onClick={() => setInspectedTopicId(section.id)}>{result.candidate ? (reviewReady ? 'Review' : 'Preview') : 'Inspect'}</button> : null}<button type="button" onClick={() => onOpenSection?.(section.id)}>Open Canon</button></div>
                </div>
              );
            })}
          </div>
        ) : <ol className="rpg-generation-timeline">{rows.map((section) => <li className={`is-${section.displayStatus}`} key={section.id}><span>{statusIcon(section.displayStatus)}</span><div><strong>{section.label}</strong><p>{humanize(section.displayStatus)}</p></div></li>)}</ol>}
      </section>

      {inspectedResult ? (
        <section className="rpg-generation-review-inspector" aria-label="Generation candidate review">
          <header><div><p className="eyebrow">Generation result</p><h3>{humanize(inspectedResult.topic_id)}</h3><span className={`is-${resultStatus(inspectedResult)}`}>{humanize(resultStatus(inspectedResult) ?? inspectedResult.status)}</span></div><button type="button" onClick={() => setInspectedTopicId('')}>Close</button></header>
          <div className="rpg-generation-review-inspector-grid">
            <article><h4>Validation evidence</h4>{inspectedResult.validation.issues.length ? inspectedResult.validation.issues.map((issue, index) => <div className="rpg-generation-review-issue" key={`${issue.code}-${index}`}><strong>{humanize(issue.code)}</strong><span>{[issue.entity_id, issue.field_id].filter(Boolean).join(' · ') || inspectedResult.topic_id}</span><p>{issue.message || inspectedResult.validation.summary}</p></div>) : <p>Validation passed with no outstanding findings.</p>}{isOverridden(inspectedResult) ? <p><strong>Waiver:</strong> {inspectedResult.validation.waiver?.reason || 'Accepted with unresolved findings.'}</p> : null}</article>
            {inspectedResult.failure_artifact ? <article><h4>Failed attempt artifact</h4><p><strong>{humanize(inspectedResult.failure_artifact.stage)}</strong> · {inspectedResult.failure_artifact.provider || 'provider'} / {inspectedResult.failure_artifact.model || 'default model'}</p>{inspectedResult.failure_artifact.issues.map((issue, index) => <div className="rpg-generation-review-issue" key={`${issue.code}-${index}`}><strong>{humanize(issue.code)}</strong><span>{issue.path || inspectedResult.topic_id}</span><p>{issue.message}</p></div>)}<small>Response {inspectedResult.failure_artifact.raw_response_bytes.toLocaleString()} bytes · hash {inspectedResult.failure_artifact.raw_response_hash || 'unavailable'}</small>{inspectedResult.failure_artifact.sanitized_excerpt ? <details><summary>Sanitized response excerpt</summary><pre>{inspectedResult.failure_artifact.sanitized_excerpt}</pre></details> : null}</article> : null}
          </div>
          {reviewReady && retryable.has(inspectedResult.topic_id) ? <div className="rpg-generation-review-retry-controls"><label>Retry scope<select value={retryScope} onChange={(event) => setRetryScope(event.currentTarget.value as RetryScope)}><option value="topic">Whole topic</option><option value="entities">Selected entities</option><option value="entity_fields">Selected fields</option></select></label>{retryScope !== 'topic' ? <label>Entity IDs<textarea value={retryEntityIds} onChange={(event) => setRetryEntityIds(event.currentTarget.value)} /></label> : null}{retryScope === 'entity_fields' ? <label>Fields<textarea value={retryFields} onChange={(event) => setRetryFields(event.currentTarget.value)} /></label> : null}<label>Instructions<textarea value={retryInstructions} onChange={(event) => setRetryInstructions(event.currentTarget.value)} /></label><button type="button" onClick={retryInspectedTopic}>Retry this scope</button></div> : null}
        </section>
      ) : null}

      <details className="rpg-generation-dashboard-controls" id="generation-controls" open={controlsOpen} onToggle={(event) => setControlsOpen(event.currentTarget.open)}>
        <summary>Advanced</summary>
        <div className="rpg-generation-dashboard-advanced">
          <div className="rpg-generation-primary-actions">
            <button type="button" disabled={!reviewReady || !automaticRetryTopicIds.length || retryReview.isPending} onClick={() => { setAdvancedPressed(true); retryReview.mutate({ topicIds: automaticRetryTopicIds }); }}>Retry Failed/Blocked ({automaticRetryTopicIds.length})</button>
            <button type="button" disabled={!reviewReady || !allTopicsAccepted || !dossierCandidates.length || acceptAllDossiers.isPending || Boolean(dossierRepairProgress)} onClick={handleAcceptAllDossiers}>
              {acceptAllDossiers.isPending || dossierRepairProgress
                ? `Repairing Dossiers & Headings (${dossierCandidates.length})…`
                : acceptAllDossiersArmed
                  ? `Confirm Repair All (${dossierCandidates.length})`
                  : `Repair Dossiers & Headings (${dossierCandidates.length})`}
            </button>
          </div>
          {advancedPressed ? feedback : null}
          <div className="rpg-generation-dashboard-side">
            <aside className="rpg-generation-provider-card"><span>Provider</span><strong>{humanize(provider)}</strong><span>Model</span><strong>{model || 'Provider default'}</strong><small>{run?.run_id ?? 'No active run'}</small></aside>
            <section className="rpg-generation-diagnostics-card"><header><h3>Validation analytics</h3><span>{results.length} attempted · {unresolvedFindings} unresolved</span></header><AnalyticsGroup title="Reason code" values={analytics?.by_code ?? {}} /><AnalyticsGroup title="Field" values={analytics?.by_field ?? {}} /><AnalyticsGroup title="Domain" values={analytics?.by_domain ?? {}} /><AnalyticsGroup title="Model" values={analytics?.by_model ?? {}} /><AnalyticsGroup title="Prompt version" values={analytics?.by_prompt_version ?? {}} />{!unresolvedFindings ? <p className="rpg-generation-no-error">No unresolved validation findings recorded.</p> : <p>{overridden.size} reviewed topic{overridden.size === 1 ? '' : 's'} retain active validation waivers.</p>}</section>
            <section className="rpg-generation-token-card" aria-label="World generation token usage"><header><h3>Token usage</h3><span>{tokenUsage?.topic_count ?? 0} generated{tokenUsage?.repair_count ? ` · ${tokenUsage.repair_count} repairs` : ''}</span></header><div className="rpg-generation-token-total"><strong>{tokenLabel(tokenUsage?.total_tokens ?? 0)}</strong><span>tokens accounted</span></div><div className="rpg-generation-token-breakdown"><span><small>Usage source</small><b>{tokenUsage?.provider_reported_topics ?? 0} reported · {tokenUsage?.estimated_topics ?? 0} estimated</b></span>{tokenUsage?.repair_count ? <span><small>Repairs</small><b>{tokenLabel(tokenUsage.repair_tokens ?? 0)} tokens · {tokenUsage.provider_reported_repairs ?? 0} reported</b></span> : null}{tokenUsage?.timed_topics ? <span><small>Provider time</small><b>{durationLabel(tokenUsage.generation_duration_ms ?? 0)}</b></span> : null}</div>{tokenUsage?.in_flight_topics ? <p>Live batch usage included.</p> : null}</section>
            <section className="rpg-generation-image-card"><header><h3>Image Generation</h3></header><div><article><small>Targets</small><strong>{imageSections.length}</strong></article><article><small>Ready</small><strong>{imageReady}</strong></article></div></section>
          </div>
          <RpgWorldGenerationPanel generation={generation} onOpenImages={onOpenImages} open={controlsOpen} profileApproved={profileApproved} sections={sections} worldId={worldId} />
        </div>
      </details>
    </div>
  );
}
