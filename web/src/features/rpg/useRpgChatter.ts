import { useCallback, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useLiveCallOpen } from '../assistant';
import { rpgChatterClient, type RpgChatterConversation } from './api/rpgChatterClient';
import { createRpgChatterPlayer, type RpgChatterPlayer, type RpgChatterShown } from './rpgChatterPlayer';
import { chatterEvery, useRpgChatterSettings, type RpgChatterEvery } from './rpgChatterSettings';
import { chatterQueryKey, chatterTrouble, useRpgChatterView } from './rpgChatterView';
import { useRpgPresence } from './rpgPresence';
import { onRpgTab, tellRpgTabs } from './rpgTabs';
import { useRpgTurnUiEntries } from './rpgTurnUiStore';
import { speakChatter, stopSpeaking, useRpgSpeaking } from './rpgVoices';

/** Why it is quiet, when the people here are the reason. */
const QUIET: Record<string, string> = {
  no_one: 'No two people here are free to talk just now.',
  resting: 'The people near you have talked themselves out for now.',
};

/** What the play screen knows that the card doesn't. */
export interface RpgChatterScene {
  /** Where the hero is: a new place is heard from soon. */
  place: string;
  /** The newest turn in the story. */
  moment: string;
  /** A turn is on its way, or a fight is on. */
  busy: boolean;
  /** The player is about to join what was said (npc-chatter.md, 6): the two wait for them. */
  joining?: boolean;
}

export interface RpgChatter {
  /** The choice that holds here. */
  every: RpgChatterEvery;
  shown: RpgChatterShown | null;
  /** Nothing has happened since it was shown: it can still be joined. */
  joinable: boolean;
  /** The last conversations here, newest first, as far as this tab showed them; not the one on screen. */
  earlier: RpgChatterConversation[];
  announce: boolean;
  /** What the card says while nobody talks: why, when something keeps them from it. */
  quiet: string;
}

/**
 * People near the hero talking in passing (docs/rpg/design/npc-chatter.md): when, and what is shown of it. It waits
 * while the player has something else to attend to (section 2), and nothing it shows is the campaign's.
 */
export function useRpgChatter(sessionId: string, scene: RpgChatterScene, talkComing: boolean): RpgChatter {
  const queryClient = useQueryClient();
  const settings = useRpgChatterSettings();
  const view = useRpgChatterView(sessionId);
  const every = view ? chatterEvery(settings.every, view.ceiling !== null) : 'off';
  const { hidden, idle, typing } = useRpgPresence();
  const callOpen = useLiveCallOpen();
  const speaking = useRpgSpeaking();
  const entries = useRpgTurnUiEntries(sessionId);
  const writing = entries.some((entry) => entry.status === 'pending' || entry.status === 'optimistic');
  const rollOffered = entries.some((entry) => entry.status === 'offered');
  const [shown, setShown] = useState<RpgChatterShown | null>(null);
  const [since, setSince] = useState('');  // the newest turn when what is on screen was said
  const [none, setNone] = useState({ reason: '', moment: '' });  // why the last one asked for didn't come
  const moment = useRef(scene.moment);
  const cutShort = useRef(new Map<number, number>());  // the lines shown of each conversation here: the rest was dropped
  const player = useRef<RpgChatterPlayer | null>(null);
  const read = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: chatterQueryKey(sessionId) });
  }, [queryClient, sessionId]);

  useEffect(() => {
    const made = createRpgChatterPlayer({
      make: rpgChatterClient.make,
      now: rpgChatterClient.now,
      say: speakChatter,
      hush: () => stopSpeaking('chatter'),
      onChange: (next) => {
        if (next) cutShort.current.set(next.conversation.id, next.lines);
        if (next?.live) setSince(moment.current);
        setShown(next);
      },
      onOver: (reason) => {
        setNone({ reason, moment: moment.current });
        read();
      },
    });
    player.current = made;
    const letGo = onRpgTab((message) => {
      if (message.first === 'voice' || message.sessionId === sessionId) made.interrupt();
    });
    // A tab closed or reloaded unmounts nothing: the one being written is stopped here. A page brought back goes on.
    const leaving = () => made.interrupt();
    window.addEventListener('pagehide', leaving);
    return () => {
      window.removeEventListener('pagehide', leaving);
      letGo();
      made.close();
      player.current = null;
      setShown(null);
    };
  }, [read, sessionId]);

  const turn = scene.busy || writing;
  const first = turn || Boolean(scene.joining) || callOpen || (speaking !== null && speaking.owner !== 'chatter');
  const waits = hidden || idle || rollOffered || talkComing || (typing && Boolean(view?.model.local));
  useEffect(() => {
    if (turn) tellRpgTabs({ first: 'turn', sessionId });
  }, [sessionId, turn]);
  useEffect(read, [read, scene.moment, scene.place]);  // the conversations of the place the hero is at
  useEffect(() => {
    moment.current = scene.moment;
    player.current?.update({
      sessionId, placeId: scene.place, moment: scene.moment, everyMs: every === 'off' ? 0 : Number(every) * 1000,
      first, waits, aloud: settings.aloud,
    });
  }, [every, first, read, scene.moment, scene.place, sessionId, settings.aloud, waits]);

  const earlier = (view?.recent ?? [])
    .filter((conversation) => conversation.id !== shown?.conversation.id)
    .map((conversation) => ({
      ...conversation, lines: conversation.lines.slice(0, cutShort.current.get(conversation.id) ?? conversation.lines.length),
    }))
    .reverse();
  const joinable = shown !== null && !turn && !scene.joining && since === scene.moment;
  const quiet = chatterTrouble(view) || (none.moment === scene.moment && QUIET[none.reason]) || 'No one near you is talking just now.';
  return { every, shown, joinable, earlier, announce: settings.announce, quiet };
}
