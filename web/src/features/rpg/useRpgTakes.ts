import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { rpgTakesClient, type RpgTakes } from './api/rpgTakesClient';
import type { RpgNarrationStyle } from './rpgNarrationStyle';
import type { RpgVisibleResponseV2 } from './rpgTurnEntries';
import { showRpgTurnTelling } from './rpgTurnUiStore';

const LOST = 'The new take was lost on its way; ask again.';

export interface RpgTakesState {
  takes: RpgTakes | undefined;
  /** A take is being written, here or in another window. */
  writing: boolean;
  message: string;
  ask: (style: RpgNarrationStyle) => void;
  choose: (take: number) => void;
}

/**
 * The tellings of the latest turn, and how another is asked for (takes-inspector-pacing-settings.md, part 1). A new
 * take comes on a stream of its own, and the one the player leaves showing is the turn's narration from then on: it
 * is chosen as it arrives, and the story's entry and the campaign's recent interactions both take its words.
 */
export function useRpgTakes(sessionId: string, turnId: string): RpgTakesState {
  const queryClient = useQueryClient();
  const [asking, setAsking] = useState(false);
  const [message, setMessage] = useState('');
  const source = useRef<EventSource | null>(null);
  const key = ['feature', 'rpg', 'takes', sessionId, turnId];
  const takes = useQuery({
    queryKey: key,
    queryFn: () => rpgTakesClient.of(sessionId, turnId),
    retry: false,
    // One being written elsewhere (another window, or before this page was loaded) is looked for until it is done.
    refetchInterval: (query) => (!asking && query.state.data?.reason === 'take_being_written' ? 3_000 : false),
  });
  useEffect(() => () => source.current?.close(), [sessionId, turnId]);

  const refused = (error: unknown) => {
    setMessage(error instanceof Error ? error.message : LOST);
    void queryClient.invalidateQueries({ queryKey: key });
  };
  const show = async (take: number) => {
    const chosen = await rpgTakesClient.choose(sessionId, turnId, take);
    queryClient.setQueryData(key, chosen);
    const words = chosen.takes.find((row) => row.take === chosen.chosen)?.visible_response;
    if (words) showRpgTurnTelling(sessionId, turnId, words as RpgVisibleResponseV2);
    void queryClient.invalidateQueries({ queryKey: ['feature', 'rpg', 'session', sessionId] });
  };

  const choose = (take: number) => {
    setMessage('');
    show(take).catch(refused);
  };
  const ask = (style: RpgNarrationStyle) => {
    setMessage('');
    setAsking(true);
    rpgTakesClient.ask(sessionId, turnId, style).then((asked) => {
      const stream = new globalThis.EventSource(asked.stream_path);
      source.current = stream;
      const done = () => {
        stream.close();
        setAsking(false);
      };
      stream.addEventListener('take.final', () => {
        stream.close(); // first: the server ends the stream here, which an open one reports as an error
        show(asked.take).catch(refused).finally(() => setAsking(false));
      });
      stream.addEventListener('take.refused', (event) => {
        const said = (JSON.parse((event as MessageEvent<string>).data) as { message?: unknown }).message;
        done();
        refused(new Error(typeof said === 'string' && said ? said : LOST));
      });
      stream.addEventListener('error', () => {
        done();
        refused(new Error(LOST));
      });
    }).catch((error: unknown) => {
      setAsking(false);
      refused(error);
    });
  };
  return { takes: takes.data, writing: asking || takes.data?.reason === 'take_being_written', message, ask, choose };
}
