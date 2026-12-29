import { memo, useLayoutEffect, useMemo, useRef } from 'react';
import type { components } from '../api/generated';
import { ChatResponseMetricsRow } from './chat-response-metrics-controller';
import { chatImageDataUrls, chatMessageDisplayContent, chatTextAttachment, formatMessageTime, sceneSpeakerName } from './chatMessageModel';
import { chatMessageSpeech } from './generative-ui/chatMessageProjection';
import { ChatUiRenderer } from './generative-ui/ChatUiRenderer';
import { parseChatUi } from './generative-ui/schema';
import type { ChatUiAction, ChatUiInteraction, ChatUiSubmission } from './generative-ui/uiActions';
import { LiveAgentToolProposalCard, liveAgentToolProposals } from './LiveAgentToolProposalCard';
import { isDeepResearchMessage, renderMarkdownHtml, renderResearchReportHtml } from './markdownRenderer';
import { OmnixRunCard } from './OmnixRunCard';
import { handleResearchReportAction } from './researchProgressController';
import { ResearchMessageDetails } from './ResearchProgressCard';

type ChatMessage = components['schemas']['ChatMessage'];
export type ChatMessageFeedback = 'liked' | 'disliked';

/** What a message's buttons do; Chat passes one stable object for every message. */
export type ChatMessageActions = {
  toggleFeedback: (messageId: string, feedback: ChatMessageFeedback) => void;
  copy: (message: ChatMessage) => void;
  play: (text: string) => void;
  stream: (message: ChatMessage) => void;
  toggleMenu: (messageId: string) => void;
  closeMenu: () => void;
  continueFrom: (message: ChatMessage) => void;
  openTools: () => void;
  /** A choices button: send its label as the user's message. */
  chooseUiOption: (text: string, action: ChatUiAction) => void;
  /** A form: put its filled template in the composer for the user to send. */
  fillComposerFromUi: (text: string, action: ChatUiAction) => void;
};

type ChatMessageItemProps = {
  message: ChatMessage;
  sessionId: string;
  feedback: ChatMessageFeedback | undefined;
  menuOpen: boolean;
  streaming: boolean;
  actions: ChatMessageActions;
  /** Whether this reply's widgets are active (the latest reply, nothing pending). */
  uiActive?: boolean;
  /** Earlier submissions to this reply's widgets, by block id (GUI-5.3). */
  uiSubmissions?: Record<string, ChatUiSubmission>;
  /** Who answers in this chat: the character's name, or the System Assistant. */
  speakerName?: string;
};

/** One message of the transcript; it re-renders only when its own props change (WP-9.5). */
export const ChatMessageItem = memo(function ChatMessageItem({ message, sessionId, feedback, menuOpen, streaming, actions, uiActive = false, uiSubmissions, speakerName = 'System Assistant' }: ChatMessageItemProps) {
  const research = isDeepResearchMessage(message.metadata);
  // What the transcript shows, copies and reads aloud (an earlier Agent run start message reads as today's).
  const shown = useMemo<ChatMessage>(() => {
    const content = chatMessageDisplayContent(message);
    return content === message.content ? message : { ...message, content };
  }, [message]);
  // Validated generative UI renders as components; anything else renders exactly as before.
  const ui = useMemo(
    () => message.role === 'assistant' && !research ? parseChatUi(message.metadata, message.content) : null,
    [message.content, message.metadata, message.role, research],
  );
  const html = useMemo(
    () => ui ? '' : research ? renderResearchReportHtml(shown.content, message.metadata) : renderMarkdownHtml(shown.content, message.metadata),
    [shown.content, message.metadata, research, ui],
  );
  const interaction = useMemo<ChatUiInteraction>(() => ({
    active: uiActive,
    submissions: uiSubmissions ?? {},
    choose: actions.chooseUiOption,
    fillComposer: actions.fillComposerFromUi,
  }), [actions, uiActive, uiSubmissions]);
  const images = chatImageDataUrls(message.metadata);
  const attachment = chatTextAttachment(message.metadata);
  const assistant = message.role === 'assistant';
  // A call guest's reply names the guest (companion 5.6); every other reply is the chat's own speaker's.
  const author = assistant ? sceneSpeakerName(message.metadata) ?? speakerName : message.role === 'user' ? 'You' : message.role;
  const streamLabel = streaming ? 'Stop streaming response audio' : 'Stream response audio';
  return (
    <article className={`assistant-chat-message ${message.role}`}>
      {message.role !== 'user' ? <span className="assistant-chat-avatar" aria-hidden="true" /> : null}
      <div className="assistant-chat-bubble">
        <header><strong>{author}</strong><time dateTime={message.created_at}>{formatMessageTime(message.created_at)}</time></header>
        {images.length ? (
          <div className="assistant-chat-message-images">
            {images.map((dataUrl, index) => <img className="assistant-chat-message-image" src={dataUrl} alt={index === 0 ? 'User-provided attachment' : `User-provided attachment ${index + 1}`} key={`${message.id}:image:${index}`} />)}
          </div>
        ) : null}
        {attachment ? <div className="assistant-chat-file-attachment"><strong>Attached file: {attachment.filename}</strong><small>{attachment.mimeType}</small></div> : null}
        {ui ? (
          <div
            className="assistant-message-content assistant-ui-reply"
            data-omnix-message-content="true"
            onClick={(event) => handleResearchReportAction(event.nativeEvent)}
            data-raw-content={message.content}
            data-message-id={message.id}
          >
            <ChatUiRenderer ui={ui} metadata={message.metadata} messageId={message.id} interaction={interaction} />
          </div>
        ) : (
          <div
            className={`assistant-message-content${research ? ' assistant-research-report-host' : ''}`}
            data-omnix-message-content="true"
            onClick={(event) => handleResearchReportAction(event.nativeEvent)}
            data-raw-content={shown.content}
            data-message-id={message.id}
            dangerouslySetInnerHTML={{ __html: html }}
          />
        )}
        {liveAgentToolProposals(message.metadata).map((proposal) => <LiveAgentToolProposalCard key={proposal.proposal_id} proposal={proposal} sessionId={sessionId} onOpenTools={actions.openTools} />)}
        <OmnixRunCard metadata={message.metadata} />
        {assistant ? <ChatResponseMetricsRow metadata={message.metadata} /> : null}
        {assistant ? (
          <div role="group" className="assistant-message-actions" aria-label="Assistant message actions">
            <button type="button" className={feedback === 'liked' ? 'active' : undefined} aria-label="Like response" aria-pressed={feedback === 'liked'} onClick={() => actions.toggleFeedback(message.id, 'liked')}>♡</button>
            <button type="button" className={feedback === 'disliked' ? 'active' : undefined} aria-label="Dislike response" aria-pressed={feedback === 'disliked'} onClick={() => actions.toggleFeedback(message.id, 'disliked')}>↯</button>
            <button type="button" aria-label="Copy response" onClick={() => actions.copy(shown)}>□</button>
            <button type="button" aria-label="Play response audio" onClick={() => actions.play(chatMessageSpeech(shown))}>▶</button>
            <button type="button" data-omnix-stream-audio="true" aria-label={streamLabel} title={streamLabel} aria-pressed={streaming} onClick={() => actions.stream(shown)}>{streaming ? '■' : '≋'}</button>
            <button type="button" aria-label="More response actions" aria-expanded={menuOpen} onClick={() => actions.toggleMenu(message.id)}>⋮</button>
            {menuOpen ? (
              <div className="assistant-message-action-menu" role="menu">
                <button type="button" role="menuitem" onClick={() => actions.copy(shown)}>Copy text</button>
                <button type="button" role="menuitem" onClick={() => { actions.closeMenu(); actions.play(chatMessageSpeech(shown)); }}>Play audio</button>
                <button type="button" role="menuitem" onClick={() => { actions.closeMenu(); actions.continueFrom(message); }}>Continue</button>
              </div>
            ) : null}
          </div>
        ) : null}
        {assistant ? <ResearchMessageDetails message={message} /> : null}
      </div>
    </article>
  );
});

/** One stable actions object that calls the latest handlers, so memoized messages do not re-render. */
export function useStableMessageActions(actions: ChatMessageActions): ChatMessageActions {
  const latest = useRef(actions);
  useLayoutEffect(() => {
    latest.current = actions;
  });
  return useMemo<ChatMessageActions>(() => ({
    toggleFeedback: (messageId, feedback) => latest.current.toggleFeedback(messageId, feedback),
    copy: (message) => latest.current.copy(message),
    play: (text) => latest.current.play(text),
    stream: (message) => latest.current.stream(message),
    toggleMenu: (messageId) => latest.current.toggleMenu(messageId),
    closeMenu: () => latest.current.closeMenu(),
    continueFrom: (message) => latest.current.continueFrom(message),
    openTools: () => latest.current.openTools(),
    chooseUiOption: (text, action) => latest.current.chooseUiOption(text, action),
    fillComposerFromUi: (text, action) => latest.current.fillComposerFromUi(text, action),
  }), []);
}
