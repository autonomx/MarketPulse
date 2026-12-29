import { creatureLookOf } from './figures/CreatureFigure';
import type { CreatureLook } from './figures/creatureParts';
import { habitWords } from './rpgHabits';
import { recordValue } from './rpgUiRecords';
import type { RpgSession } from './rpgUiTypes';

/** One kind of creature the hero has met, as they know it (enemies.md, 13b). The view carries no numbers: only what
 * the hero saw, and its weakness once they learned it. */
export interface RpgBestiaryEntry {
  id: string;
  name: string;
  kind: string;
  regions: string[];
  terrains: string[];
  /** Where it goes as the year turns (living-nature.md, 3.5); absent for one that stays where it is. */
  grounds?: string;
  ranks: string[];
  met: number;
  beaten: number;
  weakness: string;
  /** How its kind fights, in words, once the hero has seen it (fight-tactics.md, 15). */
  habit?: string;
  resisted: string[];
  drops: string[];
  /** How it looks, from what the world says of it (docs/rpg/design/looks.md); null when the view carries none. */
  look: CreatureLook | null;
}

function words(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((word): word is string => typeof word === 'string' && word.trim().length > 0)
    : [];
}

function count(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
}

/** The campaign view's `bestiary` (built by the server from what the hero saw), in its order. */
export function buildBestiary(session: RpgSession | undefined): RpgBestiaryEntry[] {
  const rows = Array.isArray(session?.bestiary) ? session.bestiary : [];
  return rows.flatMap((raw) => {
    const row = recordValue(raw);
    const id = typeof row?.id === 'string' ? row.id : '';
    if (!row || !id) return [];
    return [{
      id,
      name: typeof row.name === 'string' && row.name ? row.name : id,
      kind: typeof row.kind === 'string' ? row.kind : '',
      regions: words(row.regions),
      terrains: words(row.terrains),
      grounds: typeof row.grounds === 'string' ? row.grounds : '',
      ranks: words(row.ranks),
      met: count(row.met),
      beaten: count(row.beaten),
      weakness: typeof row.weakness === 'string' ? row.weakness : '',
      habit: habitWords(row.habit),
      resisted: words(row.resisted),
      drops: words(row.drops),
      look: creatureLookOf(row.look),
    }];
  });
}
