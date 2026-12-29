/** *Music* (docs/rpg/design/music.md, 1): on or off, and how loud. Kept on this device, held at once; no turn is taken. */
import { useSyncExternalStore } from 'react';

const ON_KEY = 'omnix:rpg:music';
const LOUDNESS_KEY = 'omnix:rpg:music-loudness';

export type RpgMusicLoudness = 'quiet' | 'medium' | 'loud';

/** How loud each is, of full loudness (Q-1112: a third until the player says otherwise). */
export const LOUDNESS: Record<RpgMusicLoudness, number> = { quiet: 0.15, medium: 0.33, loud: 0.7 };

export interface RpgMusicSettings {
  on: boolean;
  loudness: RpgMusicLoudness;
}

// What was chosen on this page: where storage fails (a private window) it lasts the page.
let chosen: Record<string, string> = {};
let current: RpgMusicSettings | null = null;
const listeners = new Set<() => void>();

function read(key: string): string | null {
  if (key in chosen) return chosen[key];
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function rpgMusicSettings(): RpgMusicSettings {
  if (!current) {
    const loudness = read(LOUDNESS_KEY);
    current = { on: read(ON_KEY) !== 'off', loudness: loudness === 'quiet' || loudness === 'loud' ? loudness : 'medium' };
  }
  return current;
}

function keep(key: string, value: string): void {
  chosen[key] = value;
  current = null;
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // a private window: the setting lasts the page
  }
  for (const listener of listeners) listener();
}

export function setRpgMusicOn(on: boolean): void {
  keep(ON_KEY, on ? 'on' : 'off');
}

export function setRpgMusicLoudness(loudness: RpgMusicLoudness): void {
  keep(LOUDNESS_KEY, loudness);
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useRpgMusicSettings(): RpgMusicSettings {
  return useSyncExternalStore(subscribe, rpgMusicSettings, rpgMusicSettings);
}

export function resetRpgMusicSettingsForTests(): void {
  chosen = {};
  current = null;
  listeners.clear();
}
