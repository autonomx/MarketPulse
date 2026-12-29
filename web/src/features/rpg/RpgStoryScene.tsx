/* eslint-disable react-hooks/exhaustive-deps -- baseline WP-9.x */
import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react';
import { CONSIDERING, STORYTELLER_WRITING, type RpgTurnUiEntry } from './rpgTurnEntries';
import type { RpgRollOfferPreview, RpgSessionSummaryPreview, RpgStoryMessagePreview } from './rpgUiTypes';
import {
  markRpgTurnReactCommitted,
  markRpgTurnVisible,
  rpgDiagnosticsEnabled,
  useLatestRpgTurnDiagnostics,
} from './rpgTurnDiagnostics';
import { storyMessageIdentity, useRpgTurnUiMessages } from './rpgTurnUiStore';
import { RpgAnnouncer } from './RpgAnnouncer';
import { RpgPlaceState } from './RpgPlaceState';
import type { RpgPlaceStatePreview, RpgSettlementWorksPreview } from './rpgPlaces';
import { RpgSettlementWorks } from './RpgSettlementWorks';
import { useRpgLoreLinks } from './rpgLoreLinks';
import { RpgSceneText } from './RpgSceneText';
import { speakerLabel } from './rpgUiRecords';
import { narrationBlocks, speakResponse, stopSpeaking, useRpgSpeaking, voiceAutoplay, type RpgSpeechOutcome } from './rpgVoices';
import { useRefusedSpeech } from '../../shared/speechWaitsForSong';
import { RpgAutoplaySwitch, RpgSpeakButton } from './RpgSpeakButton';
import { RpgReading } from './RpgReading';
import { RpgTakes } from './RpgTakes';
import { diceLanded, RpgDiceTray, RpgRollOfferCard } from './RpgDice';
import { useRpgDiceSettings } from './rpgDiceSettings';
import { RpgCharacterWords } from './RpgYourCharacter';
import type { SceneView } from './sceneArt/sceneView';
import './RpgVisualAssets.css';
import './RpgOutcomeFacts.css';
import './RpgStoryScene.css';

const VoiceSongNotice = lazy(async () => ({ default: (await import('../voice')).VoiceSongNotice }));
const PlayedScene = lazy(async () => ({ default: (await import('./sceneArt/PlayedScene')).PlayedScene }));

interface RpgStorySceneProps {
  children: ReactNode;
  /** Developer tools on: the turn's diagnostics show under the story. */
  developerTools?: boolean;
  /** How the place stands when it is damaged, closed or in ruins. */
  placeState?: RpgPlaceStatePreview;
  settlementWorks?: RpgSettlementWorksPreview;
  /** The place, drawn behind the story; a fight's board takes its room. */
  scene?: SceneView;
  recentEvents: string[];
  selectedSessionSummary: RpgSessionSummaryPreview;
  /** Rolls a roll the game showed first (dice.md): its line and card, played as the turn. None while a turn is on
   * its way: Roll waits. */
  onRoll?: (offer: RpgRollOfferPreview) => void;
  /** A fight on: the board takes the stage above the story. */
  stage?: ReactNode;
  /** False until the campaign's own read has come: what is in the log by then is history, not news. */
  storyLoaded?: boolean;
  storyMessages?: RpgStoryMessagePreview[];
  /** The world's time here, when it is known. */
  timeLabel?: string;
}

export function RpgStoryScene({ children, developerTools = false, onRoll, placeState, recentEvents, scene, selectedSessionSummary, settlementWorks, stage, storyLoaded = true, storyMessages = [], timeLabel }: RpgStorySceneProps) {
  const loreLinks = useRpgLoreLinks();
  const dice = useRpgDiceSettings();
  const [, setLandings] = useState(0);
  const allStoryMessages = useRpgTurnUiMessages(selectedSessionSummary.id, [...storyMessages]);
  // The story tells what the dice decided, so a turn's story waits until its dice land (dice.md).
  const visibleStoryMessages = withoutStoryAheadOfDice(allStoryMessages, dice.animation);
  // The lines in the log once a campaign has loaded are history: only those that arrive after them fade in (2.7).
  const historyRef = useRef<{ session: string; loaded: boolean; ids: Set<string> } | null>(null);
  if (historyRef.current?.session !== selectedSessionSummary.id || !historyRef.current.loaded) {
    historyRef.current = {
      session: selectedSessionSummary.id,
      loaded: storyLoaded,
      ids: new Set(visibleStoryMessages.map((message, index) => storyMessageIdentity(message, index))),
    };
  }
  const history = historyRef.current.ids;
  const newestTurn = visibleStoryMessages.at(-1)?.interactionId;
  const isNews = (message: RpgStoryMessagePreview, index: number) => {
    if (history.has(storyMessageIdentity(message, index))) return false;
    const { submissionId, status } = message as Partial<RpgTurnUiEntry>;
    // The player's line was shown when it was sent; a line from before the newest turn was only out of view.
    if (submissionId) return !(message.tone === 'player' && status === 'complete');
    return !message.interactionId || message.interactionId === newestTurn;
  };
  const diagnostics = useLatestRpgTurnDiagnostics(selectedSessionSummary.id);
  const showDiagnostics = developerTools || rpgDiagnosticsEnabled();
  const dialogueRef = useRef<HTMLDivElement | null>(null);
  const previousScrollHeight = useRef(0);
  const interactionIds = useMemo(
    () => [...new Set(visibleStoryMessages.map((message) => message.interactionId).filter((value): value is string => Boolean(value)))],
    [visibleStoryMessages],
  );
  const interactionKey = interactionIds.join('|');
  const retold = latestNarration(visibleStoryMessages);
  const newest = visibleStoryMessages[visibleStoryMessages.length - 1];
  // What moves the end of the story: a new message, or the one being written growing as its words arrive.
  const storyEnd = `${visibleStoryMessages.length}:${newest?.text.length ?? 0}`;
  const [speech, setSpeech] = useState<RpgSpeechOutcome | ''>('');
  const songInTheWay = useRefusedSpeech() !== null;
  const speaking = useRpgSpeaking();
  useAutoplayNewLines(selectedSessionSummary.id, visibleStoryMessages, setSpeech);

  // The story follows its newest words, unless the player has scrolled back to read: then it stays where they are.
  useLayoutEffect(() => {
    const element = dialogueRef.current;
    if (!element) return;
    const priorHeight = previousScrollHeight.current;
    if (priorHeight === 0 || element.scrollTop + element.clientHeight >= priorHeight - 24) {
      element.scrollTop = element.scrollHeight;
    }
    previousScrollHeight.current = element.scrollHeight;
  }, [selectedSessionSummary.id, storyEnd]);
  useOpensAtItsEnd(dialogueRef, selectedSessionSummary.id, storyLoaded);

  useLayoutEffect(() => {
    markRpgTurnReactCommitted(selectedSessionSummary.id, interactionIds);
    if (typeof requestAnimationFrame !== 'function') {
      markRpgTurnVisible(selectedSessionSummary.id, interactionIds);
      return undefined;
    }
    const frame = requestAnimationFrame(() => {
      markRpgTurnVisible(selectedSessionSummary.id, interactionIds);
    });
    return () => cancelAnimationFrame(frame);
  }, [selectedSessionSummary.id, interactionKey]);

  return (
    <section className={`rpg-card rpg-story-card${stage ? ' has-stage' : ''}`} aria-labelledby="rpg-story-scene-title">
      {scene && !stage ? <div className="rpg-story-place"><Suspense fallback={null}><PlayedScene campaignId={selectedSessionSummary.id} view={scene} /></Suspense></div> : null}
      <div className="rpg-story-heading">
        <h1 id="rpg-story-scene-title">{selectedSessionSummary.location}</h1>
        {timeLabel ? <p className="rpg-story-time">{timeLabel}</p> : null}
        <RpgAutoplaySwitch />
        {placeState ? <RpgPlaceState state={placeState} /> : null}
        {settlementWorks ? <RpgSettlementWorks works={settlementWorks} /> : null}
      </div>
      {selectedSessionSummary.summary && !stage ? <p className="rpg-scene-copy" title={selectedSessionSummary.summary}>{selectedSessionSummary.summary}</p> : null}
      {stage ? <div className="rpg-story-stage">{stage}</div> : null}
      {/* Focusable, so the story can be scrolled from the keyboard (RQ-7.6). */}
      {/* The log is read by navigation and announces nothing by itself; RpgAnnouncer says each outcome once (7.2). */}
      <div role="log" ref={dialogueRef} className="rpg-dialogue-stack" aria-label="Conversation" aria-live="off" tabIndex={0}>
        {visibleStoryMessages.length ? (
          visibleStoryMessages.map((message, index) => (
            <article key={lineElementKey(message, index)} data-interaction-id={message.interactionId}
              data-status={entryStatus(message)} data-tone={message.tone}
              className={entryClassName(message, isNews(message, index), Boolean(speaking?.keys.includes(lineKey(message))))}>
              <span className={`rpg-avatar rpg-avatar-small${message.tone === 'narrator' ? ' rpg-avatar-omnix' : ''}`}>
                {message.avatar}
              </span>
              <div>
                <strong>
                  {/* A person's name opens who they are, and how they and the hero stand (their lore card). */}
                  {message.tone === 'npc' && message.speakerId && message.speakerId !== 'narrator' && loreLinks ? (
                    <button className="rpg-lore-entry-speaker" onClick={() => loreLinks.open(message.speakerId ?? '')}
                      title={`About ${message.speaker}`} type="button">{message.speaker}</button>
                  ) : message.speaker}
                </strong>
                {entryStateLabel(message) ? (
                  <span className={`rpg-entry-state${entryStatus(message) === 'failed' ? ' is-failed' : ''}`}>{entryStateLabel(message)}</span>
                ) : null}
                {isSpeakable(message) ? (
                  <RpgSpeakButton lineKey={lineKey(message)} speaker={message.speaker}
                    onPlay={() => void speakResponse(selectedSessionSummary.id, spokenBlocks(message), [lineKey(message)])
                      .then(setSpeech)} />
                ) : null}
                {message.messageKind === 'dice' && message.dice?.length ? (
                  <RpgDiceTray id={String(message.id ?? '')} dice={message.dice}
                    animate={dice.animation} onLanded={() => setLandings((value) => value + 1)} />
                ) : message.messageKind === 'roll_offer' && message.rollOffer ? (
                  <RpgRollOfferCard offer={message.rollOffer} onRoll={onRoll} />
                ) : message.messageKind === 'outcome' && message.facts?.length ? (
                  <ul className="rpg-outcome-facts" aria-label="What changed">
                    {message.facts.map((fact, factIndex) => (
                      <li key={`${fact.kind}:${factIndex}`} data-kind={fact.kind}
                        className={`rpg-outcome-fact rpg-outcome-fact-${fact.tone ?? 'neutral'}${isNews(message, index) ? ' motion-pop' : ''}`}
                        style={{ '--motion-stagger': Math.min(factIndex, 6) } as CSSProperties}>
                        {fact.text}
                      </li>
                    ))}
                  </ul>
                ) : message.messageKind === 'reading' && message.reading ? (
                  <RpgReading reading={message.reading} />
                ) : message.messageKind === 'your_character' && message.characterWords?.length ? (
                  <RpgCharacterWords words={message.characterWords} />
                ) : (
                  <p><RpgSceneText text={message.text} links={message.links} voices={message.voices} names={quoteNamer(message)} /></p>
                )}
                {retold && message === retold ? (
                  <RpgTakes key={retold.interactionId} sessionId={selectedSessionSummary.id} turnId={retold.interactionId ?? ''} />
                ) : null}
              </div>
            </article>
          ))
        ) : (
          recentEvents.slice(0, 2).map((event, index) => (
            <article key={`recent-event:${index}`}>
              <span className="rpg-avatar rpg-avatar-small rpg-avatar-omnix">{index + 1}</span>
              <div>
                <strong>Live session event</strong>
                <p>{event}</p>
              </div>
            </article>
          ))
        )}
      </div>
      <RpgAnnouncer key={selectedSessionSummary.id} loaded={storyLoaded} messages={allStoryMessages} />
      {songInTheWay ? <Suspense fallback={null}><VoiceSongNotice className="rpg-speech-status" /></Suspense> : null}
      {speech === 'silent' ? <p className="rpg-speech-status" role="status">The voices are unavailable just now; the text stands.</p> : null}
      {showDiagnostics && diagnostics ? <TurnDiagnostics diagnostics={diagnostics} /> : null}
      {children}
    </section>
  );
}

const OPENING_MS = 1000;

/**
 * A campaign opens at the end of its story. Older lines take their real height only once they come near the screen
 * (`content-visibility`), which moves the end after the first scroll to it: for a moment after loading the log is
 * kept there, unless the player moves it first.
 */
function useOpensAtItsEnd(log: RefObject<HTMLElement | null>, sessionId: string, loaded: boolean): void {
  useLayoutEffect(() => {
    const element = log.current;
    if (!element || !loaded || typeof requestAnimationFrame !== 'function') return undefined;
    const until = performance.now() + OPENING_MS;
    let frame = 0;
    const keep = () => {
      element.scrollTop = element.scrollHeight;
      if (performance.now() < until) frame = requestAnimationFrame(keep);
    };
    const stop = () => cancelAnimationFrame(frame);
    const moves = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;
    frame = requestAnimationFrame(keep);
    for (const move of moves) element.addEventListener(move, stop, { passive: true });
    return () => {
      stop();
      for (const move of moves) element.removeEventListener(move, stop);
    };
  }, [loaded, log, sessionId]);
}

/**
 * Auto-play (EV-13), when switched on: every line of a response is spoken once it is final ("complete"), and only
 * then, its notices too; what a campaign shows when it is opened or switched to (its history, once loaded) is not
 * played again. Every line the player did not write can be played by hand. A campaign left stops speaking.
 */
const NOT_STORY_NOTICES = new Set(['storyteller_unavailable']);

function useAutoplayNewLines(sessionId: string, messages: RpgStoryMessagePreview[],
  onOutcome: (outcome: RpgSpeechOutcome) => void): void {
  const spoken = useRef<{ session: string; interaction: string } | null>(null);
  const finalMessages = messages.filter(isSpeakable);
  const latest = finalMessages.length ? finalMessages[finalMessages.length - 1].interactionId ?? '' : '';
  const stillWriting = messages.some((message) => message.interactionId === latest
    && (message as { status?: string }).status === 'pending');

  useEffect(() => {
    if (spoken.current?.session !== sessionId) {
      if (latest) spoken.current = { session: sessionId, interaction: latest };  // its history: nothing plays
      return;
    }
    if (!latest || stillWriting || latest === spoken.current.interaction) return;
    spoken.current = { session: sessionId, interaction: latest };
    if (!voiceAutoplay()) return;
    // A notice that is not the story (the storyteller unavailable, with its help) is not read unasked.
    const lines = finalMessages.filter((message) => message.interactionId === latest
      && !NOT_STORY_NOTICES.has(message.messageKind ?? ''));
    void speakResponse(sessionId, lines.flatMap(spokenBlocks), lines.map(lineKey), { auto: true }).then(onOutcome);
  }, [latest, stillWriting, sessionId]);

  useEffect(() => () => stopSpeaking(), [sessionId]);
}

/** A turn's story held back while its dice tumble: everything of the turn but the player's line and the dice. */
export function withoutStoryAheadOfDice(messages: RpgStoryMessagePreview[], animation: boolean): RpgStoryMessagePreview[] {
  if (!animation) return messages;
  const rolling = new Set(messages
    .filter((message) => message.messageKind === 'dice' && message.interactionId && !diceLanded(String(message.id ?? '')))
    .map((message) => message.interactionId as string));
  if (!rolling.size) return messages;
  return messages.filter((message) => !message.interactionId || !rolling.has(message.interactionId)
    || message.messageKind === 'dice' || message.tone === 'player');
}

/** The latest turn's narration once it is final: what can be told again (RpgTakes). None while a turn is on its way. */
export function latestNarration(messages: RpgStoryMessagePreview[]): RpgStoryMessagePreview | undefined {
  const turns = messages.filter((message) => message.messageKind !== 'roll_offer');
  const latest = turns[turns.length - 1]?.interactionId;
  if (!latest || turns.some((message) => ['pending', 'optimistic'].includes((message as { status?: string }).status ?? ''))) {
    return undefined;
  }
  return turns.find((message) => message.interactionId === latest && message.messageKind === 'narration');
}

const NOT_SPOKEN = new Set(['outcome', 'dice', 'roll_offer', 'your_character']);

/** A line that can be read aloud: one the player did not write, final, with words (not the outcome card or dice). */
function isSpeakable(message: RpgStoryMessagePreview): boolean {
  return message.tone !== 'player' && !NOT_SPOKEN.has(message.messageKind ?? '') && Boolean(message.text.trim())
    && ((message as { status?: string }).status ?? 'complete') === 'complete';
}

/** A line's spoken blocks: the narrator's voice for a line that names no speaker (a notice, the plain account). */
function spokenBlocks(message: RpgStoryMessagePreview): ReturnType<typeof narrationBlocks> {
  return narrationBlocks(message.text, message.voices, message.speakerId || 'narrator');
}

/** Who speaks a quote inside a line (scene-prose.md, 3): the name their answer came with, else their id's words. */
function quoteNamer(message: RpgStoryMessagePreview): (speakerId: string) => string {
  return (speakerId) => message.quoteNames?.[speakerId] ?? speakerLabel(speakerId);
}

/** What names a line while it is read, so its button and its place in the story show it. */
function lineKey(message: RpgStoryMessagePreview): string {
  return String(message.id ?? `${message.interactionId ?? ''}:${message.messageKind ?? ''}:${message.messageIndex ?? 0}`);
}

function TurnDiagnostics({ diagnostics }: { diagnostics: NonNullable<ReturnType<typeof useLatestRpgTurnDiagnostics>> }) {
  return (
    <details className="rpg-turn-diagnostics">
      <summary>Turn diagnostics</summary>
      <dl>
        <DiagnosticRow label="Trace" value={diagnostics.traceId} />
        <DiagnosticRow label="Submission" value={diagnostics.submissionId} />
        <DiagnosticRow label="Interaction" value={diagnostics.interactionId} />
        <DiagnosticRow label="Response bytes" value={diagnostics.responseBytes} />
        <DiagnosticRow label="Server attribution" value={formatPercent(diagnostics.serverAttributionPercent)} />
        <DiagnosticRow label="Request → headers" value={formatMs(diagnostics.client.requestToHeadersMs)} />
        <DiagnosticRow label="Headers → body" value={formatMs(diagnostics.client.headersToBodyMs)} />
        <DiagnosticRow label="Body → parse" value={formatMs(diagnostics.client.bodyToParseMs)} />
        <DiagnosticRow label="Parse → store" value={formatMs(diagnostics.client.parseToStoreMs)} />
        <DiagnosticRow label="Store → React commit" value={formatMs(diagnostics.client.storeToCommitMs)} />
        <DiagnosticRow label="Commit → visible" value={formatMs(diagnostics.client.commitToVisibleMs)} />
        <DiagnosticRow label="Request → visible" value={formatMs(diagnostics.client.requestToVisibleMs)} />
      </dl>
      {diagnostics.serverTiming ? <code>{diagnostics.serverTiming}</code> : null}
      {diagnostics.serverPayloadTiming ? <pre>{JSON.stringify(diagnostics.serverPayloadTiming, null, 2)}</pre> : null}
    </details>
  );
}

function DiagnosticRow({ label, value }: { label: string; value: string | number | undefined }) {
  if (value === undefined || value === '') return null;
  return (
    <>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </>
  );
}

function formatMs(value: number | undefined): string | undefined {
  return value === undefined ? undefined : `${value.toFixed(1)} ms`;
}

function formatPercent(value: number | undefined): string | undefined {
  return value === undefined ? undefined : `${value.toFixed(1)}%`;
}

/** A line's place in its turn's journey, when the turn store holds it: sending, refused, or settled. */
export function entryStatus(message: RpgStoryMessagePreview): 'pending' | 'failed' | undefined {
  const { status } = message as Partial<RpgTurnUiEntry>;
  if (status === 'optimistic' || status === 'pending') return 'pending';
  if (status === 'failed') return 'failed';
  return undefined;
}

/** What a line not yet settled says of itself: nothing where its own words already do ("Considering the scene…"). */
export function entryStateLabel(message: RpgStoryMessagePreview): string {
  const status = entryStatus(message);
  if (status === 'pending') return message.tone === 'player' ? 'Sending' : isPlaceholder(message) ? '' : 'Writing';
  if (status !== 'failed') return '';
  if ((message as Partial<RpgTurnUiEntry>).failure === 'unknown') return message.tone === 'player' ? 'No answer' : '';
  return message.tone === 'player' ? 'Not taken' : 'Failed';
}

/** A pending line that stands for words still to come; once it holds some, it is being read and keeps still. */
function isPlaceholder(message: RpgStoryMessagePreview): boolean {
  return message.text === CONSIDERING || message.text === STORYTELLER_WRITING;
}

/** The player's line is one element from sending to settled, though its id changes when the turn is taken. */
function lineElementKey(message: RpgStoryMessagePreview, index: number): string {
  const { submissionId } = message as Partial<RpgTurnUiEntry>;
  return submissionId && message.tone === 'player' ? `${submissionId}:player` : storyMessageIdentity(message, index);
}

/** A line's classes: new lines fade in, a line on its way breathes, a refusal flashes once (play-screen-look.md, 2.7). */
export function entryClassName(message: RpgStoryMessagePreview, isNew: boolean, isSpeaking: boolean): string | undefined {
  const status = entryStatus(message);
  const classes = [
    isNew ? 'motion-live-in' : '',
    status === 'pending' ? 'is-pending' : '',
    status === 'pending' && (message.tone === 'player' || isPlaceholder(message)) ? 'motion-breathe' : '',
    status === 'failed' ? 'is-failed motion-flash' : '',
    isSpeaking ? 'is-speaking' : '',
  ].filter(Boolean);
  return classes.length ? classes.join(' ') : undefined;
}
