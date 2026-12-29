import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useLiveCallOpen } from '../assistant';
import { handlingOf } from './rpgAnimal';
import { RpgBuildOffers } from './RpgBuildOffers';
import { rpgTalkClient, type RpgAroundYouState, type RpgListenTarget, type RpgTalkThread } from './api/rpgTalkClient';
import { RpgChatterEarlier, RpgChatterNow } from './RpgChatter';
import { RpgContest } from './RpgContest';
import { Initial, tints } from './RpgTalkFaces';
import { isUnread, markRead } from './rpgTalkRead';
import type { RpgJoinedChatter } from './useRpgAddressee';
import { useRpgChatter, type RpgChatterScene } from './useRpgChatter';
import './RpgAroundYou.css';

/** How often the strip reads again while a thread's lines are still being written. */
export const PENDING_REFETCH_MS = 4000;

export function aroundYouQueryKey(sessionId: string) {
  return ['feature', 'rpg', 'around-you', sessionId] as const;
}

/** Re-read every few seconds while a thread the player can see is still waiting for its lines; else not at all. */
export function aroundYouRefetch(state: RpgAroundYouState | undefined): number | false {
  return (state?.threads ?? []).some((thread) => thread.state === 'pending') ? PENDING_REFETCH_MS : false;
}

function clock(minute: number): string {
  const inDay = ((minute % 1440) + 1440) % 1440;
  return `${String(Math.floor(inDay / 60)).padStart(2, '0')}:${String(inDay % 60).padStart(2, '0')}`;
}

/** The gist without an opening that only says who talks to whom: their names stand over it. */
export function gistUnderNames(thread: RpgTalkThread): string {
  const lead = thread.speakers.find((speaker) => speaker.id === thread.lead_speaker)?.name;
  const other = thread.speakers.find((speaker) => speaker.id !== thread.lead_speaker)?.name;
  const opening = [`${lead} tells ${other}: `, `${lead} and ${other} talk among themselves: `]
    .find((words) => thread.gist.startsWith(words));
  if (!opening) return thread.gist;
  const rest = thread.gist.slice(opening.length);
  return rest.charAt(0).toUpperCase() + rest.slice(1);
}

/** A thread's lines, each under its speaker's name, or its gist while they are written, or for good. */
export function RpgTalkLines({ thread }: { thread: RpgTalkThread }) {
  const names = Object.fromEntries(thread.speakers.map((speaker) => [speaker.id, speaker.name]));
  const tint = tints(thread.speakers.map(({ id }) => id));
  if (thread.state === 'written' && thread.lines.length) {
    return (
      <ol className="rpg-talk-lines">
        {thread.lines.map((line, index) => {
          const name = names[line.speaker] ?? line.speaker;
          return (
            <li className="rpg-talk-line" key={`${thread.id}:${index}`}>
              <Initial name={name} tint={tint[line.speaker]} />
              <strong>{name}</strong>
              <span className="rpg-talk-words">{line.text}</span>
            </li>
          );
        })}
      </ol>
    );
  }
  return (
    <p className="rpg-talk-gist">
      {gistUnderNames(thread)}
      {thread.state === 'pending' ? <span className="rpg-talk-waiting"> (listening…)</span> : null}
    </p>
  );
}

function Marks({ thread }: { thread: RpgTalkThread }) {
  const marked = thread.work || thread.lead === 'pending' || thread.lead === 'story';
  return marked ? <span className="rpg-talk-flag" title="This may lead to work" aria-label="may lead to work">⚑</span> : null;
}

/** A conversation's row, which opens it: who talks, whether there is something new, and the start of what it is about. */
function TalkRow({ thread, open, unread, onToggle }: {
  thread: RpgTalkThread; open: boolean; unread: boolean; onToggle: () => void;
}) {
  const tint = tints(thread.speakers.map(({ id }) => id));
  return (
    <button aria-expanded={open} className="rpg-talk-row" onClick={onToggle} type="button">
      <span className="rpg-talk-faces">
        {thread.speakers.map((speaker) => <Initial key={speaker.id} name={speaker.name} tint={tint[speaker.id]} />)}
      </span>
      <span className="rpg-talk-names">
        <strong>{thread.speakers.map((speaker) => speaker.name).join(' and ')}</strong>
        {unread ? <span className="rpg-talk-unread" role="img" aria-label="unread" /> : null}
        <Marks thread={thread} />
      </span>
      <span aria-hidden="true" className="rpg-talk-chevron">›</span>
      {open ? null : <span className="rpg-talk-row-gist">{gistUnderNames(thread)}</span>}
    </button>
  );
}

interface RpgAroundYouProps {
  sessionId: string;
  /** What the play screen knows, for people talking in passing (npc-chatter.md): none without it. */
  scene?: RpgChatterScene;
  /** Join in (ambient-talk.md, 6): a talk turn to the thread's lead, or to the other speaker. */
  onJoin?: (thread: RpgTalkThread, addressee: string) => void;
  /** Join in (npc-chatter.md, 6): a talk turn to the one who spoke last, who knows what was shown of it. */
  onJoinChatter?: (addressee: string, chatter: RpgJoinedChatter) => void;
  /** Plays a thread's written lines in its speakers' voices (Q-442); only when the player presses it. */
  onPlay?: (thread: RpgTalkThread) => void;
  /** Listen closer (undertakings.md, 8): a turn, to a thread of two with a plan or to the two lowering their voices. */
  onListen?: (target: RpgListenTarget) => Promise<string>;
  /** Plays a card as a turn: one of the fair's contest, or a try at the beast being won (living-nature.md, 8). Absent
   * while a turn is under way. */
  onCardAction?: (command: string, card: Record<string, unknown>) => void;
  /** Puts a line in the composer, where its card can't be played. */
  onSelectCommand?: (command: string) => void;
}

const NO_SCENE: RpgChatterScene = { place: '', moment: '', busy: true };

/**
 * "Around you" (docs/rpg/design/ambient-talk.md, 5): the conversations going on where the hero is, under the hero's
 * card, or that it is quiet. At its top is who talks in passing just now (npc-chatter.md, 6), which gives the hero
 * nothing. It never opens on its own and never takes focus; reading a thread changes nothing in the campaign.
 */
export function RpgAroundYou({
  sessionId, onCardAction, onJoin, onJoinChatter, onListen, onPlay, onSelectCommand, scene = NO_SCENE,
}: RpgAroundYouProps) {
  const state = useQuery({
    queryKey: aroundYouQueryKey(sessionId),
    queryFn: () => rpgTalkClient.aroundYou(sessionId),
    enabled: Boolean(sessionId),
    refetchInterval: (query) => aroundYouRefetch(query.state.data as RpgAroundYouState | undefined),
  });
  const callOpen = useLiveCallOpen();  // never read aloud during a live call (Q-442)
  const [openId, setOpenId] = useState('');
  const [, setReadTick] = useState(0);  // a mark changed: draw the dots again
  const [refused, setRefused] = useState('');  // why listening closer couldn't be done, in the game's words
  const listen = onListen ? (target: RpgListenTarget) => {
    setRefused('');
    void onListen(target).then(setRefused);
  } : undefined;
  const strip = state.data;
  const threads = strip?.shown ? strip.threads ?? [] : [];
  // Talk that matters goes first: none in passing while its lines are still being written.
  const chatter = useRpgChatter(sessionId, scene, threads.some((thread) => thread.state === 'pending'));
  const chats = chatter.every !== 'off';
  const contest = strip?.contest;
  const signs = strip?.signs ?? [];
  const handling = handlingOf(strip?.handling);
  if (!strip?.shown && !chats && !contest && !signs.length && !handling) return null;
  // Said, not left out: with no card at all, a quiet room looks the same as one where nothing works.
  const quiet = !threads.length && !chatter.shown && !contest && !signs.length && !handling;
  const toggle = (thread: RpgTalkThread) => {
    markRead(sessionId, thread.id, thread.lines.length);  // on closing too: lines that came while it was open are seen
    setReadTick((tick) => tick + 1);
    setOpenId(openId === thread.id ? '' : thread.id);
  };
  return (
    <section className={`rpg-card rpg-around-you${quiet ? ' rpg-around-you-quiet' : ''}`} aria-label="Around you"
      data-chatter={chats ? 'on' : undefined}>
      <header className="rpg-around-you-heading">
        <p className="eyebrow">Around you</p>
        {chats ? (
          <details className="rpg-around-you-help">
            <summary aria-label="What is shown here">?</summary>
            <p>People chat in passing: it gives you nothing and changes nothing. A conversation in the list below is one
              you learn from, and ⚑ marks one that may lead to work.</p>
          </details>
        ) : null}
      </header>
      {signs.length ? (
        <ul aria-label="Signs in the land" className="rpg-land-signs">
          {signs.map((sign) => <li key={sign}>{sign}</li>)}
        </ul>
      ) : null}
      {handling ? (
        <div aria-label={`Winning the ${handling.name}`} className="rpg-handling" role="group">
          <p><strong>The {handling.name}</strong> {handling.far}</p>
          {handling.waits ? <p>{handling.waits}</p> : null}
          {onSelectCommand ? (
            <RpgBuildOffers label={`Go on with the ${handling.name}`} offers={handling.offers} onCardAction={onCardAction}
              onSelectCommand={onSelectCommand} />
          ) : null}
        </div>
      ) : null}
      {contest ? <RpgContest contest={contest} onCardAction={onCardAction} /> : null}
      {chats ? <RpgChatterNow announce={chatter.announce} onJoin={chatter.joinable ? onJoinChatter : undefined}
        onListen={chatter.joinable && listen ? (speakers) => listen({ speakers }) : undefined}
        quiet={chatter.quiet} shown={chatter.shown} /> : null}
      {refused ? <p className="rpg-talk-refused" role="alert">{refused}</p> : null}
      {quiet && !chats ? (
        <p className="rpg-talk-quiet">No one near you is talking just now. As time passes, what you overhear shows here.</p>
      ) : null}
      {threads.length ? (
        <ul className="rpg-list-stack">
          {threads.map((thread) => {
            const open = openId === thread.id;
            const unread = !open && isUnread(sessionId, thread.id, thread.lines.length);
            const [lead, other] = [thread.speakers.find((speaker) => speaker.id === thread.lead_speaker),
              thread.speakers.find((speaker) => speaker.id !== thread.lead_speaker)];
            return (
              <li className="rpg-talk-thread" key={thread.id}>
                <TalkRow onToggle={() => toggle(thread)} open={open} thread={thread} unread={unread} />
                {open ? (
                  <div className="rpg-talk-open">
                    <p className="rpg-talk-when">{thread.place_name} · {clock(thread.minute)}</p>
                    <RpgTalkLines thread={thread} />
                    <div className="rpg-talk-actions">
                      {onPlay && thread.state === 'written' && thread.lines.length ? (
                        <button disabled={callOpen} onClick={() => onPlay(thread)}
                          title={callOpen ? 'Not during a live call' : 'Hear it in their voices'} type="button">Play</button>
                      ) : null}
                      {listen && thread.listen ? (
                        <button className="rpg-talk-listen" onClick={() => listen({ conversation_id: thread.id })}
                          title="Try to catch more of it: they may notice" type="button">Listen closer</button>
                      ) : null}
                      {onJoin && lead && !thread.hushed ? <button className="rpg-talk-join" onClick={() => onJoin(thread, lead.id)} type="button">Join in</button> : null}
                      {onJoin && other && !thread.hushed ? (
                        <button onClick={() => onJoin(thread, other.id)} type="button">Speak to {other.name}</button>
                      ) : null}
                    </div>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
      {chats ? <RpgChatterEarlier conversations={chatter.earlier} /> : null}
    </section>
  );
}

/**
 * The journal's *Overheard* (ambient-talk.md, 4): what the hero overheard, newest first, the conversations that gave
 * them something before those that didn't, with their lines where written. Read when it opens; read again while a
 * thread's lines are still being written. Lines that come late appear here; they never reopen a thread.
 */
export function RpgOverheard({ sessionId }: { sessionId?: string }) {
  const state = useQuery({
    queryKey: ['feature', 'rpg', 'overheard', sessionId],
    queryFn: () => rpgTalkClient.overheard(sessionId as string),
    enabled: Boolean(sessionId),
    refetchInterval: (query) => aroundYouRefetch({ threads: query.state.data as RpgTalkThread[] | undefined }),
  });
  const threads = state.data ?? [];
  return (
    <div aria-labelledby="rpg-overheard-tab" className="rpg-overheard" id="rpg-overheard-panel" role="tabpanel">
      {!threads.length ? (
        <p className="rpg-overheard-empty">Nothing overheard yet. What people say around you is kept here.</p>
      ) : (
        <ul className="rpg-list-stack">
          {threads.map((thread) => (
            <li className="rpg-talk-thread" key={thread.id}>
              <p className="rpg-talk-when">
                <strong>{thread.speakers.map((speaker) => speaker.name).join(' and ')}</strong>
                {' · '}{thread.place_name} · {clock(thread.minute)} <Marks thread={thread} />
              </p>
              <RpgTalkLines thread={thread} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
