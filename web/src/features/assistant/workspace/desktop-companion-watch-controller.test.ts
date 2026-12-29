import { describe, expect, it } from 'vitest';

import {
  abortDesktopCompanionObservationForPause,
  activityPayload,
  behaviorHoldsObservation,
  createDesktopCompanionTickScheduler,
  GAME_REMARK_FRESH_MS,
  GAME_REMARK_HINT,
  GAME_REMARK_SUMMARY_MAX_CHARS,
  GAME_WATCH_TIMING,
  gameRemarkSummary,
  gameWatchAutoStartKey,
  MOVIE_REMARK_FRESH_MS,
  MOVIE_REMARK_HINT,
  MOVIE_REMARK_SUMMARY_MAX_CHARS,
  MOVIE_WATCH_TIMING,
  movieAudioWanted,
  parseShadowWatchSettings,
  remarkDeliveryFields,
  scenarioForActivity,
  scenarioForObservationOutcome,
  shouldObserveActivity,
  shouldRecordPausedAnalysisInterruption,
  shouldResumeDesktopCompanion,
} from './desktop-companion-watch-controller';
import type { DesktopActivityReading, DesktopBehaviorReading } from './desktop-companion-activity';

describe('desktop companion watch scheduling', () => {
  it('serializes overlapping ticks and reruns once for pending state changes', async () => {
    let release!: () => void;
    const blocked = new Promise<void>((resolve) => { release = resolve; });
    let calls = 0;
    const schedule = createDesktopCompanionTickScheduler(async () => {
      calls += 1;
      await blocked;
    });

    const first = schedule();
    const second = schedule();
    const third = schedule();
    await Promise.resolve();

    expect(calls).toBe(1);
    expect(second).toBe(first);
    expect(third).toBe(first);

    release();
    await first;
    expect(calls).toBe(2);
    await schedule();
    expect(calls).toBe(3);
  });

  it('resumes a paused runtime even though Watch remains enabled', () => {
    expect(shouldResumeDesktopCompanion({ phase: 'paused', watchEnabled: true })).toBe(true);
    expect(shouldResumeDesktopCompanion({ phase: 'watching_idle', watchEnabled: true })).toBe(false);
    expect(shouldResumeDesktopCompanion({ phase: 'sharing', watchEnabled: false })).toBe(true);
  });

  it('records one fallback interruption when a completed request leaves the UI analyzing', () => {
    expect(shouldRecordPausedAnalysisInterruption({ phase: 'analyzing' }, false, false)).toBe(true);
    expect(shouldRecordPausedAnalysisInterruption({ phase: 'analyzing' }, true, false)).toBe(false);
    expect(shouldRecordPausedAnalysisInterruption({ phase: 'analyzing' }, false, true)).toBe(false);
    expect(shouldRecordPausedAnalysisInterruption({ phase: 'paused' }, false, false)).toBe(false);
  });

  it('aborts an active observation synchronously when Pause is requested', () => {
    const controller = new AbortController();

    expect(abortDesktopCompanionObservationForPause(true, controller)).toBe(true);
    expect(controller.signal.aborted).toBe(true);
    expect(controller.signal.reason).toBe('paused_by_user');
    expect(abortDesktopCompanionObservationForPause(true, controller)).toBe(false);
    expect(abortDesktopCompanionObservationForPause(false, new AbortController())).toBe(false);
    expect(abortDesktopCompanionObservationForPause(true, null)).toBe(false);
  });
});

describe('game watch in a call', () => {
  const game = { enabled: true, activityProfile: 'game' as const };
  const share = { sessionId: 'chat-1', sourceFingerprint: 'screen-a' };

  it('starts once for each share in each call while game mode is on', () => {
    // Owner's game call (2026-11-28): the screen was shared with game mode on, but Watch never started.
    const key = gameWatchAutoStartKey(game, 1, share);
    expect(key).toBe('1:chat-1:screen-a');
    expect(gameWatchAutoStartKey(game, 1, { ...share, sourceFingerprint: 'screen-b' })).not.toBe(key);
    expect(gameWatchAutoStartKey(game, 2, share)).not.toBe(key);
  });

  it('does not start outside a call, without a share, or off game mode', () => {
    expect(gameWatchAutoStartKey(game, null, share)).toBeNull();
    expect(gameWatchAutoStartKey(game, 1, null)).toBeNull();
    expect(gameWatchAutoStartKey(game, 1, { ...share, sessionId: null })).toBeNull();
    expect(gameWatchAutoStartKey({ ...game, activityProfile: 'desktop' }, 1, share)).toBeNull();
    expect(gameWatchAutoStartKey({ ...game, enabled: false }, 1, share)).toBeNull();
  });
});

describe('desktop companion watch settings', () => {
  it('parses the configured rollout request without treating it as effective', () => {
    const payload = {
      settings: {
        settings_control_center: {
          assistant: {
            desktopCompanionEnabled: true,
            desktopCompanionRolloutStage: 'text',
            desktopCompanionVisionModelId: 'qwen-vl',
            desktopCompanionRemoteVisionAllowed: true,
            desktopCompanionBackgroundCallsPerMinute: 8,
            desktopCompanionMinimumObservationIntervalMs: 9000,
            desktopCompanionObservationTimeoutMs: 11000,
            desktopCompanionObservationTtlMs: 13000,
            desktopCompanionCommentaryCooldownMs: 26000,
            desktopCompanionMinimumChangeConfidence: 0.61,
          },
        },
      },
    };

    expect(parseShadowWatchSettings(payload)).toEqual({
      enabled: true,
      requestedStage: 'text',
      visionModelId: 'qwen-vl',
      remoteVisionAllowed: true,
      backgroundCallsPerMinute: 8,
      minimumObservationIntervalMs: 9000,
      observationTimeoutMs: 11000,
      observationTtlMs: 13000,
      commentaryCooldownMs: 26000,
      minimumChangeConfidence: 0.61,
      activityProfile: 'desktop',
    });
  });

  it('gives a game its own fast timing over the desktop numbers', () => {
    const result = parseShadowWatchSettings({
      settings: { settings_control_center: { assistant: {
        desktopCompanionEnabled: true,
        desktopCompanionRolloutStage: 'speech',
        desktopCompanionMinimumObservationIntervalMs: 9000,
        desktopCompanionCommentaryCooldownMs: 26000,
        desktopCompanionActivityProfile: 'game',
      } } },
    });

    expect(result).toMatchObject({ activityProfile: 'game', ...GAME_WATCH_TIMING });
    expect(parseShadowWatchSettings({ settings: { settings_control_center: { assistant: {
      desktopCompanionActivityProfile: 'console',
    } } } }).activityProfile).toBe('desktop');
  });

  it('keeps disabled settings off but allows text and speech to reach the backend gate', () => {
    const disabled = parseShadowWatchSettings({
      settings: { settings_control_center: { assistant: {
        desktopCompanionEnabled: true,
        desktopCompanionRolloutStage: 'disabled',
      } } },
    });
    expect(disabled).toMatchObject({ enabled: false, requestedStage: 'disabled' });

    for (const stage of ['shadow', 'text', 'speech'] as const) {
      const result = parseShadowWatchSettings({
        settings: { settings_control_center: { assistant: {
          desktopCompanionEnabled: true,
          desktopCompanionRolloutStage: stage,
        } } },
      });
      expect(result).toMatchObject({ enabled: true, requestedStage: stage });
      expect(result.remoteVisionAllowed).toBe(false);
    }
  });
});

describe('desktop companion activity request', () => {
  it('maps browser activity fields to the strict gateway contract', () => {
    expect(activityPayload({
      activity: 'full_scene_change',
      hypothesis: 'likely_app_switch',
      confidence: 0.9,
      changedRatio: 0.8,
      meanDifference: 0.7,
      horizontalShift: 1,
      verticalShift: 2,
      focus: 0.3,
      capturedAtMs: 1000,
    }, 1920, 1080)).toMatchObject({
      activity: 'full_scene_change',
      hypothesis: 'likely_app_switch',
      changed_ratio: 0.8,
      mean_difference: 0.7,
      source_width: 1920,
      source_height: 1080,
    });
  });

  it('maps activity to identifier-only evaluation scenarios', () => {
    const base = {
      confidence: 0.9,
      changedRatio: 0.8,
      meanDifference: 0.7,
      horizontalShift: 0,
      verticalShift: 0,
      focus: 0.3,
      capturedAtMs: 1000,
    };
    const behavior = {
      currentPattern: 'settled' as const,
      settledSeconds: 1,
      browsingPace: 0,
      rapidBrowsing: false,
      likelyTyping: false,
      likelyMedia: false,
      transition: null,
      sampleCount: 4,
    };
    expect(scenarioForActivity({ ...base, activity: 'static', hypothesis: 'none' }, behavior)).toBe('static-screen');
    expect(scenarioForActivity({ ...base, activity: 'full_scene_change', hypothesis: 'likely_app_switch' }, behavior)).toBe('scene-change');
    expect(scenarioForActivity(
      { ...base, activity: 'localized_change', hypothesis: 'likely_typing' },
      { ...behavior, likelyTyping: true },
    )).toBe('typing');
    expect(scenarioForActivity(
      { ...base, activity: 'localized_change', hypothesis: 'likely_navigation' },
      { ...behavior, rapidBrowsing: true },
    )).toBe('rapid-browsing');
  });

  it('maps genuine observation outcomes to content-free qualification scenarios', () => {
    expect(scenarioForObservationOutcome('scene-change', 'screen-prompt-injection', false))
      .toBe('screen-prompt-injection');
    expect(scenarioForObservationOutcome('scene-change', null, true)).toBe('interruption');
    expect(scenarioForObservationOutcome('scene-change', null, false)).toBe('scene-change');
  });
});

describe('desktop companion game watching', () => {
  const reading = (activity: DesktopActivityReading['activity'], confidence: number) =>
    ({ activity, confidence }) as DesktopActivityReading;
  const desktop = { activityProfile: 'desktop' as const, minimumChangeConfidence: 0.55 };
  const game = { activityProfile: 'game' as const, minimumChangeConfidence: 0.55 };

  it('looks at a small or low-confidence change in a game but not on the desktop', () => {
    expect(shouldObserveActivity(reading('micro_change', 0.9), desktop)).toBe(false);
    expect(shouldObserveActivity(reading('translation_like', 0.3), desktop)).toBe(false);
    expect(shouldObserveActivity(reading('micro_change', 0.2), game)).toBe(true);
    expect(shouldObserveActivity(reading('translation_like', 0.3), game)).toBe(true);
    expect(shouldObserveActivity(reading('static', 0.99), game)).toBe(false);
    expect(shouldObserveActivity(reading('unknown', 0.99), game)).toBe(false);
  });

  it('does not hold a game back as browsing or typing', () => {
    const browsing = { rapidBrowsing: true, likelyTyping: false } as DesktopBehaviorReading;
    const typing = { rapidBrowsing: false, likelyTyping: true } as DesktopBehaviorReading;

    expect(behaviorHoldsObservation(browsing, desktop)).toBe(true);
    expect(behaviorHoldsObservation(typing, desktop)).toBe(true);
    expect(behaviorHoldsObservation(browsing, game)).toBe(false);
    expect(behaviorHoldsObservation(typing, game)).toBe(false);
  });

  it('leads a game remark with what just happened', () => {
    const summary = gameRemarkSummary({
      scene_summary: 'Activity: browse | Recent event: older',
      observation: {
        current_scene: { value: 'A warehouse firefight', confidence: 0.9 },
        visible_changes: [{ event: 'The player was hit and health dropped to 12', confidence: 0.9 }],
        possible_events: [{ event: 'An enemy is flanking', confidence: 0.5 }],
      } as never,
    });

    expect(summary.startsWith(GAME_REMARK_HINT)).toBe(true);
    expect(summary).toContain('Just now: The player was hit and health dropped to 12.');
    expect(summary).toContain('Possibly: An enemy is flanking.');
    expect(summary).toContain('On screen: A warehouse firefight');
    expect(summary).not.toContain('browse');
    expect(summary.indexOf('Just now')).toBeLessThan(summary.indexOf('On screen'));

    const long = gameRemarkSummary({
      scene_summary: '',
      observation: {
        current_scene: { value: 'a very long scene description '.repeat(30), confidence: 0.9 },
        visible_changes: [{ event: 'The player reloaded', confidence: 0.9 }],
        possible_events: [],
      } as never,
    });
    expect(long.length).toBe(GAME_REMARK_SUMMARY_MAX_CHARS);
    expect(long).toContain('Just now: The player reloaded.');
  });

  it('sends critical priority and a short expiry only for a game', () => {
    const result = {
      scene_summary: 'Current visible scene: an editor',
      attention: { priority: 'critical' },
      observation: {
        current_scene: { value: 'A results screen', confidence: 0.9 },
        visible_changes: [{ event: 'The match was won', confidence: 0.95 }],
        possible_events: [],
      },
    } as never;

    expect(remarkDeliveryFields(result, { activityProfile: 'desktop', observationTtlMs: 12_000 }, 1_000)).toEqual({
      stateSummary: 'Current visible scene: an editor',
      priority: 'normal',
      expiresAtMs: 13_000,
      quoteRecentRemarks: true,
    });
    const game = remarkDeliveryFields(result, { activityProfile: 'game', observationTtlMs: 12_000 }, 1_000);
    expect(game.quoteRecentRemarks).toBe(false);
    expect(game.priority).toBe('critical');
    expect(game.expiresAtMs).toBe(1_000 + GAME_REMARK_FRESH_MS);
    expect(game.stateSummary).toContain('Just now: The match was won.');
    const ordinary = remarkDeliveryFields(
      { ...(result as object), attention: { priority: 'normal' } } as never,
      { activityProfile: 'game', observationTtlMs: 12_000 },
      1_000,
    );
    expect(ordinary.priority).toBe('normal');
  });
});

describe('desktop companion movie watching', () => {
  const movie = { activityProfile: 'movie' as const, minimumChangeConfidence: 0.55, observationTtlMs: 12_000 };

  it('gives a film its own slower timing and hears it only while Watch is on', () => {
    const result = parseShadowWatchSettings({
      settings: { settings_control_center: { assistant: {
        desktopCompanionEnabled: true,
        desktopCompanionRolloutStage: 'speech',
        desktopCompanionCommentaryCooldownMs: 8000,
        desktopCompanionActivityProfile: 'movie',
      } } },
    });

    expect(result).toMatchObject({ activityProfile: 'movie', ...MOVIE_WATCH_TIMING });
    expect(movieAudioWanted(result)).toBe(true);
    expect(movieAudioWanted({ ...result, enabled: false })).toBe(false);
    expect(movieAudioWanted({ ...result, activityProfile: 'game' })).toBe(false);
  });

  it('watches a film like a game: small changes count, motion is not browsing, and a call starts Watch', () => {
    const reading = { activity: 'micro_change', confidence: 0.2 } as DesktopActivityReading;
    const browsing = { rapidBrowsing: true, likelyTyping: false } as DesktopBehaviorReading;

    expect(shouldObserveActivity(reading, movie)).toBe(true);
    expect(behaviorHoldsObservation(browsing, movie)).toBe(false);
    expect(gameWatchAutoStartKey({ enabled: true, activityProfile: 'movie' }, 1, {
      sessionId: 'chat-1', sourceFingerprint: 'tab-a',
    })).toBe('1:chat-1:tab-a');
  });

  it('sends a quiet, normal-priority remark that expires soon and never critical', () => {
    const result = {
      scene_summary: 'Current visible scene: a diner',
      attention: { priority: 'critical' },
      observation: {
        current_scene: { value: 'Two people argue in a diner booth', confidence: 0.9 },
        visible_changes: [{ event: 'The woman slides an envelope across the table', confidence: 0.9 }],
        possible_events: [],
      },
    } as never;

    const fields = remarkDeliveryFields(result, movie, 1_000);
    expect(fields.priority).toBe('normal');
    expect(fields.quoteRecentRemarks).toBe(false);
    expect(fields.expiresAtMs).toBe(1_000 + MOVIE_REMARK_FRESH_MS);
    expect(fields.stateSummary.startsWith(MOVIE_REMARK_HINT)).toBe(true);
    expect(fields.stateSummary).toContain('Just now: The woman slides an envelope across the table.');
    expect(fields.stateSummary.length).toBeLessThanOrEqual(MOVIE_REMARK_SUMMARY_MAX_CHARS);
  });
});
