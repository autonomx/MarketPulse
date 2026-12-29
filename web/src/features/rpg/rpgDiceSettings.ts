/**
 * The dice's two display settings (docs/rpg/design/dice.md, Q-127): Click to roll (the game shows a roll first and the
 * player rolls it) and Dice animation. They are kept on this device, like the narration style: they change how a
 * turn is shown, never what happens, so they are not part of the campaign and changing one is not a turn.
 */
import { motionReduced, onMotionReducedChange } from '../../design/motion/motionReduced';
import { useEffect, useState } from 'react';

const CLICK_TO_ROLL_KEY = 'omnix:rpg:click-to-roll';
const DICE_ANIMATION_KEY = 'omnix:rpg:dice-animation';

export interface RpgDiceSettings {
  clickToRoll: boolean;
  animation: boolean;
  /** Motion is reduced, by the system or in Omnix's settings: the dice rest whatever the player chose. */
  atRest?: boolean;
}

// The choices made on this page, kept here too: where storage fails (a private window) they last the page.
const chosen: Partial<RpgDiceSettings> = {};
const listeners = new Set<() => void>();

function stored(key: string): boolean | null {
  try {
    const value = window.localStorage.getItem(key);
    return value === 'on' ? true : value === 'off' ? false : null;
  } catch {
    return null;
  }
}

/** On unless the player turned it off. */
export function rpgClickToRoll(): boolean {
  return chosen.clickToRoll ?? stored(CLICK_TO_ROLL_KEY) ?? true;
}

/** On unless the player turned it off; always off while either reduced-motion signal is on (play-screen-look.md, 2.6):
 * the dice then show their faces at rest. */
export function rpgDiceAnimation(): boolean {
  if (motionReduced()) return false;
  return chosen.animation ?? stored(DICE_ANIMATION_KEY) ?? true;
}

export function rpgDiceSettings(): RpgDiceSettings {
  return { clickToRoll: rpgClickToRoll(), animation: rpgDiceAnimation(), atRest: motionReduced() };
}

function keep(key: string, on: boolean): void {
  try {
    window.localStorage.setItem(key, on ? 'on' : 'off');
  } catch {
    // a private window: the setting lasts the page
  }
  for (const listener of listeners) listener();
}

export function setRpgClickToRoll(on: boolean): void {
  chosen.clickToRoll = on;
  keep(CLICK_TO_ROLL_KEY, on);
}

export function setRpgDiceAnimation(on: boolean): void {
  chosen.animation = on;
  keep(DICE_ANIMATION_KEY, on);
}

/** The settings, kept current when the player changes one. */
export function useRpgDiceSettings(): RpgDiceSettings {
  const [settings, setSettings] = useState(rpgDiceSettings);
  useEffect(() => {
    const listener = () => setSettings(rpgDiceSettings());
    listeners.add(listener);
    const stopListening = onMotionReducedChange(listener);
    return () => {
      stopListening();
      listeners.delete(listener);
    };
  }, []);
  return settings;
}

export function resetRpgDiceSettingsForTests(): void {
  delete chosen.clickToRoll;
  delete chosen.animation;
  listeners.clear();
}
