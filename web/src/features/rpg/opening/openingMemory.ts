import type { RpgWorldEditorRoute } from '../RpgWorldCompletionModels';
import { RPG_AWAY_MS } from '../useRpgResumeAfterAway';

/**
 * What a tab remembers of where its player was (opening-screen.md, 2.1): the title screen they chose, or the campaign
 * and when it was last in front of them. A wish, not a permission: the title route is asked before a campaign is
 * entered.
 */
export type OpeningMemory = { at: 'title' } | { at: 'campaign'; id: string; seen: number };

/** Which card stood in front last, for every tab. Only the title screen reads or writes it, and it enters nothing. */
const FRONT_CARD_KEY = 'omnix:rpg:selected-session-id';
const TAB_KEY = 'omnix:rpg:opening';

export type OpeningPlace = { page: 'worlds' } | { page: 'title' } | { page: 'campaign'; id: string };

/** Section 2.1's table: the first line that fits decides. */
export function openingPlace(
  { editorRoute, memory, now }: { editorRoute: RpgWorldEditorRoute | null; memory: OpeningMemory | null; now: number },
): OpeningPlace {
  if (editorRoute) return { page: 'worlds' };
  if (memory?.at === 'campaign' && now - memory.seen < RPG_AWAY_MS) return { page: 'campaign', id: memory.id };
  return { page: 'title' };
}

export function readOpeningMemory(): OpeningMemory | null {
  try {
    const kept: unknown = JSON.parse(window.sessionStorage.getItem(TAB_KEY) ?? 'null');
    if (!kept || typeof kept !== 'object') return null;
    const { at, id, seen } = kept as Record<string, unknown>;
    if (at === 'title') return { at };
    return at === 'campaign' && typeof id === 'string' && id && typeof seen === 'number' ? { at, id, seen } : null;
  } catch {
    return null;
  }
}

export function writeOpeningMemory(memory: OpeningMemory): void {
  try {
    window.sessionStorage.setItem(TAB_KEY, JSON.stringify(memory));
  } catch {
    // Without storage a reload opens the title screen.
  }
}

export function readFrontCard(): string {
  try {
    return window.localStorage.getItem(FRONT_CARD_KEY)?.trim() ?? '';
  } catch {
    return '';
  }
}

export function writeFrontCard(campaignId: string): void {
  try {
    window.localStorage.setItem(FRONT_CARD_KEY, campaignId);
  } catch {
    // Without storage the campaign last played stands in front.
  }
}
