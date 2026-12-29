import type { LiveVoiceTranscriptState } from '../workspace';
import type { ChatMessage } from './chatbotWorkspaceModel';
import type { LiveChatMessage } from './LiveChatFullscreenShell';
import { chatMessageText } from './generative-ui/chatMessageProjection';

/** Reading chat messages for display: attachments and times. */
export const MAX_CHAT_IMAGE_ATTACHMENTS = 8;
export const SUPPORTED_CHAT_IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);

export function formatMessageTime(value: string): string { if (value.includes('T')) return value.slice(11, 16); return value; }
export function chatImageDataUrls(metadata?: Record<string, unknown>): string[] {
  const candidates: unknown[] = [];
  if (Array.isArray(metadata?.image_data_urls)) candidates.push(...metadata.image_data_urls);
  if (metadata?.image_data_url) candidates.unshift(metadata.image_data_url);
  const images: string[] = [];
  for (const value of candidates) {
    if (typeof value !== 'string') continue;
    if (![...SUPPORTED_CHAT_IMAGE_TYPES].some((mimeType) => value.startsWith(`data:${mimeType};base64,`))) continue;
    if (!images.includes(value)) images.push(value);
    if (images.length >= MAX_CHAT_IMAGE_ATTACHMENTS) break;
  }
  return images;
}
export function chatTextAttachment(metadata?: Record<string, unknown>): { filename: string; mimeType: string } | null { const value = metadata?.text_attachment; if (!value || typeof value !== 'object' || Array.isArray(value)) return null; const attachment = value as Record<string, unknown>; const filename = typeof attachment.filename === 'string' ? attachment.filename.trim() : ''; const mimeType = typeof attachment.mime_type === 'string' ? attachment.mime_type.trim() : ''; const text = typeof attachment.text === 'string' ? attachment.text : ''; return filename && mimeType && text ? { filename, mimeType } : null; }

/** What the chat says when an Agent run starts; the run card under it shows the progress and the answer. */
export const AGENT_RUN_STARTED_TEXT = "On it. I'm working on this now, and you'll see my progress and the answer below.";
// Earlier start messages, still stored in chats: they named the profile and run id and spoke of durability.
const EARLIER_AGENT_RUN_STARTED = /^(?:Queued [\w-]+ Agent run [\w-]+\. I'll keep the run durable; send another Agent-mode message to steer it\.|On it: I started a [\w ]+ Agent run\. Its progress and answer appear below; send another Agent-mode message to change course\.)$/;

/** A message's text as the transcript shows it: an earlier Agent run start message reads as today's. */
export function chatMessageDisplayContent(message: { role: string; content: string; metadata?: Record<string, unknown> }): string {
  const run = message.metadata?.agent_run;
  const startsRun = message.role === 'assistant'
    && Boolean(run) && typeof run === 'object' && typeof (run as Record<string, unknown>).run_id === 'string';
  return startsRun && EARLIER_AGENT_RUN_STARTED.test(message.content.trim()) ? AGENT_RUN_STARTED_TEXT : message.content;
}

/** The newer of the send result and the queried session, never another session than the selected one. */
export function selectFreshChatSession<T extends { id?: string; message_count?: number; messages?: unknown[] } | null | undefined>(
  mutationSession: T,
  queriedSession: T,
): T {
  if (!mutationSession) return queriedSession;
  if (!queriedSession) return mutationSession;
  // A mutation result remains available after the user switches sessions.
  // It must never replace the newly selected session, even when it is newer.
  if (mutationSession.id !== queriedSession.id) return queriedSession;
  const mutationCount = mutationSession.message_count ?? mutationSession.messages?.length ?? 0;
  const queryCount = queriedSession.message_count ?? queriedSession.messages?.length ?? 0;
  if (queryCount !== mutationCount) return queryCount > mutationCount ? queriedSession : mutationSession;

  // Some responses carry the total message_count but only a partial messages
  // projection. When the reported counts tie, prefer the snapshot that can
  // actually render more of the transcript.
  const mutationMessageLength = mutationSession.messages?.length ?? 0;
  const queryMessageLength = queriedSession.messages?.length ?? 0;
  return queryMessageLength >= mutationMessageLength ? queriedSession : mutationSession;
}

/** Who spoke a reply on a call with guests, as the server recorded it; null for a reply without a scene. */
export function sceneSpeakerName(metadata: unknown): string | null {
  if (!metadata || typeof metadata !== 'object') return null;
  const name = (metadata as { speaker_name?: unknown }).speaker_name;
  return typeof name === 'string' && name.trim() ? name.trim() : null;
}

/** Immersive Live Chat shows the chat when it has messages, the live transcript otherwise. */
export function liveChatMessagesFor(messages: ChatMessage[], transcript: LiveVoiceTranscriptState): LiveChatMessage[] {
  if (messages.length) {
    return messages.map((message) => ({
      id: message.id,
      role: message.role === 'user' ? 'user' : message.role === 'assistant' ? 'assistant' : 'system',
      // Replies with generative UI show their text projection, never block JSON (GUI-6.3).
      text: chatMessageText(message),
      timestamp: message.created_at,
      speaker: message.role === 'assistant' ? sceneSpeakerName(message.metadata) : null,
    }));
  }
  const rows: LiveChatMessage[] = transcript.rows.map((row) => ({
    id: row.id,
    role: row.speaker === 'You' ? 'user' : 'assistant',
    text: row.text,
    timestamp: row.at,
  }));
  if (transcript.delivery) {
    rows.push({ id: 'live-voice-delivery', role: 'assistant', text: transcript.delivery.text, timestamp: null });
  }
  return rows;
}
