import { unwrap } from '../../../api/http';
import { ASSISTANT_LIVE_VOICE_CALL_START_EVENT, ASSISTANT_LIVE_VOICE_USER_SPEECH_EVENT } from '../../../events/bus';
import { api } from '../api/gateway';
import { assistantContextStore, stopDesktopShare, type DesktopShareSession } from './assistant-context-store';
import type { ScreenBurst } from './desktop-temporal-capture';
import { failureStatus, reportLiveCallFailure } from './live-call-health';
import { liveConversationStore } from './live-conversation-store';

/**
 * The shared screen in a live call (D2, 2026-11-23). The screen is shared the way typed chat shares it (the person's
 * Share screen press, `toggleDesktopShare`); typed chat sends its frames with the message, but a call's spoken turn
 * must not wait on a picture. In a call, one frame goes to the gateway as the person begins (a glance): when their
 * speech is confirmed and as the call starts. The vision model describes it in the background, and the turn says
 * `screen_shared`, so the reply takes the newest description. The gateway keeps only the description.
 *
 * Screen burst (2026-11-28): a glance sends the screen now and a contact sheet of the seconds before it (picked by
 * change, from the share's `DesktopTemporalCapture`), so the description says what just happened. When the call's own
 * model sees pictures, the glance answers `reply_sees` and nothing is described: the call's turns then carry the
 * frames (`screen_frames`) and the reply is shown them.
 */

/** A screen glance's longest side: text on a screen needs more pixels than a face. */
export const SCREEN_SHARE_LONGEST_SIDE = 1280;
/** A turn whose chat had no screen glance this recently sends one first. */
export const SCREEN_SHARE_TURN_FRESH_MS = 15_000;
/** Glances on speech are at most this often. */
export const SCREEN_SHARE_MIN_GLANCE_MS = 4_000;
/** A glance's answer that the call's own model sees the screen holds this long; then a glance asks again. */
export const SCREEN_SHARE_REPLY_SEES_MS = 30_000;

/** The shared screen as the gateway takes it, for a glance or a call's turn. */
export type ScreenFramesBody = { image: string; history_image?: string; history_timestamps?: number[] };

const UNAVAILABLE: Record<string, string> = {
  vision_not_configured: 'No vision model is set up, so the call cannot see the shared screen.',
  remote_vision_not_allowed: 'The screen picture would go to a remote model; allow remote vision for a shared screen in Settings → Assistant & Chat → Desktop Companion ("Allow a remote vision provider to see a screen shared in a call") to share it in a call.',
  vision_unavailable: 'The vision model is unavailable, so the call cannot see the shared screen.',
};

let lastGlance: { sessionId: string; at: number; replySees: boolean } | null = null;

export function screenShared(): boolean {
  return assistantContextStore.getState().desktopShare !== null;
}

/** A glance for this chat answered lately that the call's own model sees the screen. */
function replySees(sessionId: string): boolean {
  return Boolean(lastGlance && lastGlance.sessionId === sessionId && lastGlance.replySees
    && Date.now() - lastGlance.at < SCREEN_SHARE_REPLY_SEES_MS);
}

function glanceOnSpeech(): void {
  const sessionId = liveConversationStore.getState().sessionId;
  if (!sessionId || !screenShared() || replySees(sessionId)) return;
  const recent = lastGlance && lastGlance.sessionId === sessionId && Date.now() - lastGlance.at < SCREEN_SHARE_MIN_GLANCE_MS;
  if (!recent) void glanceScreenShare(sessionId);
}

async function screenFrames(share: DesktopShareSession): Promise<ScreenFramesBody | null> {
  let burst: ScreenBurst;
  try {
    burst = await share.capture.buildBurst(SCREEN_SHARE_LONGEST_SIDE);
  } catch {
    return null;  // the share has no frame yet, or is ending
  }
  return burst.historyImage
    ? { image: burst.image, history_image: burst.historyImage, history_timestamps: burst.historyTimestamps }
    : { image: burst.image };
}

/**
 * Sends the shared screen (now and the seconds before) for this chat's next spoken turn. Returns whether the call can
 * see it: it is being described, or the call's own model sees it.
 */
export async function glanceScreenShare(sessionId: string): Promise<boolean> {
  const share = assistantContextStore.getState().desktopShare;
  if (!share) return false;
  // Marked before the frames are built, so a second speech event meanwhile does not glance again.
  const glance = { sessionId, at: Date.now(), replySees: false };
  lastGlance = glance;
  const body = await screenFrames(share);
  if (!body) {
    if (lastGlance === glance) lastGlance = null;
    return false;
  }
  let status: string;
  try {
    const data = await unwrap(api.POST('/api/chat/sessions/{session_id}/screen/glance', {
      params: { path: { session_id: sessionId } },
      body,
    }));
    status = data.status;
  } catch (error) {
    if (lastGlance === glance) lastGlance = null;
    reportLiveCallFailure('screen_glance', { status: failureStatus(error) });
    return false;
  }
  if (status === 'reply_sees') {
    if (lastGlance === glance) lastGlance = { ...glance, at: Date.now(), replySees: true };
    return true;
  }
  const unavailable = UNAVAILABLE[status];
  if (unavailable) {
    // A share started while this answer was on its way is another share; this answer is not about it.
    if (assistantContextStore.getState().desktopShare !== share) return false;
    // The call cannot see the screen: sharing stops rather than going on unseen, and says why.
    stopDesktopShare({ resetStatus: false });
    assistantContextStore.update({ desktopStatus: unavailable });
    return false;
  }
  return true;
}

/**
 * The fields a call's spoken turn adds while the screen is shared. A chat without a recent glance sends one first, so
 * the turn finds a description being made. Only when the call's own model sees pictures does the turn carry the
 * screen itself (`screen_frames`).
 */
export async function screenShareTurnFields(
  sessionId: string,
): Promise<{ screen_shared?: true; screen_frames?: ScreenFramesBody }> {
  if (!screenShared()) return {};
  const fresh = lastGlance && lastGlance.sessionId === sessionId && Date.now() - lastGlance.at < SCREEN_SHARE_TURN_FRESH_MS;
  if (!fresh && !replySees(sessionId)) await glanceScreenShare(sessionId);
  const share = assistantContextStore.getState().desktopShare;
  if (!share) return {};
  if (!replySees(sessionId)) return { screen_shared: true };
  const frames = await screenFrames(share);
  return frames ? { screen_shared: true, screen_frames: frames } : { screen_shared: true };
}

export function initializeLiveCallScreenShare(): () => void {
  window.addEventListener(ASSISTANT_LIVE_VOICE_USER_SPEECH_EVENT, glanceOnSpeech);
  window.addEventListener(ASSISTANT_LIVE_VOICE_CALL_START_EVENT, glanceOnSpeech);
  return () => {
    window.removeEventListener(ASSISTANT_LIVE_VOICE_USER_SPEECH_EVENT, glanceOnSpeech);
    window.removeEventListener(ASSISTANT_LIVE_VOICE_CALL_START_EVENT, glanceOnSpeech);
    lastGlance = null;
  };
}

export function resetLiveCallScreenShareForTests(): void {
  lastGlance = null;
}
