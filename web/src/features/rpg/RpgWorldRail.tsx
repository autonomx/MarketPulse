import { Progress, Text } from '@mantine/core';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { rpgSessionClient } from './api/rpgSessionClient';
import { rpgLocalMap } from './rpgLocalMap';
import { PersonBadge } from './figures/PersonBadge';
import { useRpgLoreLinks } from './rpgLoreLinks';
import { useRpgMapJourney } from './useRpgMapJourney';
import { RpgToldName } from './RpgIntrigueCards';
import { RpgMapDialog } from './RpgMapDialog';
import { RpgMapThumbnail } from './RpgMapThumbnail';
import { RpgGameTable } from './RpgGameTable';
import { RpgTacticalGrid } from './RpgTacticalGrid';
import { RpgPlotsHere } from './RpgPlotsHere';
import { RpgReadablesHere } from './RpgReading';
import { RpgStoriesToTell } from './RpgOldStories';
import { RpgWorksHere } from './RpgWorksHere';
import { LOADING_LOCATION } from './rpgUiState';
import type { RpgCheckpointSummaryPreview, RpgHerePreview, RpgJobCardPreview, RpgPersonHerePreview, RpgSaidOfYouPreview, RpgSessionSummaryPreview, RpgWorldStateRowPreview } from './rpgUiTypes';
import './RpgVisualAssets.css';
import './RpgWorldRail.css';
import { asRecord } from './rpgValues';

/** The conditions that change what the hero does now; the rest are in the World panel. */
const NEAR_CONDITIONS: ReadonlySet<string> = new Set(['Weather', 'Temperature', 'Light', 'Hazards']);
/** How a promise the hero made stands, as a person's memory of it says. */
const PROMISE_LABELS: Readonly<Record<string, string>> = { open: 'still open', kept: 'kept', broken: 'broken',
  void: 'came to nothing' };
/** Two arrows pointing out: the icon that opens the interactive map. */
const EXPAND_ICON = (
  <svg aria-hidden="true" fill="none" focusable="false" height="16" stroke="currentColor" strokeLinecap="round"
    strokeLinejoin="round" strokeWidth="2" viewBox="0 0 24 24" width="16">
    <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
  </svg>
);
/** A globe: the icon that shows the map one level above where the hero stands. */
const WORLD_ICON = (
  <svg aria-hidden="true" fill="none" focusable="false" height="16" stroke="currentColor" strokeLinecap="round"
    strokeLinejoin="round" strokeWidth="2" viewBox="0 0 24 24" width="16">
    <circle cx="12" cy="12" r="9" />
    <path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
  </svg>
);

interface RpgReportAssetPreview {
  id: unknown;
  module?: unknown;
  file_name?: unknown;
  type?: unknown;
}

interface RpgWorldRailProps {
  autoplayRunning: boolean;
  autoplayStatusLabel: string;
  className?: string;
  checkpointSummary: RpgCheckpointSummaryPreview;
  currentMapId?: string | null;
  /** The jobs, autoplay and assets card shows with Developer tools on. */
  developerTools?: boolean;
  here: RpgHerePreview;
  isAutoplayPending: boolean;
  isRefreshingJobs: boolean;
  jobCards: RpgJobCardPreview[];
  onRefreshJobs: () => void;
  /** Picks a person here to say the next typed line to. */
  onPickPerson?: (id: string) => void;
  onSelectCommand: (command: string) => void;
  /** Plays a card's reading as a turn, with its command for the log (an ask's Pay, Give or Convince). */
  onCardAction?: (command: string, card: Record<string, unknown>) => void;
  onToggleAutoplay: () => void;
  rpgAssets: RpgReportAssetPreview[];
  rpgJobCount: number;
  selectedSessionSummary: RpgSessionSummaryPreview;
  worldStateRows: RpgWorldStateRowPreview[];
}

/** What a person here remembers of the hero, newest first; read-only: it changes only through turns (memory.md, Q-75). */
function RpgHereMemories({ person }: { person: RpgPersonHerePreview }) {
  if (!person.remembers?.length) return null;
  return (
    <details className="rpg-here-memory">
      <summary>What {person.name} remembers</summary>
      <ul aria-label={`What ${person.name} remembers of you`}>
        {person.remembers.map((memory) => (
          <li key={memory.id || `${memory.day}-${memory.text}`}>
            <span className="rpg-here-memory-day">Day {memory.day}</span>
            <span>{memory.text}{memory.promise ? ` (promise ${PROMISE_LABELS[memory.promise] ?? memory.promise})` : ''}</span>
          </li>
        ))}
      </ul>
    </details>
  );
}

/** What a person here has heard of the hero, as hearsay (news-and-reputation.md, 7); read-only. */
function RpgHereHeardOf({ person }: { person: RpgPersonHerePreview }) {
  if (!person.heardOfYou?.length) return null;
  return (
    <details className="rpg-here-memory">
      <summary>What {person.name} has heard of you</summary>
      <ul aria-label={`What ${person.name} has heard of you`}>
        {person.heardOfYou.map((line, index) => <li key={`${index}-${line}`}>{line}</li>)}
      </ul>
    </details>
  );
}

/** What people say of the hero, place by place (news-and-reputation.md, 7): a level and traits in words, hearsay. */
function RpgSaidOfYou({ places }: { places?: RpgSaidOfYouPreview[] }) {
  if (!places?.length) return null;
  const here = places.find((row) => row.here);
  return (
    <>
      {here ? (
        <p className="rpg-here-said" aria-label="What people here say of you">
          People here: {here.level}{here.knownFor.length ? `, known as ${here.knownFor.join(', ')}` : ''}
        </p>
      ) : null}
      <RpgSaidOfYouPlaces places={places} />
    </>
  );
}

function RpgSaidOfYouPlaces({ places }: { places: RpgSaidOfYouPreview[] }) {
  return (
    <details className="rpg-here-memory">
      <summary>What people say of you</summary>
      <ul aria-label="What people say of you">
        {places.map((row) => (
          <li key={row.placeId}>
            <strong>{row.place}</strong>: {row.level}{row.knownFor.length ? `, known as ${row.knownFor.join(', ')}` : ''}
            {row.said.map((line, index) => <div key={`${index}-${line}`}>{line}</div>)}
          </li>
        ))}
      </ul>
    </details>
  );
}

/** What a person here asks of the hero before they help (real-people.md, 2, Q-135): the price with a Pay button,
 * or the checks that may convince them; a met ask waits as ready, to be given on the next word to them. */
function RpgHereAsks({ onCardAction, onSelectCommand, person }: {
  onCardAction?: (command: string, card: Record<string, unknown>) => void;
  onSelectCommand: (command: string) => void;
  person: RpgPersonHerePreview;
}) {
  if (!person.asks?.length) return null;
  // A button with a reading plays it as a turn; without one (or no live campaign), its line goes to the composer.
  const play = (command: string, card?: Record<string, unknown>) => (
    card && onCardAction ? onCardAction(command, card) : onSelectCommand(command));
  return (
    <section className="rpg-here-asks" aria-label={`What ${person.name} wants`}>
      <p className="eyebrow">What {person.name} wants</p>
      {person.asks.map((ask) => (
        <div key={ask.id} className="rpg-here-ask">
          {ask.status === 'met' ? (
            <p>Ready: {person.name} will help with {ask.about}. Speak to them.</p>
          ) : (
            <>
              <p>For {ask.about}: {ask.terms ?? ask.price ?? 'something first'}.</p>
              <div role="group" className="rpg-here-list" aria-label={`Ways to meet what ${person.name} asks`}>
                {ask.price && ask.payCommand ? (
                  <button disabled={Boolean(ask.cannotPay)} onClick={() => play(ask.payCommand ?? '', ask.payCard)}
                    title={ask.cannotPay ?? `Pay ${person.name} ${ask.price}`} type="button">
                    Pay {ask.price}
                  </button>
                ) : null}
                {ask.bring && ask.giveCommand ? (
                  <button onClick={() => play(ask.giveCommand ?? '', ask.giveCard)} title={`Give ${person.name} the ${ask.bring}`}
                    type="button">
                    Give the {ask.bring}
                  </button>
                ) : null}
                {(ask.convince ?? []).map((kind) => (
                  <button key={kind} onClick={() => play(`I try to ${kind} ${person.name} about ${ask.about}.`, ask.convinceCards?.[kind])}
                    title={kind === 'intimidate' && ask.threatWarning ? ask.threatWarning : `Try to ${kind} ${person.name}`}
                    type="button">
                    {kind === 'persuade' ? 'Convince' : kind === 'intimidate' ? 'Lean on them' : 'Deceive'}
                  </button>
                ))}
              </div>
              {ask.cannotPay ? <p className="rpg-here-ask-note">{ask.cannotPay}</p> : null}
              {ask.noTalk ? <p className="rpg-here-ask-note">{ask.noTalk}</p> : null}
              {ask.threatWarning && ask.convince?.includes('intimidate') ? (
                <p className="rpg-here-ask-note">{ask.threatWarning}</p>
              ) : null}
            </>
          )}
        </div>
      ))}
    </section>
  );
}

/** "What they're like" (real-people.md, 5, Q-134): the person's profile in words, closed until the player opens it;
 * whether it is open is remembered per campaign and person in the browser. It changes nothing in play. */
function RpgHereLike({ person, sessionId }: { person: RpgPersonHerePreview; sessionId: string }) {
  const key = `omnix:rpg:like-open:${sessionId}:${person.id}`;
  const [open, setOpen] = useState(() => {
    try {
      return typeof window !== 'undefined' && window.localStorage.getItem(key) === '1';
    } catch {
      return false;
    }
  });
  const like = person.like;
  if (!like) return null;
  return (
    <details className="rpg-here-like" open={open} onToggle={(event) => {
      const now = (event.currentTarget as HTMLDetailsElement).open;
      setOpen(now);
      try {
        window.localStorage.setItem(key, now ? '1' : '0');
      } catch {
        // a browser that keeps nothing: the section just starts closed next time
      }
    }}>
      <summary>What {person.name} is like</summary>
      {like.bio ? <p>{like.bio}</p> : null}
      {like.changed ? <p className="rpg-here-changed">{like.changed}.</p> : null}
      {like.temperament ? <p>{like.temperament}</p> : null}
      {like.manner ? <p>{like.manner}</p> : null}
      {like.interests?.length ? <p>Cares about: {like.interests.join(', ')}.</p> : null}
      {like.values?.length ? <p>Holds to: {like.values.join(', ')}.</p> : null}
      {like.wants ? <p>Wants: {like.wants}</p> : null}
    </details>
  );
}

/** What the hero can act on where they stand: the map, who is here and where the paths lead. */
export function RpgWorldRail({
  autoplayRunning,
  autoplayStatusLabel,
  className,
  checkpointSummary,
  currentMapId,
  developerTools = false,
  here,
  isAutoplayPending,
  isRefreshingJobs,
  jobCards,
  onRefreshJobs,
  onPickPerson,
  onCardAction,
  onSelectCommand,
  onToggleAutoplay,
  rpgAssets,
  rpgJobCount,
  selectedSessionSummary,
  worldStateRows,
}: RpgWorldRailProps) {
  const railClassName = className ? `rpg-right-rail ${className}` : 'rpg-right-rail';
  const lore = useRpgLoreLinks();
  const liveSessionQuery = useQuery({
    queryKey: ['feature', 'rpg', 'session', selectedSessionSummary.id],
    queryFn: () => rpgSessionClient.getRpgSession(selectedSessionSummary.id),
    enabled: Boolean(selectedSessionSummary.id.trim()),
  });
  const sessionRecord = asRecord(liveSessionQuery.data?.session);
  const stateRecord = asRecord(sessionRecord.state);
  const mapStateRecord = asRecord(stateRecord.map_state);
  const queriedMapId = typeof mapStateRecord.current_map_id === 'string' ? mapStateRecord.current_map_id.trim() : '';
  const activeMapId = currentMapId?.trim() || queriedMapId;
  const [visibleJobCards, visibleAssets] = [jobCards.slice(0, 3), rpgAssets.slice(0, 3)];
  const conditions = worldStateRows.filter((row) => NEAR_CONDITIONS.has(row.label));

  return (
    <aside className={railClassName} aria-label="World and places">
      <RpgRailMapCard activeMapId={activeMapId} revision={liveSessionQuery.dataUpdatedAt}
        selectedSessionSummary={selectedSessionSummary} sessionRecord={sessionRecord} />

      <section className="rpg-card rpg-here-card" aria-label="Here">
        <p className="eyebrow">Here</p>
        {here.people.length ? (
          <div role="group" className="rpg-here-list" aria-label="People here">
            {(here.talkTo?.length ? here.talkTo : here.people.map((name): RpgPersonHerePreview => ({ id: '', name }))).map(({ id, look, name }) => (
              <span className="rpg-here-person" key={id || name}>
                <button onClick={() => (id && onPickPerson ? onPickPerson(id) : onSelectCommand(`I talk to ${name}.`))} title={`Say your next line to ${name}`} type="button">
                  {look ? <PersonBadge look={look} seed={id} /> : null}
                  {name}
                </button>
                {id && lore?.sessionId ? (
                  <button aria-label={`About ${name}`} className="rpg-here-about" onClick={() => lore.open(id)} title={`About ${name}`} type="button">ⓘ</button>
                ) : null}
              </span>
            ))}
          </div>
        ) : <p className="rpg-here-empty">No one else is here.</p>}
        {(here.talkTo ?? []).map((person) => <RpgToldName key={`told-${person.id}`} name={person.name} told={person.toldName} />)}
        {(here.talkTo ?? []).filter((person) => person.ailing).map((person) => (
          <p className="rpg-here-said" key={`ails-${person.id}`}>{person.name} is {person.ailing}</p>
        ))}
        {(here.talkTo ?? []).map((person) => <RpgHereAsks key={`asks-${person.id}`} onCardAction={onCardAction} onSelectCommand={onSelectCommand} person={person} />)}
        {(here.talkTo ?? []).map((person) => <RpgStoriesToTell key={`tell-${person.id}`} onCardAction={onCardAction} onSelectCommand={onSelectCommand} person={person} />)}
        <RpgReadablesHere onCardAction={onCardAction} onSelectCommand={onSelectCommand} readable={here.readable} />
        {(here.talkTo ?? []).map((person) => (
          <RpgGameTable key={`game-${person.id}`} onCardAction={onCardAction} person={person} sessionId={selectedSessionSummary.id} />
        ))}
        <RpgWorksHere onCardAction={onCardAction} onSelectCommand={onSelectCommand} works={here.works} />
        <RpgPlotsHere onCardAction={onCardAction} onSelectCommand={onSelectCommand} plots={here.plots} />
        {(here.talkTo ?? []).map((person) => <RpgHereMemories key={`remembers-${person.id}`} person={person} />)}
        {(here.talkTo ?? []).map((person) => <RpgHereHeardOf key={`heard-${person.id}`} person={person} />)}
        <RpgSaidOfYou places={here.saidOfYou} />
        {(here.talkTo ?? []).map((person) => <RpgHereLike key={`like-${person.id}`} person={person} sessionId={selectedSessionSummary.id} />)}
        {here.exits.length ? (
          <>
            <p className="eyebrow">Paths</p>
            <div role="group" className="rpg-here-list" aria-label="Paths from here">
              {here.exits.map((name) => (
                <button key={name} onClick={() => onSelectCommand(`go to ${name}`)} title={`Go to ${name}`} type="button">
                  {name}
                </button>
              ))}
            </div>
          </>
        ) : null}
        {conditions.length ? (
          <dl className="rpg-here-conditions">
            {conditions.map((row) => (
              <div className={row.label === 'Hazards' ? 'is-hazard' : undefined} key={row.label} title={row.hint}>
                <dt>{row.label}</dt>
                <dd>{row.value}</dd>
              </div>
            ))}
          </dl>
        ) : null}
      </section>

      {developerTools ? (
      <section className="rpg-card rpg-jobs-card">
        <div className="rpg-section-heading">
          <p className="eyebrow">RPG jobs</p>
          <button type="button" onClick={onRefreshJobs} disabled={isRefreshingJobs}>
            {isRefreshingJobs ? 'Refreshing…' : 'Refresh RPG jobs'}
          </button>
        </div>
        <span>{rpgJobCount ? `${rpgJobCount} live` : 'No active RPG jobs'}</span>
        <div className="rpg-list-stack">
          {visibleJobCards.length ? (
            visibleJobCards.map((job) => (
              <article className="rpg-job-row" key={job.id}>
                <div>
                  <strong>{job.title}</strong>
                  <small>{job.status}</small>
                </div>
                <Progress value={job.progress} aria-label={`${job.title} progress`} />
                <Text size="xs">{job.detail}</Text>
                {job.errorDetail ? <Text className="rpg-job-error" size="xs">Reason: {job.errorDetail}</Text> : null}
              </article>
            ))
          ) : (
            <p className="rpg-empty-state">No RPG jobs are currently queued or running.</p>
          )}
        </div>
        <div role="group" className="rpg-survival-actions" aria-label="RPG runtime tools">
          <button className="rpg-secondary-button" type="button" onClick={onToggleAutoplay} disabled={isAutoplayPending}>
            {isAutoplayPending ? 'Updating autoplay…' : autoplayRunning ? 'Stop autoplay' : 'Start autoplay'}
          </button>
        </div>
        <small>{autoplayStatusLabel} · {checkpointSummary.label}: {checkpointSummary.detail}</small>
        {visibleAssets.map((asset) => (
          <article className="rpg-job-row" key={String(asset.id)}>
            <div>
              <h3>{String(asset.type)} / {String(asset.module)}</h3>
              <small>{String(asset.file_name || asset.id)}</small>
            </div>
          </article>
        ))}
      </section>
      ) : null}
    </aside>
  );
}

interface RpgRailMapCardProps {
  /** The map the interactive map opens at: the turn's, or the campaign's as last read. */
  activeMapId: string;
  /** Changes whenever the campaign does: the minimap asks for its map again. */
  revision: number;
  selectedSessionSummary: RpgSessionSummaryPreview;
  sessionRecord: Record<string, unknown>;
}

/** The place the hero stands in and its minimap, with the icons for the map around it and the interactive map. */
function RpgRailMapCard({ activeMapId, revision, selectedSessionSummary, sessionRecord }: RpgRailMapCardProps) {
  const { heroName, mapInstanceId, playerActorId } = rpgLocalMap(sessionRecord, selectedSessionSummary.id);
  const canOpenLiveMap = Boolean(selectedSessionSummary.id.trim() && (activeMapId || mapInstanceId));
  const [isMapOpen, setIsMapOpen] = useState(false);
  // The minimap shows where the hero stands, or, with World on, the map one level above it (a room's district).
  const [showsAround, setShowsAround] = useState(false);
  const liveSessionId = selectedSessionSummary.id.trim();
  // Going somewhere, the card shows the hero on the way there before it shows the place.
  const { chain: mapChain, journey, leaving, place: shown, revision: shownRevision } = useRpgMapJourney({
    place: { mapInstanceId, playerActorId }, revision, sessionId: liveSessionId, skip: isMapOpen || showsAround,
  });
  const hasMapAbove = mapChain.length > 1;
  const showsAbove = showsAround && hasMapAbove;
  const showsGrid = Boolean(shown.mapInstanceId && !journey && !showsAbove);
  // The place the hero stands in, named above its map; nothing until the campaign has loaded where that is.
  const placeName = selectedSessionSummary.location === LOADING_LOCATION ? '' : selectedSessionSummary.location.trim();
  const mapLabel = <span className="rpg-live-visual-label">{activeMapId ? 'Map ready' : 'No map for this place yet'}</span>;

  return (
    <>
      <section className="rpg-card rpg-map-card" aria-label="Map">
        <header className="rpg-map-heading">
          <div className="rpg-map-heading-text">
            <p className="eyebrow">Location</p>
            {placeName ? <h3 className="rpg-map-place" title={placeName}>{placeName}</h3> : null}
          </div>
          <button aria-label="Show the map around this place" aria-pressed={showsAbove} className="rpg-map-open-button"
            disabled={!hasMapAbove} onClick={() => setShowsAround((value) => !value)}
            title={showsAbove ? 'Back to this place' : 'Show the map around this place'} type="button">{WORLD_ICON}</button>
          {/* An icon, not a full-width button, so the map itself gets the room. */}
          <button aria-label="Open interactive map" className="rpg-map-open-button" disabled={!canOpenLiveMap}
            onClick={() => setIsMapOpen(true)} title="Open interactive map" type="button">{EXPAND_ICON}</button>
        </header>
        {/* The room's grid is a zoomable minimap with controls inside, so a group; a picture otherwise. */}
        <div role={shown.mapInstanceId || showsAbove ? 'group' : 'img'} className={showsGrid ? 'rpg-map-preview rpg-map-preview-has-grid' : 'rpg-map-preview'} aria-label={`${selectedSessionSummary.location} travel map`}>
          {showsAbove ? (
            // Not while the map is open: two drawings of a map on one page would share their SVG ids.
            isMapOpen ? mapLabel : <RpgMapThumbnail fallback={mapLabel} levelsUp={1} place={selectedSessionSummary.location}
              revision={revision} sessionId={liveSessionId} />
          ) : showsGrid ? (
            <RpgTacticalGrid compact heroName={heroName} leaving={leaving} mapInstanceId={shown.mapInstanceId} playerActorId={shown.playerActorId} sessionId={selectedSessionSummary.id.trim()} />
          ) : (
            // Not while the map is open: two drawings of a map on one page would share their SVG ids.
            isMapOpen ? mapLabel : <RpgMapThumbnail fallback={mapLabel} journey={journey} place={selectedSessionSummary.location}
              revision={shownRevision} sessionId={selectedSessionSummary.id.trim()} />
          )}
          {!showsGrid ? <span className="rpg-map-pin" aria-hidden="true" /> : null}
        </div>
      </section>
      {canOpenLiveMap ? (
        <RpgMapDialog
          heroName={heroName}
          locationLabel={selectedSessionSummary.location}
          mapId={activeMapId}
          mapInstanceId={mapInstanceId}
          playerActorId={playerActorId}
          onClose={() => setIsMapOpen(false)}
          open={isMapOpen}
          sessionId={selectedSessionSummary.id}
        />
      ) : null}
    </>
  );
}

