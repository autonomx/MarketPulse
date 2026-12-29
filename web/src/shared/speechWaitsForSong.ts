/**
 * A reply that can't be spoken because a song is being made (the Music Studio's plan, section 7): the page that asked
 * for the speech reports the refusal here, with a way to ask again. `VoiceSongNotice` (features/voice) shows it.
 */
import { useSyncExternalStore } from 'react';

/** What the gateway answers, or sends on the socket, while a song has the graphics card. */
export const MUSIC_HAS_GPU = 'music_has_gpu';
/** The same answer's HTTP status. */
export const SONG_IN_THE_WAY_STATUS = 423;

export type RefusedSpeech = { speakAgain: () => void };

let refused: RefusedSpeech | null = null;
const listeners = new Set<() => void>();

function set(next: RefusedSpeech | null): void {
  refused = next;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Speech was refused for a song. `speakAgain` runs if the listener stops the song. */
export function speechWaitsForSong(speakAgain: () => void): void {
  set({ speakAgain });
}

/** Whoever asked for the speech asked for something else, or the voice is back. */
export function forgetSpeechWaitingForSong(): void {
  if (refused) set(null);
}

export function useRefusedSpeech(): RefusedSpeech | null {
  return useSyncExternalStore(subscribe, () => refused, () => null);
}
