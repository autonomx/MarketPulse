/**
 * What the companion said about the screen lately, per chat. The watch controller sends the time since the last
 * remark (the server's commentary cooldown reads it), and delivery drops a new remark that repeats them: in a game
 * the screen changes every few seconds and a model will otherwise say "nice shot" ten times a minute. Outside a game,
 * delivery also shows the model its recent remarks; a game's small model echoed the quoted remarks instead of
 * avoiding them (`remarkDeliveryFields`).
 */

/** Remarks kept per chat, and how long one counts as recent. */
export const DESKTOP_COMMENT_HISTORY_LIMIT = 6;
export const DESKTOP_COMMENT_RECENT_MS = 120_000;
/** A remark this similar to a recent one (word n-gram overlap, as `commentary.py` scores it) is a repeat. */
export const DESKTOP_COMMENT_DUPLICATE_THRESHOLD = 0.65;

type DesktopComment = { text: string; atMs: number };

const history = new Map<string, DesktopComment[]>();

export function recordDesktopComment(sessionId: string, text: string, atMs: number = Date.now()): void {
  const compact = text.replace(/\s+/g, ' ').trim();
  if (!sessionId || !compact) return;
  const comments = [...(history.get(sessionId) ?? []), { text: compact, atMs }];
  history.set(sessionId, comments.slice(-DESKTOP_COMMENT_HISTORY_LIMIT));
}

/** This chat's remarks of the last two minutes, oldest first. */
export function recentDesktopComments(sessionId: string, nowMs: number = Date.now()): string[] {
  return (history.get(sessionId) ?? [])
    .filter((comment) => nowMs - comment.atMs < DESKTOP_COMMENT_RECENT_MS)
    .map((comment) => comment.text);
}

/** Seconds since this chat's last remark, or null when it has made none. */
export function secondsSinceDesktopComment(sessionId: string, nowMs: number = Date.now()): number | null {
  const comments = history.get(sessionId);
  const last = comments?.[comments.length - 1];
  return last ? Math.max(0, (nowMs - last.atMs) / 1000) : null;
}

/** The highest word 1-, 2- and 3-gram Dice overlap between two remarks (0 to 1). */
export function commentarySimilarity(left: string, right: string): number {
  const leftWords = words(left);
  const rightWords = words(right);
  if (!leftWords.length || !rightWords.length) return 0;
  let best = 0;
  for (let size = 1; size <= 3; size += 1) {
    const a = ngrams(leftWords, size);
    const b = ngrams(rightWords, size);
    let shared = 0;
    for (const gram of a) if (b.has(gram)) shared += 1;
    best = Math.max(best, (2 * shared) / (a.size + b.size));
  }
  return best;
}

export function repeatsRecentComment(sessionId: string, text: string, nowMs: number = Date.now()): boolean {
  return recentDesktopComments(sessionId, nowMs)
    .some((comment) => commentarySimilarity(comment, text) >= DESKTOP_COMMENT_DUPLICATE_THRESHOLD);
}

/**
 * The state summary the model reads, within `maxChars`: the observation, then the remarks it must not repeat in the
 * room the observation leaves (the newest kept when they do not all fit). The observation is never cut for them:
 * the desktop's scene summary ends with its newest change. A game's summary is kept short so they fit.
 */
export function summaryWithRecentComments(summary: string, comments: string[], maxChars = 500): string {
  const base = summary.replace(/\s+/g, ' ').trim().slice(0, maxChars);
  if (!comments.length) return base;
  const prefix = ' Your recent remarks, do not repeat them: ';
  const room = maxChars - base.length - prefix.length;
  const kept: string[] = [];
  let used = 0;
  for (const comment of [...comments].reverse()) {
    const quoted = `"${comment.slice(0, 120)}"`;
    const cost = quoted.length + (kept.length ? 2 : 0);
    if (used + cost > room) break;
    kept.unshift(quoted);
    used += cost;
  }
  if (!kept.length) return base;
  return `${base}${prefix}${kept.join('; ')}`;
}

export function resetDesktopCommentHistoryForTests(): void {
  history.clear();
}

function words(text: string): string[] {
  return text.toLowerCase().match(/[a-z0-9']+/g) ?? [];
}

/** As `commentary.py`: a remark shorter than `size` words is one whole-phrase n-gram. */
function ngrams(items: string[], size: number): Set<string> {
  if (items.length < size) return new Set(items.length ? [items.join(' ')] : []);
  const grams = new Set<string>();
  for (let index = 0; index + size <= items.length; index += 1) grams.add(items.slice(index, index + size).join(' '));
  return grams;
}
