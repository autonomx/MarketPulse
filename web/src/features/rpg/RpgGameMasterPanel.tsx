import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent, KeyboardEvent } from 'react';
import { api } from './api/gateway';
import type { components } from './api/generated';
import { RpgDirectorPanel, useDirector } from './RpgDirectorPanel';
import { RpgGameMasterDirections, STANDING } from './RpgGameMasterDirections';
import './RpgGameMasterPanel.css';

type GameMasterEntry = components['schemas']['RpgGameMasterEntry'];
type GameMasterResponse = components['schemas']['RpgGameMasterResponse'];
type GameMasterDirection = components['schemas']['RpgGameMasterDirection'];

const DIRECTIONS_REFRESH_MS = 15_000;

const USUAL = 'usual';

const WISH_SAID: Record<string, (value: string) => string> = {
  pace: (value) => `a ${value} pace`,
  danger: (value) => `${value} danger`,
  tone: (value) => `a ${value} tone`,
  focus: () => 'more of them',
};

function wishSaid(kind: string, value: string): string {
  if (value === USUAL) return `the usual ${kind}`;
  return (WISH_SAID[kind] ?? (() => value))(value);
}

// How the player may steer the story (rules/direction.py WISHES): each kind's choices, "as usual" taking a wish back.
const DIRECTIONS: Array<{ kind: string; label: string; options: Array<{ value: string; label: string }> }> = [
  { kind: 'pace', label: 'Pace', options: [{ value: 'slower', label: 'Slower' }, { value: USUAL, label: 'As usual' }, { value: 'faster', label: 'Faster' }] },
  { kind: 'danger', label: 'Danger', options: [{ value: 'less', label: 'Safer' }, { value: USUAL, label: 'As usual' }, { value: 'more', label: 'Riskier' }] },
  { kind: 'tone', label: 'Tone', options: [
    { value: 'lighter', label: 'Lighter' }, { value: USUAL, label: 'As usual' }, { value: 'darker', label: 'Darker' }, { value: 'stranger', label: 'Stranger' },
  ] },
];

// The panel's tabs: steering the story, the player's own quests, and questions. The one last open is remembered.
export type GameMasterTab = 'direct' | 'quests' | 'ask';
const TABS: Array<{ id: GameMasterTab; label: string }> = [
  { id: 'direct', label: 'Direct' },
  { id: 'quests', label: 'Your quests' },
  { id: 'ask', label: 'Ask' },
];
const TAB_KEY = 'omnix:rpg:game-master-tab';

function rememberedTab(): GameMasterTab {
  try {
    const kept = window.localStorage.getItem(TAB_KEY);
    return TABS.some((tab) => tab.id === kept) ? kept as GameMasterTab : 'direct';
  } catch {
    return 'direct';
  }
}

interface RpgGameMasterPanelProps {
  /** The tab to open on (the composer's "?" opens Ask); unnamed, the one the player last chose. */
  initialTab?: GameMasterTab;
  /** After a wish was noted (a turn): the story as it left it. */
  onApplied?: () => void;
  /** The campaign being played. */
  sessionId: string;
}

/**
 * The game master (evolution roadmap EV-0), as at a table: ask it about the campaign, tell it how you want the story to
 * go, and write your own quests (director-quests.md). A question changes nothing, and an answer that would tell a
 * secret is withheld; a wish, the game master's offer or your own choice, is noted as a turn that takes no time. Each
 * is a tab: Direct (wishes and directions), Your quests, and Ask.
 */
export function RpgGameMasterPanel({ initialTab, onApplied, sessionId }: RpgGameMasterPanelProps) {
  const [entries, setEntries] = useState<GameMasterEntry[]>([]);
  const [wishes, setWishes] = useState<Record<string, string>>({});
  const [directions, setDirections] = useState<GameMasterDirection[]>([]);
  const [noting, setNoting] = useState('');
  const [question, setQuestion] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [noted, setNoted] = useState('');
  const [tab, setTab] = useState<GameMasterTab>(() => initialTab ?? rememberedTab());
  const questionBox = useRef<HTMLInputElement>(null);
  // Opened to ask, the panel is ready for the question.
  useEffect(() => {
    if (initialTab === 'ask') questionBox.current?.focus();
  }, [initialTab]);
  const director = useDirector(sessionId || undefined);
  const draftsOpen = (director.data?.drafts ?? []).filter((draft) => draft.status !== 'accepted').length;
  const directionsStanding = directions.filter((direction) => STANDING.has(direction.status)).length;
  const counts: Record<GameMasterTab, number> = { direct: directionsStanding, quests: draftsOpen, ask: 0 };

  const choose = (next: GameMasterTab, focus = false) => {
    setTab(next);
    try {
      window.localStorage.setItem(TAB_KEY, next);
    } catch {
      // A private window keeps no choice; the panel opens on its first tab next time.
    }
    if (focus) document.getElementById(`rpg-gm-tab-${next}`)?.focus();
  };

  // Arrow keys move between tabs, Home and End to the first and last (the WAI-ARIA tabs pattern).
  const onTabKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const at = TABS.findIndex((entry) => entry.id === tab);
    const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: TABS.length - 1 }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    choose(TABS[(to + TABS.length) % TABS.length].id, true);
  };

  const load = useCallback((isActive: () => boolean = () => true) => {
    if (!sessionId) return;
    void api.GET('/api/rpg/sessions/{session_id}/game-master', { params: { path: { session_id: sessionId } } })
      .then(({ data }) => {
        if (!isActive()) return;
        const response = data as GameMasterResponse | undefined;
        setEntries((response?.entries ?? []) as GameMasterEntry[]);
        setWishes(response?.wishes ?? {});
        setDirections((response?.directions ?? []) as GameMasterDirection[]);
      })
      .catch(() => undefined);
  }, [sessionId]);

  useEffect(() => {
    let active = true;
    load(() => active);
    return () => { active = false; };
  }, [load]);

  // A direction waiting is answered by a turn played while the panel stays open: look again now and then. Only the
  // directions and wishes are read again (an answer asked meanwhile is not overwritten by an older log), and each
  // look, answered or failed, arms the next.
  const waiting = directions.some((direction) => direction.status === 'waiting');
  const [looks, setLooks] = useState(0);
  useEffect(() => {
    if (!waiting || !sessionId) return undefined;
    let active = true;
    const timer = window.setTimeout(() => {
      void api.GET('/api/rpg/sessions/{session_id}/game-master', { params: { path: { session_id: sessionId } } })
        .then(({ data }) => {
          if (!active || !data) return;
          const response = data as GameMasterResponse;
          setWishes(response.wishes ?? {});
          setDirections((response.directions ?? []) as GameMasterDirection[]);
        })
        .catch(() => undefined)
        .finally(() => { if (active) setLooks((count) => count + 1); });
    }, DIRECTIONS_REFRESH_MS);
    return () => { active = false; window.clearTimeout(timer); };
  }, [looks, sessionId, waiting]);

  const ask = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const asked = question.trim();
    if (!asked || !sessionId) return;
    setPending(true);
    setError('');
    try {
      const { data, error: failed } = await api.POST('/api/rpg/sessions/{session_id}/game-master', {
        params: { path: { session_id: sessionId } },
        body: { question: asked },
      });
      const entry = (data as GameMasterResponse | undefined)?.entry;
      if (failed || !entry) {
        setError('The game master could not answer just now.');
        return;
      }
      setEntries((rows) => [entry as GameMasterEntry, ...rows]);
      setQuestion('');
    } finally {
      setPending(false);
    }
  };

  const confirmWish = async (wish: { kind: string; value: string }) => {
    if (!sessionId || noting || (wishes[wish.kind] ?? USUAL) === wish.value) return;
    const said = wishSaid(wish.kind, wish.value);
    setNoting(wish.kind);
    try {
      const { error: failed } = await api.POST('/api/rpg/sessions/{session_id}/turn', {
        params: { path: { session_id: sessionId } },
        body: { command: `Note: ${said}.`, preference: wish },
      });
      setNoted(failed ? 'The wish could not be noted.' : `Noted: ${said}.`);
      if (!failed) {
        setWishes((held) => {
          const next = { ...held, [wish.kind]: wish.value };
          if (wish.value === USUAL) delete next[wish.kind];
          return next;
        });
        onApplied?.();
      }
    } finally {
      setNoting('');
    }
  };

  if (!sessionId) {
    return <p className="rpg-gm-empty">Start a campaign to talk to its game master.</p>;
  }
  // Every tab stays mounted (hidden when not shown), so a question half typed or a quest form left open survives a
  // look at another tab.
  const panelProps = (id: GameMasterTab) => ({
    'aria-labelledby': `rpg-gm-tab-${id}`,
    className: 'rpg-gm-tabpanel',
    hidden: tab !== id,
    id: `rpg-gm-panel-${id}`,
    role: 'tabpanel',
  });
  return (
    <div className="rpg-gm-panel">
      <div aria-label="Game master" className="rpg-tabs rpg-gm-tabs" onKeyDown={onTabKey} role="tablist">
        {TABS.map((entry) => (
          <button
            aria-controls={`rpg-gm-panel-${entry.id}`}
            aria-selected={tab === entry.id}
            className={tab === entry.id ? 'active' : undefined}
            id={`rpg-gm-tab-${entry.id}`}
            key={entry.id}
            onClick={() => choose(entry.id)}
            role="tab"
            tabIndex={tab === entry.id ? 0 : -1}
            type="button"
          >
            {entry.label}
            {counts[entry.id] ? <span aria-hidden="true" className="rpg-gm-tab-count">{counts[entry.id]}</span> : null}
          </button>
        ))}
      </div>
      {noted ? <p className="rpg-gm-noted" role="status">{noted}</p> : null}

      <div {...panelProps('direct')}>
        <p className="rpg-gm-hint">Steer the story. Each choice is noted as a turn that takes no time.</p>
        <section aria-label="How the story feels" className="rpg-gm-card rpg-gm-direct">
          {DIRECTIONS.map((direction) => {
            const current = wishes[direction.kind] ?? USUAL;
            return (
              <div className="rpg-gm-direct-row" key={direction.kind}>
                <span id={`rpg-gm-wish-${direction.kind}`}>{direction.label}</span>
                <div aria-labelledby={`rpg-gm-wish-${direction.kind}`} className="rpg-gm-segmented" role="group">
                  {direction.options.map((option) => (
                    <button
                      aria-pressed={current === option.value}
                      disabled={Boolean(noting)}
                      key={option.value}
                      onClick={() => void confirmWish({ kind: direction.kind, value: option.value })}
                      type="button"
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </section>
        <RpgGameMasterDirections
          directions={directions}
          onChanged={() => { load(); onApplied?.(); }}
          sessionId={sessionId}
        />
      </div>

      <div {...panelProps('quests')}>
        <p className="rpg-gm-hint">
          Write a quest of your own. The game master writes it whole; you read it, ask for changes, and accept it.
        </p>
        <RpgDirectorPanel sessionId={sessionId} />
      </div>

      <div {...panelProps('ask')}>
        <p className="rpg-gm-hint">Ask about the campaign. A question changes nothing, and the game master keeps its secrets.</p>
        <form className="rpg-gm-ask" onSubmit={(event) => void ask(event)}>
          <label className="rpg-gm-visually-hidden" htmlFor="rpg-gm-question">Ask the game master</label>
          <div className="rpg-gm-ask-row">
            <input
              id="rpg-gm-question"
              ref={questionBox}
              maxLength={1000}
              onChange={(event) => setQuestion(event.target.value)}
              placeholder="What is going on here? What could I do next?"
              value={question}
            />
            <button disabled={pending || !question.trim()} type="submit">{pending ? 'Asking…' : 'Ask'}</button>
          </div>
        </form>
        {error ? <p className="rpg-gm-error" role="alert">{error}</p> : null}
        {entries.length ? (
          <ol className="rpg-gm-log" aria-label="Your questions to the game master">
            {entries.map((entry) => {
              const wish = entry.wish as { kind: string; value: string } | null | undefined;
              const held = wish ? (wishes[wish.kind] ?? USUAL) === wish.value : false;
              return (
                <li className="rpg-gm-card" key={entry.id}>
                  <p className="rpg-gm-question"><strong>You</strong> {entry.question}</p>
                  <p className={entry.withheld ? 'rpg-gm-answer rpg-gm-withheld' : 'rpg-gm-answer'}>
                    <strong>Game master</strong> {entry.answer}
                  </p>
                  {wish ? (
                    <button
                      className="rpg-gm-wish"
                      disabled={held || Boolean(noting)}
                      onClick={() => void confirmWish(wish)}
                      type="button"
                    >
                      {held ? `Noted: ${wishSaid(wish.kind, wish.value)}` : `Note: ${wishSaid(wish.kind, wish.value)}?`}
                    </button>
                  ) : null}
                </li>
              );
            })}
          </ol>
        ) : (
          <p className="rpg-gm-empty">No questions yet.</p>
        )}
      </div>
    </div>
  );
}
