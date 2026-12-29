/**
 * How often the people near the hero chat, and how it is told (docs/rpg/design/npc-chatter.md, 9). Kept on this
 * device, as the table theme and the dice are (Q-667): it changes what is overheard in passing, never what happens.
 */
import { useSyncExternalStore } from 'react';

const EVERY_KEY = 'omnix:rpg:chatter-every';
const ALOUD_KEY = 'omnix:rpg:chatter-aloud';
const ANNOUNCE_KEY = 'omnix:rpg:chatter-announce';
const WHOLE_KEY = 'omnix:rpg:chatter-whole';

export type RpgChatterEvery = 'off' | '10' | '30' | '60' | '180';

export interface RpgChatterSettings {
  /** The player's choice, or null while they have made none: a minute then, and off for a guest (Q-676). */
  every: RpgChatterEvery | null;
  aloud: boolean;
  announce: boolean;
  /** The card shows all that was said so far, not the latest line alone. */
  whole: boolean;
}

/** The choices, and about how many model calls an hour each makes for a player who never stops. */
export const CHATTER_CHOICES: readonly { value: RpgChatterEvery; label: string; perHour: number }[] = [
  { value: 'off', label: 'Off', perHour: 0 },
  { value: '10', label: '10 seconds', perHour: 160 },
  { value: '30', label: '30 seconds', perHour: 85 },
  { value: '60', label: '1 minute', perHour: 50 },
  { value: '180', label: '3 minutes', perHour: 20 },
];

// What was chosen on this page, kept here too: where storage fails (a private window) it lasts the page.
let chosen: Partial<Record<string, string>> = {};
let current: RpgChatterSettings | null = null;
const listeners = new Set<() => void>();

function stored(key: string): string | null {
  if (chosen[key] !== undefined) return chosen[key] ?? null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function rpgChatterSettings(): RpgChatterSettings {
  if (!current) {
    const every = stored(EVERY_KEY);
    current = {
      every: CHATTER_CHOICES.find((choice) => choice.value === every)?.value ?? null,
      aloud: stored(ALOUD_KEY) === 'on',
      announce: stored(ANNOUNCE_KEY) === 'on',
      whole: stored(WHOLE_KEY) === 'on',
    };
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

export function setRpgChatterEvery(every: RpgChatterEvery): void {
  keep(EVERY_KEY, every);
}

export function setRpgChatterAloud(on: boolean): void {
  keep(ALOUD_KEY, on ? 'on' : 'off');
}

export function setRpgChatterAnnounce(on: boolean): void {
  keep(ANNOUNCE_KEY, on ? 'on' : 'off');
}

export function setRpgChatterWhole(on: boolean): void {
  keep(WHOLE_KEY, on ? 'on' : 'off');
}

/** The choice that holds: the player's own, else a minute, and off for a guest. */
export function chatterEvery(every: RpgChatterEvery | null, guest: boolean): RpgChatterEvery {
  return every ?? (guest ? 'off' : '60');
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The settings, kept current when the player changes one. */
export function useRpgChatterSettings(): RpgChatterSettings {
  return useSyncExternalStore(subscribe, rpgChatterSettings, rpgChatterSettings);
}

export function resetRpgChatterSettingsForTests(): void {
  chosen = {};
  current = null;
  listeners.clear();
}
