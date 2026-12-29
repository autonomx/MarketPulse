import type { MusicTake } from './api/musicClient';

/** How far a take was when this page first saw it being made. */
const seen = new Map<string, { at: number; progress: number }>();

/** Too little has been seen before this for a time that means anything. */
const ENOUGH = 0.05;

export function watchProgress(takes: MusicTake[], now = Date.now()): void {
  for (const take of takes) {
    if (take.state !== 'making') seen.delete(take.id);
    else if (!seen.has(take.id) || seen.get(take.id)!.progress > take.progress) seen.set(take.id, { at: now, progress: take.progress });
  }
}

/** "About 1 minute remaining", from how fast it went so far; empty while that isn't known. */
export function timeLeft(take: MusicTake, now = Date.now()): string {
  const first = seen.get(take.id);
  if (!first || take.state !== 'making' || take.progress - first.progress < ENOUGH) return '';
  const seconds = ((now - first.at) / (take.progress - first.progress)) * (1 - take.progress) / 1000;
  if (seconds < 50) return 'Less than a minute remaining';
  const minutes = Math.round(seconds / 60);
  return `About ${minutes} minute${minutes === 1 ? '' : 's'} remaining`;
}
