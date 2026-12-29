/** Whether the player is listening to a song of the journal's, so that the scene's music gives way to it. */
import { useSyncExternalStore } from 'react';

/** The songs whose players are playing: two can for a moment, when one is started over the other. */
const heard = new Set<string>();
const listeners = new Set<() => void>();

export function setListening(songId: string, now: boolean): void {
  if (heard.has(songId) === now) return;
  if (now) heard.add(songId);
  else heard.delete(songId);
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useListening(): boolean {
  return useSyncExternalStore(subscribe, () => heard.size > 0, () => false);
}
