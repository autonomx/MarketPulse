import characterIcon from './icons/character.svg?url';
import foldIcon from './icons/fold.svg?url';
import gameMasterIcon from './icons/game-master.svg?url';
import journalIcon from './icons/journal.svg?url';
import packIcon from './icons/pack.svg?url';
import promptsIcon from './icons/prompts.svg?url';
import settingsIcon from './icons/settings.svg?url';
import voicesIcon from './icons/voices.svg?url';
import worldIcon from './icons/world.svg?url';

/** The seven panels on the rail and the bar: what a table theme's icon set draws. */
export type RpgRailPanelId = 'pack' | 'character' | 'journal' | 'world' | 'game-master' | 'voices' | 'settings';

/** Every panel: the seven, and the operator's prompt inspector, which only the More menu opens. */
export type RpgPlayPanelId = RpgRailPanelId | 'prompts';

export interface RpgPlayPanelEntry {
  id: RpgRailPanelId;
  /** The panel's title: its heading, its button's accessible name in every theme. */
  title: string;
  /** The rail's short label. */
  label: string;
  shortcut?: string;
}

/**
 * The one list of play panels (play-screen-look.md, 5.2, Q-581): every layout shows all seven. The ids are stable:
 * a table theme's icon set is keyed by them (6.5), and changes a panel's icon, never which panel it stands for.
 */
export const RPG_PLAY_PANELS: readonly RpgPlayPanelEntry[] = [
  { id: 'pack', title: 'Inventory', label: 'Inventory', shortcut: 'I' },
  { id: 'character', title: 'Character', label: 'Character', shortcut: 'C' },
  { id: 'journal', title: 'Journal', label: 'Journal', shortcut: 'J' },
  { id: 'world', title: 'World', label: 'World', shortcut: 'L' },
  { id: 'game-master', title: 'Game master', label: 'Game master' },
  { id: 'voices', title: 'Voices', label: 'Voices' },
  { id: 'settings', title: 'Settings', label: 'Settings' },
];

export const RPG_PLAY_PANEL_IDS = RPG_PLAY_PANELS.map((panel) => panel.id);

export function rpgPlayPanelTitle(id: RpgPlayPanelId): string {
  if (id === 'prompts') return 'Prompts';
  return RPG_PLAY_PANELS.find((panel) => panel.id === id)?.title ?? id;
}

/** Today's icons, used by any theme without an icon set of its own. */
export const DEFAULT_PANEL_ICONS: Readonly<Record<RpgPlayPanelId, string>> = {
  pack: packIcon,
  character: characterIcon,
  journal: journalIcon,
  world: worldIcon,
  'game-master': gameMasterIcon,
  voices: voicesIcon,
  settings: settingsIcon,
  prompts: promptsIcon,
};

export const FOLD_ICON = foldIcon;
