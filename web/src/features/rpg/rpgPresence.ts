/**
 * Whether anyone is at the play screen: what keeps chatter (npc-chatter.md, 2) from talking, and paying for calls, to
 * an empty chair. Any key, pointer, scroll or touch counts; typing is a key that changes a field.
 */
import { useEffect, useState } from 'react';

export const IDLE_MS = 5 * 60_000;
export const TYPING_MS = 8000;

const ACTS = ['keydown', 'pointerdown', 'pointermove', 'wheel', 'scroll', 'touchstart'] as const;

export interface RpgPresence {
  hidden: boolean;
  idle: boolean;
  typing: boolean;
}

export function useRpgPresence(): RpgPresence {
  const [hidden, setHidden] = useState(() => document.visibilityState === 'hidden');
  const [idle, setIdle] = useState(false);
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    let acted = Date.now();
    let idling: ReturnType<typeof setTimeout>;
    let still: ReturnType<typeof setTimeout> | undefined;
    // One timer that looks again at what is left of the five minutes, not one a pointer move.
    const look = (ms: number) => {
      idling = setTimeout(() => {
        const left = acted + IDLE_MS - Date.now();
        if (left > 0) look(left);
        else setIdle(true);
      }, ms);
    };
    const act = () => {
      const was = acted;
      acted = Date.now();
      if (acted - was < IDLE_MS) return;
      setIdle(false);
      clearTimeout(idling);
      look(IDLE_MS);
    };
    const type = () => {
      setTyping(true);
      clearTimeout(still);
      still = setTimeout(() => setTyping(false), TYPING_MS);
    };
    const seen = () => setHidden(document.visibilityState === 'hidden');
    look(IDLE_MS);
    for (const name of ACTS) window.addEventListener(name, act, { capture: true, passive: true });
    document.addEventListener('input', type, { capture: true, passive: true });
    document.addEventListener('visibilitychange', seen);
    return () => {
      clearTimeout(idling);
      clearTimeout(still);
      for (const name of ACTS) window.removeEventListener(name, act, { capture: true });
      document.removeEventListener('input', type, { capture: true });
      document.removeEventListener('visibilitychange', seen);
    };
  }, []);
  return { hidden, idle, typing };
}
