/**
 * How much the storyteller writes (docs/rpg/design/storytelling.md, 2): Brief, Vivid or Immersive. The play screen
 * keeps the choice and names it on every turn (`X-Omnix-Rpg-Narration-Style`); it changes only how the turn is told,
 * never what happens, so it is not part of the campaign.
 */
const NARRATION_STYLE_KEY = 'omnix:rpg:narration-style';

export type RpgNarrationStyle = 'brief' | 'vivid' | 'immersive';

export const RPG_NARRATION_STYLES: { value: RpgNarrationStyle; label: string; description: string }[] = [
  { value: 'brief', label: 'Brief', description: 'A few sentences: what happens, and who answers.' },
  { value: 'vivid', label: 'Vivid', description: 'A short paragraph with sight, sound and reactions.' },
  { value: 'immersive', label: 'Immersive', description: 'A scene: the room, the people and their words at length.' },
];

export const DEFAULT_RPG_NARRATION_STYLE: RpgNarrationStyle = 'vivid';

// The choice made on this page, kept here too: where storage fails (a private window) it lasts the page.
let chosen: RpgNarrationStyle | null = null;

export function rpgNarrationStyle(): RpgNarrationStyle {
  if (chosen) return chosen;
  try {
    const stored = window.localStorage.getItem(NARRATION_STYLE_KEY);
    return RPG_NARRATION_STYLES.some((style) => style.value === stored)
      ? (stored as RpgNarrationStyle)
      : DEFAULT_RPG_NARRATION_STYLE;
  } catch {
    return DEFAULT_RPG_NARRATION_STYLE;
  }
}

export function setRpgNarrationStyle(style: RpgNarrationStyle): void {
  chosen = style;
  try {
    window.localStorage.setItem(NARRATION_STYLE_KEY, style);
  } catch {
    // a private window: the setting lasts the page
  }
}
