/**
 * Whether the growth tree is shown as the list or as stars (docs/rpg/design/perks-and-styles.md, 6 and Q-1053). It is
 * kept on this device, like the dice's settings: it changes how the tree is drawn, never the campaign.
 */
const KEY = 'omnix:rpg:growth-view';

export type GrowthViewKind = 'list' | 'stars';

let chosen: GrowthViewKind | undefined;

/** The list until the player asks for the stars. */
export function rpgGrowthView(): GrowthViewKind {
  if (chosen) return chosen;
  try {
    return window.localStorage.getItem(KEY) === 'stars' ? 'stars' : 'list';
  } catch {
    return 'list';
  }
}

export function setRpgGrowthView(view: GrowthViewKind): void {
  chosen = view;
  try {
    window.localStorage.setItem(KEY, view);
  } catch {
    // a private window: the choice lasts the page
  }
}

export function resetRpgGrowthViewForTests(): void {
  chosen = undefined;
}
