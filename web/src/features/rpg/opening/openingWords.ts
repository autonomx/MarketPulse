import type { RpgTitleCard } from '../api/rpgTitleClient';

const DAY_MS = 86_400_000;

/** "Rusty Flagon Tavern · Day 4, evening"; what the saved campaign doesn't say is left out. */
export function placeLine(card: Pick<RpgTitleCard, 'place' | 'day' | 'part_of_day'>): string {
  const when = [card.day === null ? '' : `Day ${card.day}`, card.part_of_day].filter(Boolean).join(', ');
  return [card.place, when].filter(Boolean).join(' · ');
}

/** When they played last, by the calendar's days: "today", "yesterday", "5 days ago". */
export function playedLine(lastPlayed: string, now: number): string {
  const then = Date.parse(lastPlayed);
  if (Number.isNaN(then)) return '';
  const midnight = (time: number) => new Date(time).setHours(0, 0, 0, 0);
  const days = Math.max(0, Math.round((midnight(now) - midnight(then)) / DAY_MS));
  if (days === 0) return 'You played today.';
  return days === 1 ? 'You played yesterday.' : `You played ${days} days ago.`;
}

/** "hero · place · Lv 3", without what the card doesn't say. */
export function whoAndWhere(card: Pick<RpgTitleCard, 'hero' | 'place' | 'level'>): string {
  return [card.hero?.name, card.place, card.level > 0 ? `Lv ${card.level}` : ''].filter(Boolean).join(' · ');
}

/** How long a deleted campaign can still be brought back. */
export function daysLeftLine(daysLeft: number | null): string {
  if (daysLeft === null) return '';
  return daysLeft === 1 ? 'Gone for good tomorrow' : `${daysLeft} days left`;
}

/** What the workspace needs to know of a campaign, from its card. */
export function entryOf(card: RpgTitleCard): { id: string; title: string; lastPlayedMs?: number } {
  const played = Date.parse(card.last_played);
  return { id: card.id, title: card.title, ...(Number.isNaN(played) ? {} : { lastPlayedMs: played }) };
}
