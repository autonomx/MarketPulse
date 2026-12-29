import { useMemo, useState, type ReactNode } from 'react';
import { WholeStory } from './RpgDirectorDrafts';
import { useDirector } from './RpgDirectorPanel';
import { RpgQuestQuestions } from './RpgQuestQuestions';
import type { RpgQuestPreview } from './rpgUiTypes';
import './RpgQuestLog.css';

type RpgQuestFilter = 'all' | 'active' | 'inactive' | 'available' | 'ended' | 'archived';
type RpgQuestAction = 'inactive' | 'active' | 'abandon' | 'archive' | 'restore' | 'decline';
type RpgQuestTone = 'active' | 'waiting' | 'offer' | 'muted' | 'done' | 'failed';
/** Sends a quest-log action as a turn: the words for the record and the card the server checks. */
export type RpgQuestActionHandler = (command: string, card: Record<string, unknown>) => void;

const questFilters: Array<{ id: RpgQuestFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'active', label: 'Under way' },
  { id: 'inactive', label: 'Set aside' },
  { id: 'available', label: 'On offer' },
  { id: 'ended', label: 'Ended' },
  { id: 'archived', label: 'Archived' },
];

const endedStatuses = new Set(['completed', 'complete', 'failed', 'abandoned', 'expired']);

/** How each state reads in the log, and its colour. */
const questStatuses: Record<string, { label: string; tone: RpgQuestTone; order: number }> = {
  active: { label: 'Under way', tone: 'active', order: 0 },
  awaiting_chapter: { label: 'Waiting for what comes next', tone: 'waiting', order: 1 },
  held: { label: 'Waiting for the one who gives it', tone: 'waiting', order: 1 },
  available: { label: 'On offer', tone: 'offer', order: 2 },
  inactive: { label: 'Set aside', tone: 'muted', order: 3 },
  completed: { label: 'Done', tone: 'done', order: 4 },
  complete: { label: 'Done', tone: 'done', order: 4 },
  failed: { label: 'Failed', tone: 'failed', order: 5 },
  abandoned: { label: 'Abandoned', tone: 'failed', order: 5 },
  expired: { label: 'Expired', tone: 'muted', order: 5 },
};

function statusOf(quest: RpgQuestPreview): { label: string; tone: RpgQuestTone; order: number } {
  const status = quest.status ?? '';
  const known = questStatuses[status];
  if (known) return known;
  const label = status.replace(/[_-]+/g, ' ').trim();
  return { label: label ? label.charAt(0).toUpperCase() + label.slice(1) : '', tone: 'muted', order: 6 };
}

function questMatchesFilter(quest: RpgQuestPreview, filter: RpgQuestFilter): boolean {
  const status = quest.status ?? '';
  if (filter === 'archived') return Boolean(quest.archived);
  if (quest.archived) return false;
  if (filter === 'all') return true;
  if (filter === 'ended') return endedStatuses.has(status);
  if (filter === 'active') return status === 'active' || status === 'awaiting_chapter';
  return status === filter;
}

function questMatchesSearch(quest: RpgQuestPreview, search: string): boolean {
  const needle = search.trim().toLowerCase();
  if (!needle) return true;
  return [quest.title, quest.detail, quest.giver ?? '', ...(quest.places ?? []),
    ...(quest.questions ?? []).flatMap((row) => [row.question, row.answer ?? '', ...row.clues.map((clue) => clue.line)])]
    .some((text) => text.toLowerCase().includes(needle));
}

/** What the log lets the player do with a quest in this state (dynamic-quests.md, 7). */
function questActions(quest: RpgQuestPreview): Array<{ action: RpgQuestAction; label: string }> {
  const status = quest.status ?? '';
  // One that was finished and gone back to can be left again, and has nothing to give up (deep-quests.md, 2).
  const giveUp: Array<{ action: RpgQuestAction; label: string }> = quest.finished ? [] : [{ action: 'abandon', label: 'Abandon' }];
  if (quest.archived) return [{ action: 'restore', label: 'Bring back' }];
  if (status === 'active') return [{ action: 'inactive', label: 'Set aside' }, ...giveUp];
  if (status === 'inactive') return [{ action: 'active', label: 'Take up again' }, ...giveUp];
  if (status === 'awaiting_chapter') return [{ action: 'abandon', label: 'Abandon' }];
  if (status === 'available' && quest.story) return [{ action: 'decline', label: 'Decline' }];
  if (endedStatuses.has(status)) return [{ action: 'archive', label: 'Archive' }];
  return [];
}

const questActionCommands: Record<RpgQuestAction, string> = {
  inactive: 'I set aside the quest',
  active: 'I take up the quest again',
  abandon: 'I abandon the quest',
  archive: 'I archive the quest',
  restore: 'I bring back the quest',
  decline: 'I decline the quest',
};

const dangerous = new Set<RpgQuestAction>(['abandon', 'decline']);

/** The hero's quests: searchable, filtered by where each stands, and managed from the log. Search also finds
 * archived quests; the plain views leave them out. Quests under way come first. */
export function RpgQuestLog({ onChanged, onQuestAction, quests, sessionId }: {
  onChanged?: () => void; onQuestAction?: RpgQuestActionHandler; quests: RpgQuestPreview[]; sessionId?: string;
}) {
  const stories = useDirector(sessionId).data?.stories ?? {};
  const [filter, setFilter] = useState<RpgQuestFilter>('all');
  const [search, setSearch] = useState('');
  const [confirming, setConfirming] = useState<{ id: string; action: RpgQuestAction } | null>(null);
  const counts = useMemo(() => Object.fromEntries(questFilters.map((row) => (
    [row.id, quests.filter((quest) => questMatchesFilter(quest, row.id)).length]))) as Record<RpgQuestFilter, number>,
  [quests]);
  const shown = useMemo(() => quests
    .map((quest, index) => ({ quest, index }))
    .filter(({ quest }) => (search.trim()
      ? questMatchesSearch(quest, search) && (filter === 'all' || questMatchesFilter(quest, filter))
      : questMatchesFilter(quest, filter)))
    .sort((left, right) => statusOf(left.quest).order - statusOf(right.quest).order || left.index - right.index)
    .map(({ quest }) => quest), [filter, quests, search]);
  const act = (quest: RpgQuestPreview, action: RpgQuestAction) => {
    if (!quest.id || !onQuestAction) return;
    if (dangerous.has(action) && (confirming?.id !== quest.id || confirming.action !== action)) {
      setConfirming({ id: quest.id, action });
      return;
    }
    setConfirming(null);
    onQuestAction(`${questActionCommands[action]} ${quest.title}.`,
      { family: 'quest', target_id: quest.id, slots: { quest_action: action } });
  };
  return (
    <div aria-labelledby="rpg-quests-tab" className="rpg-list-stack rpg-quest-log" id="rpg-quests-panel" role="tabpanel">
      {quests.length ? (
        <div className="rpg-quest-tools">
          <input aria-label="Search quests" className="rpg-quest-search" onChange={(event) => setSearch(event.target.value)}
            placeholder="Search quests, people and places" type="search" value={search} />
          <div role="group" aria-label="Show quests" className="rpg-history-filters rpg-quest-filters">
            {questFilters.map((row) => (
              <button aria-pressed={filter === row.id} key={row.id} onClick={() => setFilter(row.id)} type="button">
                {row.label}
                {counts[row.id] ? <span aria-hidden="true" className="rpg-quest-count">{counts[row.id]}</span> : null}
              </button>
            ))}
          </div>
        </div>
      ) : null}
      {shown.length ? shown.map((quest) => {
        const actions = onQuestAction && quest.id ? questActions(quest) : [];
        // A turn may have changed the quest since: a confirmation counts only while its action is still offered.
        const asking = confirming && confirming.id === quest.id && actions.some((row) => row.action === confirming.action)
          ? confirming.action : null;
        return (
          <QuestCard asking={asking} key={quest.id ?? quest.title} onAct={(action) => act(quest, action)}
            onKeep={() => setConfirming(null)} actions={actions} quest={quest}
            questions={quest.questions ? <RpgQuestQuestions onChanged={onChanged} quest={quest} sessionId={sessionId} /> : null}
            story={quest.id && stories[quest.id] ? <WholeStory story={stories[quest.id]} /> : null} />
        );
      }) : <p className="rpg-quest-empty">{quests.length ? 'No quests match.' : 'No quests yet.'}</p>}
    </div>
  );
}

function QuestCard({ actions, asking, onAct, onKeep, quest, questions, story }: {
  actions: Array<{ action: RpgQuestAction; label: string }>; asking: RpgQuestAction | null;
  onAct: (action: RpgQuestAction) => void; onKeep: () => void; quest: RpgQuestPreview; questions: ReactNode; story: ReactNode;
}) {
  const status = statusOf(quest);
  const ongoing = status.tone === 'active' || status.tone === 'waiting' || quest.status === 'inactive';
  return (
    <article className="rpg-quest-card" data-tone={status.tone}>
      <header className="rpg-quest-card-head">
        <h3>{quest.title}</h3>
        <div className="rpg-quest-badges">
          {status.label ? <span className="rpg-quest-status" data-tone={status.tone}>{status.label}</span> : null}
          {quest.archived ? <span className="rpg-quest-status" data-tone="muted">Archived</span> : null}
        </div>
      </header>
      {quest.giver || quest.places?.length ? (
        <p className="rpg-quest-meta">
          {quest.giver ? <span>From <strong>{quest.giver}</strong></span> : null}
          {quest.places?.length ? <span>{quest.places.join(' · ')}</span> : null}
        </p>
      ) : null}
      {questions ?? (quest.detail ? (
        <p className="rpg-quest-next">
          {ongoing ? <span className="rpg-quest-next-label">Next</span> : null}
          <span>{quest.detail}</span>
        </p>
      ) : null)}
      <QuestProgress quest={quest} />
      {quest.heldBy ? <p className="rpg-quest-held">{quest.heldBy}</p> : null}
      {quest.rewards?.length ? (
        <p className="rpg-quest-rewards"><span className="rpg-quest-next-label">Reward</span>{quest.rewards.join(', ')}</p>
      ) : null}
      {story}
      {asking === 'abandon' ? (
        <p className="rpg-quest-confirm" role="alert">
          {quest.giver ? `${quest.giver} will think less of you.` : 'If someone asked it of you, they will think less of you.'} Abandon it?
        </p>
      ) : null}
      {asking === 'decline' ? <p className="rpg-quest-confirm" role="alert">It will not be offered again. Decline it?</p> : null}
      {actions.length ? (
        <div className="rpg-quest-actions">
          {actions.map((row) => (
            <button className="rpg-quest-action" data-danger={dangerous.has(row.action) || undefined}
              data-confirming={row.action === asking || undefined} key={row.action} onClick={() => onAct(row.action)} type="button">
              {row.action === asking ? `Yes, ${row.action} it` : row.label}
            </button>
          ))}
          {asking ? <button className="rpg-quest-action" onClick={onKeep} type="button">Keep it</button> : null}
        </div>
      ) : null}
    </article>
  );
}

/** The step a quest is on, as a bar, and what has been done for it (folded away). The player rail's goals show it too. */
export function QuestProgress({ quest }: { quest: RpgQuestPreview }) {
  if (!quest.steps || quest.steps < 2) return null;
  const done = quest.done?.length ?? 0;
  const finished = done >= quest.steps;
  return (
    <div className="rpg-quest-progress">
      <div className="rpg-quest-progress-line">
        <span>{finished ? `All ${quest.steps} steps done` : `Step ${quest.step ?? 1} of ${quest.steps}`}</span>
        <div aria-label={`${quest.title}: ${done} of ${quest.steps} steps done`} aria-valuemax={quest.steps}
          aria-valuemin={0} aria-valuenow={done} className="rpg-quest-bar" role="progressbar">
          <span style={{ width: `${Math.round((done / quest.steps) * 100)}%` }} />
        </div>
      </div>
      {done ? (
        <details className="rpg-quest-done">
          <summary>Done so far</summary>
          <ol>{quest.done?.map((text, index) => <li key={`${index}:${text}`}>{text}</li>)}</ol>
        </details>
      ) : null}
    </div>
  );
}
