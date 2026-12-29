import { useState } from 'react';

/** Where the player's widths are kept: in the browser, beside the other appearance preferences, never the campaign. */
export const HERO_WIDTH_KEY = 'omnix.rpg.layout.heroWidth';
export const PANEL_WIDTH_KEY = 'omnix.rpg.layout.panelWidth';

/** Each column's range in rem (play-screen-look.md, 5.3): the separator's aria-valuemin and aria-valuemax. */
export const HERO_WIDTH = { min: 14, max: 26, fallback: 17 } as const;
export const PANEL_WIDTH = { min: 20, max: 40, fallback: 26 } as const;

function read(key: string, range: { min: number; max: number }): number | null {
  try {
    const value = Number(window.localStorage.getItem(key));
    return Number.isFinite(value) && value >= range.min && value <= range.max ? value : null;
  } catch {
    return null;
  }
}

function write(key: string, value: number | null): void {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, String(value));
  } catch {
    // Widths are a nicety: a locked-down browser keeps the defaults.
  }
}

/**
 * The widths the player set by dragging or with the keys, or null for the default. They are saved only by a drag or a
 * key, never by a narrow window: the grid clamps a column while it is drawn and leaves the saved width as it was.
 */
export function useRpgColumnWidths() {
  const [hero, setHero] = useState<number | null>(() => read(HERO_WIDTH_KEY, HERO_WIDTH));
  const [panel, setPanel] = useState<number | null>(() => read(PANEL_WIDTH_KEY, PANEL_WIDTH));
  const save = (key: string, set: (value: number | null) => void) => (value: number | null) => {
    set(value);
    write(key, value);
  };
  return { hero, panel, setHero: save(HERO_WIDTH_KEY, setHero), setPanel: save(PANEL_WIDTH_KEY, setPanel) };
}
