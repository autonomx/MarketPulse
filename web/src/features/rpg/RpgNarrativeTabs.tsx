import { lazy, Suspense, useMemo, useRef, useState } from 'react';
import { VirtualList } from '../../design/VirtualList';
import { RpgBrokerCards, type RpgBrokerCard } from './RpgBrokerCards';
import { RpgQuestLog, type RpgQuestActionHandler } from './RpgQuestLog';
import { RpgStoryCards, type RpgStoryCard } from './RpgStoryCards';
import { RpgLifeStoryCards, type RpgLifeStoryCard } from './RpgLifeStoryCards';
import { RpgOldStories, type RpgOldStory } from './RpgOldStories';
import { RpgPapers, type RpgPaper } from './RpgReading';
import { RpgUndertakingCards, type RpgUndertakingCard } from './RpgUndertakingCards';
import type { RpgBestiaryEntry } from './rpgBestiary';
import { RpgOverheard } from './RpgAroundYou';
import { CreaturePortrait, useBestiaryPortraits } from './rpgBestiaryPortraits';
import { RpgLinkedText } from './rpgLoreLinks';
import type { RpgJournalDetailPreview, RpgJournalEntryPreview, RpgQuestPreview } from './rpgUiTypes';
import { emptyWorldChanges, type RpgWorldChangesPreview } from './rpgWorldChanges';

// The Chronicle and the songs made of its deeds are downloaded when its tab is opened.
const RpgChronicle = lazy(async () => ({ default: (await import('./RpgChronicle')).RpgChronicle }));

export type RpgNarrativeTab = 'journal' | 'quests' | 'changes' | 'history' | 'overheard' | 'chronicle' | 'bestiary' | 'old-stories' | 'papers';
type RpgHistoryFilter = 'all' | 'said' | 'did';

interface RpgNarrativeTabsProps {
  /** Each kind of creature the hero has met, as they know it (enemies.md, 13b). */
  bestiary?: RpgBestiaryEntry[];
  initialTab?: RpgNarrativeTab;
  journalEntries: RpgJournalEntryPreview[];
  logEntries: RpgJournalEntryPreview[];
  journalDetail: RpgJournalDetailPreview;
  onQuestAction?: RpgQuestActionHandler;
  /** After a story thread's choice was taken (a turn). */
  onStoryChanged?: () => void;
  quests?: RpgQuestPreview[];
  /** The brokers of paid work the hero knows (guilds-and-fixers.md, 17), shown above the quests; their requests are
   * turns played as the quest log's actions are. */
  brokers?: RpgBrokerCard[];
  /** The story threads the hero knows of (main-story.md, 4), shown above the quests. */
  stories?: RpgStoryCard[];
  /** What the world's people are up to, as far as the hero knows (undertakings.md, 12): beside the quests, not quests. */
  undertakings?: RpgUndertakingCard[];
  /** The stories of people's lives the hero follows, has put aside or saw the end of (life-stories.md, 2). */
  lifeStories?: RpgLifeStoryCard[];
  /** What the hero has read, word for word (finds-and-old-stories.md, 9). */
  oldStories?: RpgOldStory[];
  papers?: RpgPaper[];
  recentEvents: string[];
  /** The campaign played: its quests' stories (director-quests.md; the player writes them in the Game Master panel). */
  sessionId?: string;
  worldChanges?: RpgWorldChangesPreview;
}

const tabs: Array<{ id: RpgNarrativeTab; label: string }> = [
  { id: 'journal', label: 'Journal' },
  { id: 'quests', label: 'Quests' },
  { id: 'changes', label: 'Changes' },
  { id: 'history', label: 'History' },
  { id: 'overheard', label: 'Overheard' },
  { id: 'chronicle', label: 'Chronicle' },
  { id: 'bestiary', label: 'Bestiary' },
  { id: 'old-stories', label: 'Old stories' },
  { id: 'papers', label: 'Papers' },
];

const historyFilters: Array<{ id: RpgHistoryFilter; label: string }> = [
  { id: 'all', label: 'Everything' },
  { id: 'said', label: 'What was said' },
  { id: 'did', label: 'What you did' },
];

const emptyHistoryRow: RpgJournalEntryPreview = {
  time: 'History',
  title: 'Nothing yet',
  detail: 'What happens is kept here.',
};

const emptyDialogueRow: RpgJournalEntryPreview = {
  time: 'Dialogue',
  title: 'No conversations yet',
  detail: 'What people say to you is kept here.',
};

const emptyTurnRow: RpgJournalEntryPreview = {
  time: 'Turn history',
  title: 'Nothing done yet',
  detail: 'What you do is kept here, turn by turn.',
};

export function RpgNarrativeTabs({
  bestiary = [], brokers = [], initialTab = 'journal', journalEntries, lifeStories = [], logEntries, journalDetail, oldStories = [], onQuestAction, onStoryChanged, papers = [], quests = [],
  recentEvents, sessionId, stories = [], undertakings = [], worldChanges = emptyWorldChanges,
}: RpgNarrativeTabsProps) {
  const [activeTab, setActiveTab] = useState<RpgNarrativeTab>(initialTab);
  // The day being read, by its name: the page reads the campaign again and again, and today's time moves with each turn,
  // but the day the player opened stays open. None chosen: the newest.
  const [selectedDay, setSelectedDay] = useState<string | null>(null);

  return (
    <section className="rpg-card rpg-journal-card">
      <div className="rpg-tabs rpg-tabs-many" role="tablist" aria-label="Journal">
        {tabs.map((tab) => (
          <button
            aria-controls={`rpg-${tab.id}-panel`}
            aria-selected={activeTab === tab.id}
            className={activeTab === tab.id ? 'active' : undefined}
            id={`rpg-${tab.id}-tab`}
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            role="tab"
            type="button"
          >
            {tab.label}
          </button>
        ))}
      </div>
      {activeTab === 'journal' ? (
        <JournalPanel
          journalDetail={journalDetail}
          journalEntries={journalEntries}
          onSelectDay={setSelectedDay}
          selectedDay={selectedDay}
        />
      ) : null}
      {activeTab === 'quests' ? (
        <>
          <RpgStoryCards cards={stories} onChanged={onStoryChanged} sessionId={sessionId} />
          <RpgBrokerCards cards={brokers} onRequest={onQuestAction} />
          {stories.length || brokers.length || undertakings.length || lifeStories.length ? <h4 className="rpg-quest-section">Quests</h4> : null}
          <RpgQuestLog onChanged={onStoryChanged} onQuestAction={onQuestAction} quests={quests} sessionId={sessionId} />
          <RpgLifeStoryCards cards={lifeStories} onChanged={onStoryChanged} sessionId={sessionId} />
          <RpgUndertakingCards cards={undertakings} onChanged={onStoryChanged} sessionId={sessionId} />
        </>
      ) : null}
      {activeTab === 'changes' ? <WorldChangesPanel worldChanges={worldChanges} /> : null}
      {activeTab === 'history' ? <HistoryPanel logEntries={logEntries} recentEvents={recentEvents} /> : null}
      {activeTab === 'overheard' ? <RpgOverheard sessionId={sessionId} /> : null}
      {activeTab === 'chronicle' ? <Suspense fallback={null}><RpgChronicle sessionId={sessionId} /></Suspense> : null}
      {activeTab === 'bestiary' ? <BestiaryPanel entries={bestiary} sessionId={sessionId} /> : null}
      {activeTab === 'old-stories' ? (
        <div aria-labelledby="rpg-old-stories-tab" id="rpg-old-stories-panel" role="tabpanel"><RpgOldStories stories={oldStories} /></div>
      ) : null}
      {activeTab === 'papers' ? (
        <div aria-labelledby="rpg-papers-tab" id="rpg-papers-panel" role="tabpanel"><RpgPapers papers={papers} /></div>
      ) : null}
    </section>
  );
}

const rankWords: Record<string, string> = {
  young: 'young', normal: 'grown', elder: 'elder', alpha: 'alpha', champion: 'a champion', boss: 'a boss',
};

function BestiaryPanel({ entries, sessionId }: { entries: RpgBestiaryEntry[]; sessionId?: string }) {
  // Asked again when a creature is met for the first time or again: a designed one's portrait is claimed on asking.
  const metKey = entries.map((entry) => `${entry.id}:${entry.met}`).join('|');
  const portraits = useBestiaryPortraits(sessionId, metKey).data ?? {};
  return (
    <div aria-labelledby="rpg-bestiary-tab" className="rpg-bestiary" id="rpg-bestiary-panel" role="tabpanel">
      {entries.length === 0 ? (
        <p className="rpg-bestiary-empty">No creature met yet. What you meet and learn of them is kept here.</p>
      ) : (
        entries.map((entry) => (
          <article className="rpg-bestiary-entry" key={entry.id}>
            <header>
              <CreaturePortrait entry={entry} portrait={portraits[entry.id]} />
              <h3>{entry.name}</h3>
              {entry.kind ? <span className="rpg-bestiary-kind">{entry.kind}</span> : null}
            </header>
            <dl>
              <dt>Met</dt>
              <dd>
                {entry.met === 1 ? 'Once' : `${entry.met} times`}
                {entry.beaten ? `, beaten ${entry.beaten === 1 ? 'once' : `${entry.beaten} times`}` : ''}
              </dd>
              {entry.regions.length || entry.terrains.length ? (
                <>
                  <dt>Where</dt>
                  <dd>{[...entry.regions, ...entry.terrains].join(', ')}</dd>
                </>
              ) : null}
              {entry.grounds ? (
                <>
                  <dt>Through the year</dt>
                  <dd>{entry.grounds}</dd>
                </>
              ) : null}
              {entry.ranks.length ? (
                <>
                  <dt>Seen</dt>
                  <dd>{entry.ranks.map((rank) => rankWords[rank] ?? rank).join(', ')}</dd>
                </>
              ) : null}
              <dt>Weakness</dt>
              <dd>{entry.weakness || 'Not yet learned'}</dd>
              {entry.habit ? (
                <>
                  <dt>How it fights</dt>
                  <dd>{entry.habit}</dd>
                </>
              ) : null}
              {entry.resisted.length ? (
                <>
                  <dt>Resisted</dt>
                  <dd>{entry.resisted.join(', ')}</dd>
                </>
              ) : null}
              {entry.drops.length ? (
                <>
                  <dt>Left behind</dt>
                  <dd>{entry.drops.join(', ')}</dd>
                </>
              ) : null}
            </dl>
          </article>
        ))
      )}
    </div>
  );
}

/** An entry's day ("Day 2" of "Day 2 • 14:35"). */
function dayOf(entry: RpgJournalEntryPreview): string {
  return entry.time.split(' • ')[0];
}

function JournalPanel({
  journalEntries,
  journalDetail,
  onSelectDay,
  selectedDay,
}: Pick<RpgNarrativeTabsProps, 'journalEntries' | 'journalDetail'> & {
  onSelectDay: (day: string | null) => void;
  selectedDay: string | null;
}) {
  const safeSelectedIndex = Math.max(0, journalEntries.findIndex((entry) => dayOf(entry) === selectedDay));
  const select = (index: number) => onSelectDay(index === 0 ? null : dayOf(journalEntries[index]));
  const selectedEntry = journalEntries[safeSelectedIndex];
  const detailTitle = selectedEntry?.title ?? journalDetail.title;
  const detailText = selectedEntry?.detail ?? journalDetail.detail;
  // Where the hero is and the turn it is are the newest day's, not an earlier one's.
  const bullets = safeSelectedIndex === 0 ? journalDetail.bullets : [`When: ${selectedEntry.time}`];
  // One entry per in-game day: a long campaign's journal renders only the rows in view (WP-9.9).
  const listRef = useRef<HTMLDivElement>(null);
  const indexedEntries = useMemo(() => journalEntries.map((entry, index) => ({ entry, index })), [journalEntries]);

  return (
    <div aria-labelledby="rpg-journal-tab" className="rpg-journal-grid" id="rpg-journal-panel" role="tabpanel">
      <div className="rpg-journal-list" ref={listRef}>
        <VirtualList
          items={indexedEntries}
          getKey={({ entry, index }) => `${index}:${entry.time}:${entry.title}`}
          scrollRef={listRef}
          estimateSize={56}
          renderItem={({ entry, index }) => (
            <article
              aria-pressed={index === safeSelectedIndex}
              className={index === safeSelectedIndex ? 'active' : undefined}
              onClick={() => select(index)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  select(index);
                }
              }}
              role="button"
              tabIndex={0}
            >
              <span aria-hidden="true" />
              <div>
                <strong>{entry.time}</strong>
                <p>{entry.title}</p>
              </div>
            </article>
          )}
        />
      </div>
      <article className="rpg-journal-detail">
        <h3>{detailTitle}</h3>
        <p>{detailText}</p>
        <ul>
          {bullets.map((bullet) => <li key={bullet}>{bullet}</li>)}
        </ul>
        {safeSelectedIndex === 0 && journalDetail.tags.length ? (
          <div className="rpg-chip-row">
            {journalDetail.tags.map((tag) => <span key={tag}>{tag}</span>)}
          </div>
        ) : null}
      </article>
    </div>
  );
}

/** What the hero's decisions changed, as the world's author tells it, where the hero stands with each group, and the
 * word they have heard of what people are about. */
function WorldChangesPanel({ worldChanges }: { worldChanges: RpgWorldChangesPreview }) {
  return (
    <div aria-labelledby="rpg-changes-tab" className="rpg-journal-grid" id="rpg-changes-panel" role="tabpanel">
      <article className="rpg-journal-detail">
        <h3>What has changed</h3>
        {worldChanges.lines.length
          ? <ul>{worldChanges.lines.map((line) => <li key={line}><RpgLinkedText text={line} /></li>)}</ul>
          : <p>Nothing you have done has changed the world yet.</p>}
      </article>
      <article className="rpg-journal-detail">
        <h3>Standing</h3>
        {worldChanges.standing.length
          ? <ul>{worldChanges.standing.map((row) => <li key={row.groupId}><strong>{row.name}</strong>: {row.band}</li>)}</ul>
          : <p>No group has taken notice of you yet.</p>}
      </article>
      {worldChanges.word.length ? (
        <article className="rpg-journal-detail">
          <h3>Word going about</h3>
          <ul>{worldChanges.word.map((line) => <li key={line}><RpgLinkedText text={line} /></li>)}</ul>
        </article>
      ) : null}
    </div>
  );
}

/** One history in place of three logs: all of it, what people said, or what the hero did. */
function HistoryPanel({ logEntries, recentEvents }: { logEntries: RpgJournalEntryPreview[]; recentEvents: string[] }) {
  const [filter, setFilter] = useState<RpgHistoryFilter>('all');
  const rows = useMemo(() => {
    if (filter === 'said') return buildDialogueRows(logEntries, recentEvents);
    if (filter === 'did') return buildTurnRows(logEntries);
    return buildAllRows(logEntries, recentEvents);
  }, [filter, logEntries, recentEvents]);
  return (
    <div aria-labelledby="rpg-history-tab" className="rpg-history" id="rpg-history-panel" role="tabpanel">
      <div role="group" aria-label="Show" className="rpg-history-filters">
        {historyFilters.map((row) => (
          <button aria-pressed={filter === row.id} key={row.id} onClick={() => setFilter(row.id)} type="button">{row.label}</button>
        ))}
      </div>
      <ul className="rpg-history-list">
        {rows.map((row, index) => (
          <li key={`${index}:${row.time}:${row.detail}`}>
            <small>{row.time}</small>
            <strong>{row.title}</strong>
            {row.detail !== row.title ? <span>{row.detail}</span> : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

function buildAllRows(logEntries: RpgJournalEntryPreview[], recentEvents: string[]): RpgJournalEntryPreview[] {
  const told = new Set(logEntries.map((entry) => entry.detail));
  const events = recentEvents.filter((event) => !told.has(event))
    .map((event, index) => ({ time: `Event ${index + 1}`, title: speakerFromEvent(event) ?? 'Narration', detail: event }));
  const rows = [...logEntries, ...events];
  return rows.length ? rows : [emptyHistoryRow];
}

function buildDialogueRows(journalEntries: RpgJournalEntryPreview[], recentEvents: string[]): RpgJournalEntryPreview[] {
  const dialogueLikeEntries = journalEntries.filter((entry) => isDialogueEntry(entry));
  if (dialogueLikeEntries.length) return dialogueLikeEntries;
  const dialogueLikeEvents = recentEvents
    .map((event, index) => ({ time: `Event ${index + 1}`, title: speakerFromEvent(event) ?? 'Narration', detail: event }))
    .filter((entry) => isDialogueEntry(entry));
  return dialogueLikeEvents.length ? dialogueLikeEvents.slice(0, 6) : [emptyDialogueRow];
}

function buildTurnRows(journalEntries: RpgJournalEntryPreview[]): RpgJournalEntryPreview[] {
  const turnLikeEntries = journalEntries.filter((entry) => isTurnHistoryEntry(entry));
  if (!turnLikeEntries.length) return [emptyTurnRow];
  return turnLikeEntries.slice(0, 6).map((entry, index) => ({
    time: entry.time || `Turn ${index + 1}`,
    title: normalizeTurnTitle(entry.title, index),
    detail: entry.detail,
  }));
}

function isDialogueEntry(entry: RpgJournalEntryPreview): boolean {
  return isDialogueLike(entry.title) || isDialogueLike(entry.detail);
}

function isDialogueLike(value: string): boolean {
  const normalized = value.toLowerCase();
  return normalized.includes('dialogue') || normalized.includes('message') || normalized.includes('replied') || normalized.includes('speaks') || normalized.includes('says') || value.includes(':');
}

function isTurnHistoryEntry(entry: RpgJournalEntryPreview): boolean {
  const normalized = `${entry.title} ${entry.detail}`.toLowerCase();
  return /\b(?:player message|player command|command|queued turn|completed turn|turn job|rpg\.turn|submitted command)\b/.test(normalized);
}

function normalizeTurnTitle(title: string, index: number): string {
  return title.trim() ? title : `Turn ${index + 1}`;
}

function speakerFromEvent(event: string): string | undefined {
  const [speaker] = event.split(':');
  return speaker && speaker !== event ? speaker.trim() : undefined;
}
