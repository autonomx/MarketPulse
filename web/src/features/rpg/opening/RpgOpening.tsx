import { useQuery, useQueryClient } from '@tanstack/react-query';
import { lazy, Suspense, useCallback, useEffect, useRef, useState, type ComponentType } from 'react';
import type { OmnixModuleDefinition } from '../../../app/modules';
import { rpgTitleClient, type RpgTitleCard } from '../api/rpgTitleClient';
import type { RpgWorkspaceProps } from '../RpgWorkspace';
import { parseWorldEditorRoute } from '../RpgWorldCompletionModels';
import { rpgPlayerMessage } from '../rpgPlayerMessage';
import type { RpgCampaignEntry } from '../rpgUiTypes';
import {
  openingPlace, readFrontCard, readOpeningMemory, writeFrontCard, writeOpeningMemory,
} from './openingMemory';
import { INN_AT_NIGHT, sceneViewOf } from '../sceneArt/sceneView';
import { RpgMusic } from '../sceneMusic/RpgMusic';
import { entryOf } from './openingWords';
import { RpgAllCampaigns } from './RpgAllCampaigns';
import { RpgFirstVisit } from './RpgFirstVisit';
import { RpgTitlePage } from './RpgTitlePage';
import { shownCards } from './shownCards';
import { stopWaitingPictures } from './useScenePicture';
import './RpgOpening.css';

const RpgWorldsPage = lazy(() => import('./RpgWorldsPage').then((module) => ({ default: module.RpgWorldsPage })));
const RpgNewCampaign = lazy(() => import('./RpgNewCampaign').then((module) => ({ default: module.RpgNewCampaign })));

/** `title` and `quick` have the scene, which stays in front of a campaign while it loads. */
type OpeningPage = 'title' | 'quick' | 'all' | 'worlds' | 'new' | 'own-hero';

/** How often a tab renews that its campaign is in front of the player: a long read isn't an absence. */
const SEEN_EVERY_MS = 30_000;
/** When the scene in front of the play screen has faded and goes: just after RpgOpening.css's fade (--motion-scene). */
const FADE_MS = 1_000;

/** The one cue of the title screen (music.md, 2). */
const TITLE_THEME = ['title'];

/** Visits to the title so far, over every mount: an answer kept from an earlier one has a last played of before the play. */
let visits = 0;
const nextVisit = () => { visits += 1; return visits; };

/**
 * What the RPG opens with (opening-screen.md): the title screen, every campaign, the worlds and the way to a new one. The play
 * screen is mounted only when a campaign is entered, with that campaign; before that nothing of it runs, its resume
 * turn and its polling least of all.
 */
export function RpgOpening({ module }: { module: OmnixModuleDefinition }) {
  const queryClient = useQueryClient();
  const [start] = useState(() => openingPlace({
    editorRoute: parseWorldEditorRoute(), memory: readOpeningMemory(), now: Date.now(),
  }));
  const [page, setPage] = useState<OpeningPage>(start.page === 'worlds' ? 'worlds' : 'title');
  // The campaign this tab was in a moment ago: a wish the title route is asked about.
  const [wanted, setWanted] = useState(start.page === 'campaign' ? start.id : '');
  // The title is asked anew at each visit: what was on it before a campaign was played is out of date.
  const [visit, setVisit] = useState(() => ({ number: nextVisit(), campaignId: wanted || readFrontCard() }));
  const [frontId, setFrontId] = useState(visit.campaignId);
  const [entered, setEntered] = useState<RpgCampaignEntry | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLookingUp, setIsLookingUp] = useState(false);
  const [sceneInFront, setSceneInFront] = useState(false);
  const [failure, setFailure] = useState('');
  const hasScene = page === 'title' || page === 'quick';
  const [Workspace, setWorkspace] = useState<ComponentType<RpgWorkspaceProps> | null>(null);
  // Each way into or out of a campaign ends the one before it, whose answer may still be on the way.
  const attempt = useRef(0);

  const title = useQuery({
    queryKey: ['feature', 'rpg', 'title', visit.number, visit.campaignId],
    queryFn: () => rpgTitleClient.title(visit.campaignId),
    enabled: hasScene && !entered,
    retry: false,
  });

  const goToTitle = useCallback((campaignId: string, reason = '') => {
    attempt.current += 1;
    writeOpeningMemory({ at: 'title' });
    setWanted('');
    setEntered(null);
    setIsPlaying(false);
    setIsLookingUp(false);
    setSceneInFront(false);
    setFailure(reason);
    setPage('title');
    setFrontId(campaignId);
    setVisit({ number: nextVisit(), campaignId });
  }, []);

  const cardsShown = useRef<RpgTitleCard[]>([]);
  const enter = useCallback(async (campaign: RpgCampaignEntry, { behindScene }: { behindScene: boolean }) => {
    attempt.current += 1;
    const mine = attempt.current;
    stopWaitingPictures(queryClient, cardsShown.current);
    setFailure('');
    setIsLookingUp(true);
    // When it was last played decides whether the world catches up (the resume turn). A campaign that comes from
    // elsewhere than a card is looked up; one just made was played a moment ago.
    let entry = campaign;
    if (entry.lastPlayedMs === undefined) {
      const card = await rpgTitleClient.title(entry.id).then((answer) => answer.remembered, () => null);
      if (attempt.current !== mine) return;
      if (card) entry = entryOf(card);
    }
    writeOpeningMemory({ at: 'campaign', id: entry.id, seen: Date.now() });
    writeFrontCard(entry.id);
    setWanted('');
    setFrontId(entry.id);
    setIsPlaying(false);
    setIsLookingUp(false);
    setSceneInFront(behindScene);
    setPage((from) => (behindScene ? from : 'title'));
    setEntered(entry);
    try {
      const loaded = await import('../RpgWorkspace');
      if (attempt.current === mine) setWorkspace(() => loaded.RpgWorkspace);
    } catch (error) {
      if (attempt.current === mine) goToTitle(entry.id, rpgPlayerMessage(error, 'The game could not be loaded.'));
    }
  }, [goToTitle, queryClient]);

  // Coming back within ten minutes: the campaign, if the title route says it is this player's and still there.
  const { data: titleData, isError: titleFailed } = title;
  useEffect(() => { if (titleData) cardsShown.current = shownCards(titleData); }, [titleData]);
  useEffect(() => {
    if (!wanted || entered) return;
    if (titleFailed) goToTitleQuietly();
    else if (titleData?.remembered?.id === wanted) void enter(entryOf(titleData.remembered), { behindScene: false });
    else if (titleData) goToTitleQuietly();

    function goToTitleQuietly() {
      writeOpeningMemory({ at: 'title' });
      setWanted('');
    }
  }, [enter, entered, titleData, titleFailed, wanted]);

  // The play screen's code is fetched while the player reads the title.
  useEffect(() => {
    if (titleData?.state === 'returning') void import('../RpgWorkspace').catch(() => undefined);
  }, [titleData?.state]);

  useEffect(() => {
    if (!entered || !isPlaying) return undefined;
    const { id } = entered;
    const renew = () => {
      const memory = readOpeningMemory();
      if (memory?.at === 'campaign' && memory.id === id) writeOpeningMemory({ at: 'campaign', id, seen: Date.now() });
    };
    const whileSeen = () => { if (document.visibilityState === 'visible') renew(); };
    const timer = window.setInterval(whileSeen, SEEN_EVERY_MS);
    // Going out of sight is the last moment it was seen.
    document.addEventListener('visibilitychange', renew);
    window.addEventListener('pagehide', whileSeen);
    renew();
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', renew);
      window.removeEventListener('pagehide', whileSeen);
      whileSeen();
    };
  }, [entered, isPlaying]);

  // The scene stays in front while the campaign loads, then fades from it.
  useEffect(() => {
    if (!isPlaying || !sceneInFront) return undefined;
    const timer = window.setTimeout(() => setSceneInFront(false), FADE_MS);
    return () => window.clearTimeout(timer);
  }, [isPlaying, sceneInFront]);

  const chooseFront = useCallback((card: RpgTitleCard) => {
    setFrontId(card.id);
    writeFrontCard(card.id);
    setFailure('');
  }, []);

  const enterFromElsewhere = (campaign: RpgCampaignEntry) => void enter(campaign, { behindScene: false });

  if (page === 'all') {
    const front = titleData?.state === 'returning'
      ? [...titleData.cards, titleData.remembered].find((card) => card?.id === frontId) ?? titleData.cards[0] : undefined;
    return (
      <RpgAllCampaigns
        view={front ? sceneViewOf(front) : INN_AT_NIGHT}
        picture={front?.picture}
        onBack={() => goToTitle(frontId)}
        onEnterCampaign={enterFromElsewhere}
        onNewCampaign={() => setPage('new')}
        onWorlds={() => setPage('worlds')}
      />
    );
  }
  if (page === 'worlds' || page === 'new' || page === 'own-hero') {
    const beside = { onBack: () => goToTitle(frontId), onEnterCampaign: enterFromElsewhere };
    return (
      <Suspense fallback={<OpeningWait>Opening…</OpeningWait>}>
        {page === 'worlds'
          ? <RpgWorldsPage {...beside} />
          : <RpgNewCampaign key={page} isOwnHero={page === 'own-hero'} onWorlds={() => setPage('worlds')} {...beside} />}
      </Suspense>
    );
  }

  const isWaiting = Boolean(wanted) || (isLookingUp && !titleData);
  const showsTitle = (!entered || sceneInFront) && !isWaiting;
  const stage = isPlaying ? 'fading' : entered || isLookingUp ? 'entering' : 'front';
  const isFirstVisit = titleData?.state === 'first_visit';
  const quickStart = isFirstVisit || page === 'quick' ? titleData?.quick_start : undefined;
  const themeOf = titleData?.state === 'returning' && !entered ? frontId || titleData.cards[0]?.id : '';
  const enterBehindScene = (card: RpgTitleCard) => void enter(entryOf(card), { behindScene: true });
  return (
    <div className={`rpg-opening-stage${entered ? ' is-entered' : ''}`}>
      {themeOf ? <RpgMusic campaignId={themeOf} cues={TITLE_THEME} withSwitch /> : null}
      {entered && Workspace ? (
        <Workspace
          key={entered.id}
          module={module}
          campaign={entered}
          onFailed={(error) => goToTitle(entered.id, rpgPlayerMessage(error, 'This campaign could not be opened.'))}
          onReady={() => setIsPlaying(true)}
          onTitleScreen={() => {
            goToTitle(entered.id);
            void queryClient.invalidateQueries({ queryKey: ['feature', 'rpg', 'title-recap', entered.id] });
          }}
        />
      ) : null}
      {entered && !isPlaying && !sceneInFront ? <OpeningWait>Opening your campaign…</OpeningWait> : null}
      {isWaiting ? <OpeningWait>{wanted ? 'Going back to your campaign…' : 'Opening your campaign…'}</OpeningWait> : null}
      {showsTitle && quickStart ? (
        <RpgFirstVisit
          page={quickStart}
          failure={failure}
          stage={stage}
          onBack={isFirstVisit ? undefined : () => goToTitle(frontId)}
          onStarted={enterBehindScene}
          onOwnHero={() => setPage('own-hero')}
          onNewCampaign={() => setPage('new')}
          onWorlds={() => setPage('worlds')}
        />
      ) : null}
      {showsTitle && !quickStart ? (
        <RpgTitlePage
          answer={titleData}
          error={titleFailed ? rpgPlayerMessage(title.error, 'The gateway did not answer.') : ''}
          failure={failure}
          frontId={frontId}
          stage={stage}
          onAllCampaigns={() => setPage('all')}
          onChooseFront={chooseFront}
          onEnter={enterBehindScene}
          onNewCampaign={() => setPage('new')}
          onQuickStart={() => setPage('quick')}
          onRestored={(card) => goToTitle(card.id)}
          onRetry={() => void title.refetch()}
          onWorlds={() => setPage('worlds')}
        />
      ) : null}
    </div>
  );
}

function OpeningWait({ children }: { children: string }) {
  return <div className="rpg-opening rpg-opening-wait" data-own-theme role="status">{children}</div>;
}
