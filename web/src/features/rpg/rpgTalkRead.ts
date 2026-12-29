/**
 * Which overheard threads the player has opened (docs/rpg/design/ambient-talk.md, 5): presentation only, kept in this
 * browser per campaign, never in the campaign and never sent with a turn. For each thread opened: how many lines it
 * had then; the last 200. A thread is unread until opened, and again when it has more lines than when last opened.
 */
const KEPT = 200;

function key(sessionId: string): string {
  return `omnix:rpg-talk-read:${sessionId}`;
}

// Where storage fails (a private window), the marks last the page.
const fallback = new Map<string, [string, number][]>();

function read(sessionId: string): [string, number][] {
  try {
    const raw = window.localStorage.getItem(key(sessionId));
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (Array.isArray(parsed)) {
      return parsed.filter((row): row is [string, number] =>
        Array.isArray(row) && typeof row[0] === 'string' && typeof row[1] === 'number');
    }
  } catch {
    return fallback.get(sessionId) ?? [];
  }
  return [];
}

export function isUnread(sessionId: string, threadId: string, lineCount: number): boolean {
  const mark = read(sessionId).find(([id]) => id === threadId);
  return mark === undefined || lineCount > mark[1];
}

export function markRead(sessionId: string, threadId: string, lineCount: number): void {
  const rows = [...read(sessionId).filter(([id]) => id !== threadId), [threadId, lineCount] as [string, number]].slice(-KEPT);
  fallback.set(sessionId, rows);
  try {
    window.localStorage.setItem(key(sessionId), JSON.stringify(rows));
  } catch {
    // kept for the page only
  }
}
