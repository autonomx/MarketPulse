/**
 * Chatter's clock (docs/rpg/design/npc-chatter.md, 2, 6 and 8): when the next conversation is asked for, and how one is
 * shown, a line at a time. It knows nothing of the screen: the hook (useRpgChatter.ts) tells it what is going on, and it
 * says what to show. The timers and the chance are passed in, so its tests don't wait.
 */
import type { RpgChatterAnswer, RpgChatterConversation, RpgChatterNow } from './api/rpgChatterClient';

/** Arriving somewhere: heard from within this long. */
export const ARRIVING_MS = 10_000;
/** A line stays at least this long, and a long one for as long as it takes to read. */
export const LINE_MS = 2500;
const READ_MS_A_LETTER = 55;
/** How often it asks, while a line is spoken, whether it may go on. */
export const SPOKEN_CHECK_MS = 2000;
const FAILED_MS = 20_000;
const MOST_FAILED_MS = 600_000;
/** Nothing will change by itself soon: a guest's hour is used up, or no model can be used. */
const LONG_MS = 300_000;

export interface RpgChatterSituation {
  sessionId: string;
  placeId: string;
  /** The newest turn: a new one starts the wait again. */
  moment: string;
  /** Between conversations; 0 while chatter is off. */
  everyMs: number;
  /** Something came first (a turn, its story, a fight, a call, a voice): what is being shown ends. */
  first: boolean;
  /** Nobody starts to talk just now, though a conversation already going on goes on. */
  waits: boolean;
  aloud: boolean;
}

export interface RpgChatterShown {
  conversation: RpgChatterConversation;
  /** How many of its lines have been shown: the last of them is the one on screen. */
  lines: number;
  /** Still going on; false once it ended or was cut short, with its last line left on screen. */
  live: boolean;
}

export type RpgSaid = 'played' | 'silent' | 'stopped';

type Timer = ReturnType<typeof setTimeout>;

export interface RpgChatterTimers {
  set: (run: () => void, ms: number) => Timer;
  clear: (timer: Timer) => void;
}

export interface RpgChatterPlayerOptions {
  make: (sessionId: string, signal: AbortSignal) => Promise<RpgChatterAnswer>;
  now: (sessionId: string, signal: AbortSignal) => Promise<RpgChatterNow>;
  /** Speaks a line in its speaker's voice; ``begun`` when it is first heard. Silent when no voice is ready. */
  say?: (sessionId: string, line: { speaker: string; text: string }, begun: () => void) => Promise<RpgSaid>;
  hush?: () => void;
  onChange: (shown: RpgChatterShown | null) => void;
  /** One was asked for, and is over: shown to its end, cut short, or none came (``reason``: the server's). */
  onOver?: (reason: string) => void;
  random?: () => number;
  timers?: RpgChatterTimers;
}

export interface RpgChatterPlayer {
  update: (next: RpgChatterSituation) => void;
  /** Something came first in another tab: end what is shown, and begin the wait again. */
  interrupt: () => void;
  close: () => void;
}

const NOWHERE: RpgChatterSituation = {
  sessionId: '', placeId: '', moment: '', everyMs: 0, first: false, waits: false, aloud: false,
};

export function lineMs(text: string): number {
  return Math.max(LINE_MS, text.length * READ_MS_A_LETTER);
}

const browserTimers: RpgChatterTimers = {
  set: (run, ms) => setTimeout(run, ms),
  clear: (timer) => clearTimeout(timer),
};

export function createRpgChatterPlayer(options: RpgChatterPlayerOptions): RpgChatterPlayer {
  const { make, now, say, hush, onChange, onOver, random = Math.random, timers = browserTimers } = options;
  let here = NOWHERE;
  let shown: RpgChatterShown | null = null;
  let waiting: Timer | null = null;  // the timer to the next conversation
  let running: AbortController | null = null;  // the one being asked for or shown
  let arrived = true;
  let alone = false;  // fewer than two can talk here: only a turn changes that
  let failures = 0;
  let atLeast = 0;  // what the server asked to wait

  const show = (next: RpgChatterShown | null) => {
    shown = next;
    onChange(next);
  };

  const stopWaiting = () => {
    if (waiting !== null) timers.clear(waiting);
    waiting = null;
  };

  /** End the one going on, if any: its line stays, its voice stops, the rest is dropped. */
  const cut = () => {
    const was = running;
    running = null;
    if (!was) return;
    was.abort();
    hush?.();
    if (shown?.live) show({ ...shown, live: false });
  };

  const wait = () => {
    if (waiting !== null || running || !here.sessionId || !here.everyMs || here.first || here.waits || alone) return;
    const varied = here.everyMs * (0.75 + random() * 0.5);
    const ms = Math.max(arrived ? Math.min(varied, ARRIVING_MS) : varied, atLeast);
    waiting = timers.set(() => {
      waiting = null;
      arrived = false;
      atLeast = 0;
      void converse();
    }, ms);
  };

  const restart = () => {
    stopWaiting();
    wait();
  };

  const pause = (ms: number, signal: AbortSignal) => new Promise<void>((resolve) => {
    const timer = timers.set(resolve, ms);
    signal.addEventListener('abort', () => {
      timers.clear(timer);
      resolve();
    }, { once: true });
  });

  const stands = async (conversation: RpgChatterConversation, signal: AbortSignal): Promise<boolean> => {
    try {
      const state = await now(here.sessionId, signal);
      return !state.held && state.revision === conversation.revision;
    } catch {
      return false;
    }
  };

  /** Speak one line, asking every two seconds whether it may go on. */
  const speak = async (conversation: RpgChatterConversation, index: number, run: AbortController): Promise<RpgSaid> => {
    const line = conversation.lines[index];
    let check: Timer | null = null;
    const ask = () => {
      check = timers.set(() => void stands(conversation, run.signal).then((ok) => {
        if (running !== run) return;
        if (ok) ask();
        else cut();
      }), SPOKEN_CHECK_MS);
    };
    ask();
    try {
      return await (say?.(here.sessionId, { speaker: line.npc_id, text: line.text }, () => {
        if (running === run) show({ conversation, lines: index + 1, live: true });
      }) ?? Promise.resolve<RpgSaid>('silent'));
    } finally {
      if (check !== null) timers.clear(check);
    }
  };

  const tell = async (conversation: RpgChatterConversation, run: AbortController) => {
    let voices = Boolean(say);
    for (let index = 0; index < conversation.lines.length; index += 1) {
      const ok = await stands(conversation, run.signal);
      if (running !== run) return;
      if (!ok) {
        cut();
        return;
      }
      if (voices && here.aloud) {
        const said = await speak(conversation, index, run);
        if (running !== run) return;
        if (said === 'played') continue;
        if (said === 'stopped') {  // something else is being heard
          cut();
          return;
        }
        voices = false;  // no voice is ready: the rest is only shown
      }
      show({ conversation, lines: index + 1, live: true });
      await pause(lineMs(conversation.lines[index].text), run.signal);
      if (running !== run) return;
    }
    if (shown) show({ ...shown, live: false });
  };

  const unanswered = (answer: RpgChatterAnswer) => {
    alone = answer.reason === 'no_one';
    atLeast = (answer.retry_after_seconds ?? 0) * 1000;
    if (['ceiling', 'no_model', 'cannot_stop'].includes(answer.reason)) atLeast = Math.max(atLeast, LONG_MS);
  };

  const converse = async () => {
    const run = new AbortController();
    running = run;
    let reason = '';
    try {
      const answer = await make(here.sessionId, run.signal);
      if (running !== run) return;
      reason = answer.reason;
      failures = 0;
      if (answer.conversation?.lines.length) await tell(answer.conversation, run);
      else unanswered(answer);
    } catch {  // the server can't be reached
      if (running !== run) return;
      atLeast = Math.min(MOST_FAILED_MS, FAILED_MS * 2 ** failures);
      failures += 1;
    } finally {
      if (running === run) running = null;
      onOver?.(reason);
      wait();
    }
  };

  return {
    update(next) {
      const was = here;
      here = next;
      const elsewhere = next.sessionId !== was.sessionId || next.placeId !== was.placeId;
      if (elsewhere) {
        cut();
        show(null);
        arrived = true;
        if (next.sessionId !== was.sessionId) [failures, atLeast] = [0, 0];
      }
      if (next.first || !next.everyMs) cut();
      const changed = elsewhere || next.moment !== was.moment;
      if (changed) alone = false;
      if (next.first || next.waits || !next.everyMs) stopWaiting();
      else if (changed || next.everyMs !== was.everyMs) restart();
      else wait();
    },
    interrupt() {
      cut();
      restart();
    },
    close() {
      stopWaiting();
      cut();
      here = NOWHERE;
    },
  };
}
