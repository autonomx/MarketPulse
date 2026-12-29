import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { rpgSessionClient } from './api/rpgSessionClient';
import {
  rpgWorldLibraryClient,
  type RpgWorldGenerationRun,
} from './api/rpgWorldLibraryClient';
import { RpgSetupForm } from './RpgSetupForm';
import './RpgWorldCampaignSetup.css';
import { asNumber, asRecord, asText } from './rpgValues';
import { publishRefusal, setupRefusal, worldNextStep, type WorldRefusal } from './rpgWorldNextStep';

interface RpgWorldCampaignSetupProps {
  onBack: () => void;
  onEditWorld: () => void;
  onReviewGeneration?: () => void;
  onSessionLaunched: (sessionId: string) => void;
  worldId: string;
}

function stringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

/** How far the world's latest World Forge run has got, as the progress panel shows it. */
function worldForgeProgress(
  generationRun: { status?: unknown; progress?: unknown; plan?: unknown } | undefined,
  importedWorld: boolean,
): { generationPercent: number; generationSummary: string; reviewRequired: boolean } {
  const progress = asRecord(generationRun?.progress);
  const targets = stringList(progress.target_topic_ids ?? asRecord(generationRun?.plan).topic_ids);
  const completed = stringList(progress.accepted_topic_ids);
  const review = stringList(progress.flagged_topic_ids);
  const failedOrBlocked = stringList(progress.failed_topic_ids).length + stringList(progress.blocked_topic_ids).length;
  const active = stringList(progress.active_topic_ids);
  const explicitPercent = asNumber(progress.percent, -1);
  const generationPercent = asText(generationRun?.status) === 'ready' ? 100 : Math.max(0, Math.min(100, explicitPercent >= 0
    ? explicitPercent
    : targets.length ? Math.round((completed.length / targets.length) * 100) : 0));
  const reviewRequired = asText(generationRun?.status) === 'review' && !importedWorld;
  const message = reviewRequired
    ? `${review.length} topic${review.length === 1 ? '' : 's'} need review before this world can be published.`
    : asText(progress.message)
    || (active.length ? `Generating ${active.join(', ')}` : 'Waiting for the next World Forge task');
  const counts = targets.length
    ? `${completed.length} accepted, ${review.length} awaiting review, ${failedOrBlocked} failed or blocked. `
    : '';
  return { generationPercent, generationSummary: `${counts}${message}`, reviewRequired };
}

/** How far World Forge has got with a world that has no opening to play yet. */
function GenerationProgress({ percent, reviewRequired, status, summary }: { percent: number; reviewRequired: boolean; status: string; summary: string }) {
  return (
    <section className="rpg-campaign-generation-progress" aria-label="World Forge progress">
      <div><strong>{reviewRequired ? 'World Forge generation complete' : `World Forge: ${percent}%`}</strong><span>{status}</span></div>
      <progress value={percent} max="100">{percent}%</progress>
      <p>{summary}</p>
    </section>
  );
}

/** What the setup last said: how something went, or why it was refused, and never both. */
function useSetupMessages() {
  const [{ feedback, refusal }, setSaid] = useState<{ feedback: string; refusal: WorldRefusal | null }>({ feedback: '', refusal: null });
  return {
    feedback,
    refusal,
    setFeedback: (text: string) => setSaid({ feedback: text, refusal: null }),
    refuse: (cause: unknown, refused: string) => setSaid({ feedback: '', refusal: setupRefusal(cause, refused) }),
  };
}

const PROBLEMS_SHOWN = 5;

/** What the setup couldn't do and why, with the way to the world it is about. */
function SetupRefusal({ onEditWorld, refusal }: { onEditWorld: () => void; refusal: WorldRefusal }) {
  const more = refusal.problems.length - PROBLEMS_SHOWN;
  return (
    <div className="rpg-campaign-setup-refusal" role="alert">
      <strong>{refusal.text}</strong>
      <ul>
        {refusal.problems.slice(0, PROBLEMS_SHOWN).map((row) => <li key={row.text}>{row.text}</li>)}
        {more > 0 ? <li>And {more} more.</li> : null}
      </ul>
      <button className="rpg-secondary-button" type="button" onClick={onEditWorld}>Open this world to fix it</button>
    </div>
  );
}

/** The world's campaigns already being played; nothing in a world that has none. */
function ContinueCampaigns({ campaigns, isBusy, onContinue }: {
  campaigns: Array<{ campaign_id: string; title: string }>; isBusy: boolean; onContinue: (campaignId: string) => void;
}) {
  if (!campaigns.length) return null;
  return (
    <section className="rpg-campaign-continue-panel" aria-label="Campaigns in this world">
      <h3>Already being played</h3>
      <ul>
        {campaigns.map((campaign) => (
          <li key={campaign.campaign_id}>
            <strong>{campaign.title}</strong>
            <button
              className="rpg-secondary-button"
              type="button"
              aria-label={`Continue ${campaign.title}`}
              disabled={isBusy}
              onClick={() => onContinue(campaign.campaign_id)}
            >
              Continue
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** A draft with nothing left to decide is published from here; its openings are prepared once its run is ready. */
function usePublishDraft(
  worldId: string, run: RpgWorldGenerationRun | undefined, reviewRequired: boolean, onFeedback: (text: string) => void,
) {
  const queryClient = useQueryClient();
  const publishable = reviewRequired && Boolean(run)
    && worldNextStep({ loaded: true, imported: false, run }).action?.id === 'publish';
  const publish = useMutation({
    mutationFn: () => rpgWorldLibraryClient.publishGeneration(asText(run?.run_id)),
    onMutate: () => onFeedback(''),
    onSuccess: async () => {
      onFeedback('Your world is published. Its openings are being prepared.');
      await Promise.all([['world-library'], ['world-authoring-manifest', worldId], ['world-authoring-workspace'], ['world-extras', worldId]]
        .map((key) => queryClient.invalidateQueries({ queryKey: ['feature', 'rpg', ...key] })));
    },
    onError: (cause) => {
      const refusal = publishRefusal(cause);
      onFeedback([refusal.text, ...refusal.problems.map((problem) => problem.text)].join(' '));
    },
  });
  return { publishable, publish };
}

export function RpgWorldCampaignSetup({
  onBack,
  onEditWorld,
  onReviewGeneration = onEditWorld,
  onSessionLaunched,
  worldId,
}: RpgWorldCampaignSetupProps) {
  const queryClient = useQueryClient();
  const { feedback, refusal, refuse, setFeedback } = useSetupMessages();
  const autoPreparedRunId = useRef('');

  const libraryQuery = useQuery({
    queryKey: ['feature', 'rpg', 'world-library', 'campaign-setup'],
    queryFn: () => rpgWorldLibraryClient.list(),
  });
  const detailQuery = useQuery({
    queryKey: ['feature', 'rpg', 'world-library', 'campaign-setup', worldId],
    queryFn: () => rpgWorldLibraryClient.detail(worldId),
    enabled: Boolean(worldId),
    refetchInterval: (query) => ['planned', 'running'].includes(
      asText(query.state.data?.generation_runs?.[0]?.status),
    ) ? 2_000 : false,
  });
  const detail = detailQuery.data;
  const world = detail?.world
    ?? libraryQuery.data?.worlds.find((candidate) => candidate.id === worldId);
  const campaigns = useMemo(
    () => (libraryQuery.data?.campaigns ?? []).filter((campaign) => (
      campaign.world_id === worldId && campaign.status !== 'archived'
    )),
    [libraryQuery.data?.campaigns, worldId],
  );
  const scenarios = useMemo(
    () => (detailQuery.data?.scenarios ?? []).filter((scenario) => (
      scenario.status === 'published'
      && Boolean(detailQuery.data?.scenario_revisions[scenario.id]?.length)
    )),
    [detailQuery.data],
  );
  const availableOpeningCount = useMemo(() => (
    detailQuery.data?.topics
      .filter((topic) => topic.topic_id === 'opening_scenarios')
      .flatMap((topic) => Array.isArray(topic.content.entities) ? topic.content.entities : [])
      .length ?? 0
  ), [detailQuery.data]);
  const generationInProgress = ['planned', 'running'].includes(
    asText(detailQuery.data?.generation_runs?.[0]?.status),
  );
  const generationRun = detailQuery.data?.generation_runs?.[0];
  const importedWorld = world?.source_mode === 'imported';
  const { generationPercent, generationSummary, reviewRequired } = worldForgeProgress(generationRun, importedWorld);

  const continueCampaign = useMutation({
    mutationFn: (campaignId: string) => rpgSessionClient.continueRpgSession(campaignId),
    onSuccess: (result) => {
      if (!result.ok || !result.session_id) {
        throw new Error(result.error ?? 'Campaign could not be continued.');
      }
      onSessionLaunched(result.session_id);
    },
    onError: (cause) => refuse(cause, 'This campaign could not be continued.'),
  });

  const prepareOpenings = useMutation({
    mutationFn: () => rpgWorldLibraryClient.prepareOpeningScenariosForLaunch(worldId),
    onMutate: () => setFeedback(''),
    onSuccess: async (result) => {
      setFeedback(result.status === 'generating'
        ? 'World Forge is preparing this imported world for launch. This page will update when it is ready.'
        : result.status === 'review_required'
          ? 'World Forge has finished generation and needs review before the world can be published.'
        : `Prepared ${result.prepared.length} opening scenario${result.prepared.length === 1 ? '' : 's'} for launch.`);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['feature', 'rpg', 'world-library', 'campaign-setup'] }),
        queryClient.invalidateQueries({ queryKey: ['feature', 'rpg', 'world-library', 'campaign-setup', worldId] }),
      ]);
    },
    onError: (cause) => refuse(cause, 'The openings of this world could not be prepared.'),
  });

  useEffect(() => {
    const run = detailQuery.data?.generation_runs?.[0];
    const runId = asText(run?.run_id);
    if (
      !runId
      || (asText(run?.status) !== 'ready' && !importedWorld)
      || !availableOpeningCount
      || scenarios.length
      || prepareOpenings.isPending
      || autoPreparedRunId.current === runId
    ) return;
    autoPreparedRunId.current = runId;
    prepareOpenings.mutate();
  }, [availableOpeningCount, detailQuery.data?.generation_runs, importedWorld, prepareOpenings, scenarios.length]);

  const { publishable, publish } = usePublishDraft(worldId, generationRun, reviewRequired, setFeedback);

  return (
    <section className="rpg-authoring-campaign-setup" aria-label="World campaign setup">
      <header className="rpg-authoring-heading">
        <div>
          <p className="eyebrow">New campaign</p>
          <h2>{world?.title ?? 'World'}</h2>
          <p>Choose where your story begins, make your hero, and start.</p>
        </div>
        <button className="rpg-secondary-button" type="button" onClick={onBack}>Back to Worlds</button>
      </header>
      {feedback ? <p className="rpg-authoring-feedback" aria-live="polite">{feedback}</p> : null}
      {refusal ? <SetupRefusal onEditWorld={onEditWorld} refusal={refusal} /> : null}
      {detailQuery.isPending || libraryQuery.isPending ? <p>Opening the world…</p> : null}
      {detailQuery.isError || libraryQuery.isError ? <p className="rpg-world-catalog-error">This world could not be opened.</p> : null}

      <ContinueCampaigns campaigns={campaigns} isBusy={continueCampaign.isPending} onContinue={continueCampaign.mutate} />

      {detail ? (
        <div className="rpg-campaign-new-panel">
          {!scenarios.length ? (
            <div className="rpg-authoring-empty">
              <h3>No published opening</h3>
              {generationRun ? (
                <GenerationProgress percent={generationPercent} reviewRequired={reviewRequired} status={asText(generationRun.status, 'pending')} summary={publishable ? 'Every topic is done.' : generationSummary} />
              ) : null}
              <p>{publishable ? 'This world is still a draft. Publish it to play it; you can still change it later.' : availableOpeningCount ? `${availableOpeningCount} authored opening scenario${availableOpeningCount === 1 ? ' is' : 's are'} available and ready to prepare for launch.` : 'Publish a launch-ready scenario before starting a campaign.'}</p>
              {publishable && !publish.isError ? <button type="button" disabled={publish.isPending} onClick={() => publish.mutate()}>{publish.isPending ? 'Publishing…' : 'Publish and continue'}</button> : reviewRequired ? <button type="button" onClick={onReviewGeneration}>Review World Forge Results</button> : availableOpeningCount ? <button type="button" disabled={prepareOpenings.isPending || generationInProgress} onClick={() => prepareOpenings.mutate()}>{prepareOpenings.isPending || generationInProgress ? 'Preparing world…' : `Prepare ${availableOpeningCount} Opening Scenario${availableOpeningCount === 1 ? '' : 's'}`}</button> : <button type="button" onClick={onEditWorld}>Review World Setup</button>}
            </div>
          ) : (
            <RpgSetupForm detail={detail} onEditWorld={onEditWorld} onSessionLaunched={onSessionLaunched} scenarios={scenarios} />
          )}
        </div>
      ) : null}
    </section>
  );
}
