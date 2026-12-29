import { useState } from 'react';
import type { RpgChatterConversation } from './api/rpgChatterClient';
import type { RpgChatterShown } from './rpgChatterPlayer';
import { setRpgChatterWhole, useRpgChatterSettings } from './rpgChatterSettings';
import { Initial, tints } from './RpgTalkFaces';
import type { RpgJoinedChatter } from './useRpgAddressee';
import './RpgChatter.css';

function names(conversation: RpgChatterConversation): string {
  return conversation.speakers.map((speaker) => speaker.name).join(' and ');
}

function Line({ conversation, index }: { conversation: RpgChatterConversation; index: number }) {
  const line = conversation.lines[index];
  const tint = tints(conversation.speakers.map((speaker) => speaker.npc_id));
  return (
    <>
      <Initial name={line.name} tint={tint[line.npc_id]} />
      <strong>{line.name}</strong>
      <span className="rpg-talk-words">{line.text}</span>
    </>
  );
}

/**
 * Who is talking in passing just now (docs/rpg/design/npc-chatter.md, 6), a line at a time, in a space that keeps its
 * height so nothing under it moves; or, if the player asks for it, all that was said so far, growing as they talk. A screen reader isn't read the lines; it can be told once that a conversation has
 * begun. On a phone it is one line with the latest words, which opens on a tap.
 */
export function RpgChatterNow({ shown, announce, onJoin, onListen, quiet }: {
  shown: RpgChatterShown | null;
  /** Said while nobody talks. */
  quiet: string;
  announce: boolean;
  /** Join in: said to the one who spoke last, with as much of it as was shown. None when it can't be joined. */
  onJoin?: (addressee: string, chatter: RpgJoinedChatter) => void;
  /** Listen closer to two who lower their voices (undertakings.md, 8): shown with code's cue, never the writer's. */
  onListen?: (speakers: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const { whole } = useRpgChatterSettings();
  const line = shown?.conversation.lines[shown.lines - 1];
  return (
    <div className="rpg-chatter" data-live={shown?.live || undefined} data-open={open || undefined}>
      <button aria-expanded={open} className="rpg-chatter-strip" onClick={() => setOpen(!open)} type="button">
        {line ? <><strong>{line.name}</strong> {line.text}</> : quiet}
      </button>
      <div className="rpg-chatter-now">
        {shown && line ? (
          <>
            <p className="rpg-talk-when rpg-chatter-who">
              <span>{names(shown.conversation)}</span>
              {onJoin ? (
                <button className="rpg-chatter-join" title={`Say something to ${line.name}`} type="button"
                  onClick={() => onJoin(line.npc_id, { id: shown.conversation.id, lines: shown.lines })}>Join in</button>
              ) : null}
            </p>
            {shown.conversation.cue ? (
              <p className="rpg-chatter-cue">
                <em>{shown.conversation.cue}</em>
                {onListen ? (
                  <button className="rpg-talk-listen" type="button"
                    onClick={() => onListen(shown.conversation.speakers.map((speaker) => speaker.npc_id))}>Listen closer</button>
                ) : null}
              </p>
            ) : null}
            {whole ? (
              <ol aria-label={names(shown.conversation)} className="rpg-talk-lines">
                {shown.conversation.lines.slice(0, shown.lines).map((_line, index) => (
                  <li className="rpg-talk-line motion-live-in" key={`${shown.conversation.id}:${index}`}>
                    <Line conversation={shown.conversation} index={index} />
                  </li>
                ))}
              </ol>
            ) : (
              <p className="rpg-talk-line motion-live-in" key={`${shown.conversation.id}:${shown.lines}`}>
                <Line conversation={shown.conversation} index={shown.lines - 1} />
              </p>
            )}
            <button aria-expanded={whole} className="rpg-chatter-whole" onClick={() => setRpgChatterWhole(!whole)} type="button">
              {whole ? 'Show only the last line' : 'Show the whole conversation'}
            </button>
          </>
        ) : <p className="rpg-talk-quiet">{quiet}</p>}
      </div>
      {announce ? (
        <p aria-live="polite" className="visually-hidden" role="status">
          {shown?.live ? 'Two people are talking nearby' : ''}
        </p>
      ) : null}
    </div>
  );
}

/** The last conversations here, folded. They are kept for a while and never go into the Journal. */
export function RpgChatterEarlier({ conversations }: { conversations: RpgChatterConversation[] }) {
  if (!conversations.length) return null;
  return (
    <details className="rpg-chatter-earlier">
      <summary>Earlier</summary>
      <ul className="rpg-list-stack">
        {conversations.map((conversation) => (
          <li key={conversation.id}>
            <ol aria-label={names(conversation)} className="rpg-talk-lines">
              {conversation.lines.map((_line, index) => (
                <li className="rpg-talk-line" key={index}><Line conversation={conversation} index={index} /></li>
              ))}
            </ol>
          </li>
        ))}
      </ul>
    </details>
  );
}
