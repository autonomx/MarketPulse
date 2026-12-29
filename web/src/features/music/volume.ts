import { useSyncExternalStore } from 'react';

const STORED_AS = 'omnix.music.volume';
const listeners = new Set<() => void>();
let now: number | undefined;

/** How loud songs are played, from 0 to 1: the same for every song, and kept in the browser. */
export function volume(): number {
  if (now === undefined) {
    let stored: string | null = null;
    try { stored = localStorage.getItem(STORED_AS); } catch { /* No storage: full volume. */ }
    const value = stored === null ? 1 : Number(stored);
    now = value >= 0 && value <= 1 ? value : 1;
  }
  return now;
}

export function setVolume(value: number): void {
  now = Math.min(1, Math.max(0, value));
  try { localStorage.setItem(STORED_AS, String(now)); } catch { /* It lasts as long as the page. */ }
  listeners.forEach((tell) => tell());
}

function listen(tell: () => void): () => void {
  listeners.add(tell);
  return () => { listeners.delete(tell); };
}

export const useVolume = (): number => useSyncExternalStore(listen, volume, volume);
