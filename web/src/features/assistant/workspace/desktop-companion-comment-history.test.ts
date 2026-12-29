import { afterEach, describe, expect, it } from 'vitest';

import {
  commentarySimilarity,
  DESKTOP_COMMENT_HISTORY_LIMIT,
  DESKTOP_COMMENT_RECENT_MS,
  recentDesktopComments,
  recordDesktopComment,
  repeatsRecentComment,
  resetDesktopCommentHistoryForTests,
  secondsSinceDesktopComment,
  summaryWithRecentComments,
} from './desktop-companion-comment-history';

afterEach(() => resetDesktopCommentHistoryForTests());

describe('desktop companion comment history', () => {
  it('counts the seconds since this chat last remarked', () => {
    expect(secondsSinceDesktopComment('chat-1', 10_000)).toBeNull();
    recordDesktopComment('chat-1', 'Nice shot!', 10_000);

    expect(secondsSinceDesktopComment('chat-1', 13_500)).toBe(3.5);
    expect(secondsSinceDesktopComment('chat-2', 13_500)).toBeNull();
  });

  it('keeps the newest remarks of the last two minutes', () => {
    for (let index = 0; index < DESKTOP_COMMENT_HISTORY_LIMIT + 2; index += 1) {
      recordDesktopComment('chat-1', `remark ${index}`, index * 1_000);
    }

    const recent = recentDesktopComments('chat-1', 8_000);
    expect(recent).toHaveLength(DESKTOP_COMMENT_HISTORY_LIMIT);
    expect(recent[recent.length - 1]).toBe(`remark ${DESKTOP_COMMENT_HISTORY_LIMIT + 1}`);
    expect(recentDesktopComments('chat-1', 7_000 + DESKTOP_COMMENT_RECENT_MS)).toEqual([]);
  });

  it('scores word overlap the way the server does and flags a repeat', () => {
    expect(commentarySimilarity('Nice shot!', 'nice shot')).toBe(1);
    expect(commentarySimilarity('Nice shot!', 'Watch your left flank')).toBe(0);
    // A two-word remark is one whole-phrase trigram, as on the server: Dice over sizes 1-3 is the best of them.
    expect(commentarySimilarity('Nice', 'Nice shot')).toBeCloseTo(2 / 3);

    recordDesktopComment('chat-1', 'Nice shot, that one dropped fast!', 1_000);
    expect(repeatsRecentComment('chat-1', 'Nice shot, that one dropped fast.', 2_000)).toBe(true);
    expect(repeatsRecentComment('chat-1', 'Reload, you are almost empty!', 2_000)).toBe(false);
    expect(repeatsRecentComment('chat-2', 'Nice shot, that one dropped fast.', 2_000)).toBe(false);
  });

  it('adds the recent remarks to the summary within its limit, newest kept', () => {
    expect(summaryWithRecentComments('  The player  reloads. ', [])).toBe('The player reloads.');

    const summary = summaryWithRecentComments('Just now: the player reloads.', ['Nice shot!', 'Behind you!']);
    expect(summary).toBe('Just now: the player reloads. Your recent remarks, do not repeat them: "Nice shot!"; "Behind you!"');

    // The observation is never cut for the remarks (the desktop summary ends with its newest change).
    const full = summaryWithRecentComments('x'.repeat(600), ['Newest remark'], 500);
    expect(full).toBe('x'.repeat(500));

    const roomy = summaryWithRecentComments('x'.repeat(330), ['old remark '.repeat(10), 'Newest remark'], 500);
    expect(roomy.length).toBeLessThanOrEqual(500);
    expect(roomy.startsWith(`${'x'.repeat(330)} Your recent remarks`)).toBe(true);
    expect(roomy).toContain('"Newest remark"');
    expect(roomy).not.toContain('old remark');
  });
});
