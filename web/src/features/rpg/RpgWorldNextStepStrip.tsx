import { useCallback, useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { RpgAuthoringSection } from './api/rpgWorldAuthoringClient';
import { rpgWorldExtrasClient } from './api/rpgWorldExtrasClient';
import { rpgWorldGenerationReviewClient } from './api/rpgWorldGenerationReviewClient';
import { rpgWorldLibraryClient, type RpgWorldGenerationRun, type RpgWorldSummary } from './api/rpgWorldLibraryClient';
import { rpgWorldProfileClient } from './api/rpgWorldProfileClient';
import { RpgWorldFixReport, RpgWorldRefusalBox } from './RpgWorldPublishProblems';
import { generationErrorFeedback, goOnWriting, rewriteTopics, writeWorld } from './rpgWorldGenerationStart';
import {
  publishRefusal,
  runProgress,
  WORLD_STAGES,
  worldNextStep,
  type WorldActionId,
  type WorldProblem,
  type WorldRefusal,
} from './rpgWorldNextStep';
import { asRecord, asTexts } from './rpgValues';
import { sharedWorldInfo } from './rpgSharedWorld';
import { useWorldFix } from './useWorldFix';
import './RpgWorldNextStepStrip.css';

interface Props {
  /** The world's sections and its latest run have been read. */
  loaded: boolean;
  onOpen: (sectionId: string, entityId?: string) => void;
  onPlay: () => void;
  /** Shows the list of topics, where the ones that need a decision are. */
  onReview: () => void;
  /** The style is on this page, and may have edits nobody saved. */
  profileShown: boolean;
  profileUnsaved: boolean;
  run?: RpgWorldGenerationRun;
  sections: RpgAuthoringSection[];
  world: RpgWorldSummary;
}

/** What each press reads again: where the world stands is shown on every page of its editor. */
const TOUCHED = [
  'world-authoring-manifest', 'world-authoring-section', 'world-authoring-workspace', 'world-generation-review',
  'world-profile-review', 'world-extras', 'world-library',
];
/** The pages the extras fill. */
const EXTRAS_PAGES = [
  ['feature', 'rpg', 'world-map-atlas'], ['feature', 'rpg', 'world-progression-tree'], ['rpg-world-main-story'],
  ['feature', 'rpg', 'world-library'], ['feature', 'rpg', 'world-authoring-manifest'],
];

const PENDING: Partial<Record<WorldActionId, string>> = {
  approve: 'Approving…', generate: 'Starting…', 'write-rest': 'Starting…', continue: 'Starting…', retry: 'Starting…',
  'update-stale': 'Starting…', publish: 'Publishing…', extras: 'Starting…',
};

/** Topics the finished run left out that nobody has written. */
function unwrittenTopics(sections: RpgAuthoringSection[], run: RpgWorldGenerationRun | undefined) {
  const covered = new Set(asTexts(asRecord(run?.progress).target_topic_ids));
  const left = sections.filter((section) => section.supports_generation && !covered.has(section.id)
    && ['empty', 'waiting'].includes(section.operational_status));
  const required = left.filter((section) => section.required_before_launch).length;
  return { required, optional: left.length - required };
}

/** Along the top of every page of a world: how far it is from play, and one button for what comes next. */
export function RpgWorldNextStepStrip({
  loaded, onOpen, onPlay, onReview, profileShown, profileUnsaved, run, sections, world,
}: Props) {
  const queryClient = useQueryClient();
  const worldId = world.id;
  const [refusal, setRefusal] = useState<WorldRefusal | null>(null);
  const extrasQuery = useQuery({
    queryKey: ['feature', 'rpg', 'world-extras', worldId],
    queryFn: () => rpgWorldExtrasClient.state(worldId),
    refetchInterval: (query) => query.state.data?.running ? 4000 : false,
  });
  const profileQuery = useQuery({
    queryKey: ['feature', 'rpg', 'world-profile-review', worldId],
    queryFn: () => rpgWorldProfileClient.read(worldId),
    refetchInterval: (query) => query.state.data?.review.status === 'generating' ? 2500 : false,
  });
  /** The world's pages show what they were read with: read them again. */
  const readAgain = useCallback(async () => {
    await Promise.all(TOUCHED.map((key) => queryClient.invalidateQueries({ queryKey: ['feature', 'rpg', key] })));
  }, [queryClient]);
  const { closeReport, fix, fixes, fixing, result } = useWorldFix(run, readAgain, setRefusal);
  const extras = extrasQuery.data;
  const review = profileQuery.data?.review;
  const shared = sharedWorldInfo(world);
  const step = worldNextStep({
    loaded,
    archived: world.status === 'archived',
    published: extras ? extras.published : extrasQuery.isError ? world.status === 'published' : undefined,
    imported: world.source_mode === 'imported',
    toAdopt: Boolean(shared.shared && !shared.adopted),
    run,
    unwritten: unwrittenTopics(sections, run),
    profileStatus: review?.status ?? (profileQuery.isError ? 'unread' : undefined),
    profileShown,
    profileUnsaved,
    fixing: fixing ? fixes : undefined,
    extras: extras?.items,
    extrasRunning: extras?.running,
    extrasUnknown: extrasQuery.isError,
  });

  const makingExtras = extras?.running ?? false;
  const wasMaking = useRef(false);
  useEffect(() => {
    if (wasMaking.current && !makingExtras) {
      EXTRAS_PAGES.forEach((queryKey) => void queryClient.invalidateQueries({ queryKey }));
    }
    wasMaking.current = makingExtras;
  }, [makingExtras, queryClient]);

  const rewrite = useMutation({
    mutationFn: (topicIds: string[]) => rewriteTopics(worldId, topicIds),
    onSuccess: async () => {
      setRefusal(null);
      await readAgain();
    },
    onError: (cause) => setRefusal((shown) => ({ problems: [], ...shown, text: generationErrorFeedback(cause, 'That did not work. Try again.') })),
  });

  const act = useMutation<unknown, unknown, WorldActionId>({
    mutationFn: async (id) => {
      if (id === 'approve') return await rpgWorldProfileClient.approve(worldId, review?.profile_revision ?? 0);
      if (id === 'generate' || id === 'write-rest') return await writeWorld(worldId);
      if (id === 'update-stale') return await writeWorld(worldId, 'stale');
      if (id === 'extras') return await rpgWorldExtrasClient.make(worldId);
      if (!run) throw new Error('This world has no generation to go on with.');
      if (id === 'publish') return await rpgWorldLibraryClient.publishGeneration(run.run_id);
      if (id === 'continue') return await goOnWriting(worldId, () => rpgWorldLibraryClient.continueGeneration(run.run_id));
      const topicIds = runProgress(run).toRetry;
      return await goOnWriting(worldId, () => rpgWorldGenerationReviewClient.retry(run.run_id, { topic_ids: topicIds }));
    },
    onMutate: () => {
      setRefusal(null);
      closeReport();
    },
    // The button stays pressed until the page knows the new state, so it never offers the step just taken.
    onSuccess: readAgain,
    onError: (cause, id) => setRefusal(id === 'publish'
      ? publishRefusal(cause)
      : { text: generationErrorFeedback(cause, 'That did not work. Try again.'), problems: [] }),
  });

  const press = (id: WorldActionId) => {
    if (id === 'play') onPlay();
    else if (id === 'review') onReview();
    else if (id === 'open-generation') onOpen('generation');
    else act.mutate(id);
  };
  const settle = (action: NonNullable<WorldProblem['action']>) => {
    if (action.id === 'review') onReview();
    else rewrite.mutate(action.topicIds);
  };
  const busy = act.isPending || fix.isPending || rewrite.isPending;
  const report = refusal || step.stage !== 'Publish' ? null : result;
  const pressed = act.isPending ? act.variables : undefined;
  const label = (id: WorldActionId, words: string) => (pressed === id && PENDING[id]) || words;
  const current = WORLD_STAGES.indexOf(step.stage);

  return (
    <section className="rpg-world-next-step" aria-label="Next step">
      <ol aria-label="Steps to a playable world">
        {WORLD_STAGES.map((stage, index) => (
          <li
            aria-current={loaded && index === current ? 'step' : undefined}
            className={!loaded ? '' : index < current ? 'is-done' : index === current ? 'is-current' : ''}
            key={stage}
          >
            {stage}{loaded && index < current ? <span aria-label="done"> ✓</span> : null}
          </li>
        ))}
      </ol>
      <div className="rpg-world-next-step-now">
        <div aria-live="polite">
          <strong>{step.title}</strong>
          <p>{step.detail}</p>
        </div>
        {step.other ? (
          <button className="rpg-secondary-button" disabled={busy} type="button" onClick={() => press(step.other!.id)}>
            {label(step.other.id, step.other.label)}
          </button>
        ) : null}
        {step.action ? (
          <button className="rpg-world-next-step-action" disabled={busy} type="button" onClick={() => press(step.action!.id)}>
            {label(step.action.id, step.action.label)}
          </button>
        ) : null}
      </div>
      {step.percent === undefined ? null : (
        <div
          aria-label="Topics written" aria-valuemax={100} aria-valuemin={0} aria-valuenow={step.percent}
          className="rpg-world-next-step-meter" role="progressbar"
        ><i style={{ width: `${step.percent}%` }} /></div>
      )}
      {refusal ? (
        <RpgWorldRefusalBox
          busy={busy} refusal={refusal} onAct={settle} onClose={() => setRefusal(null)} onFix={() => fix.mutate()} onOpen={onOpen}
        />
      ) : null}
      {report ? (
        <RpgWorldFixReport busy={busy} result={report} onClose={closeReport} onFix={() => fix.mutate()} onOpen={onOpen} />
      ) : null}
    </section>
  );
}
