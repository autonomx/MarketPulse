import { afterEach, describe, expect, it, vi } from 'vitest';
import { rpgChatterClient } from './rpgChatterClient';

const path = (input: RequestInfo | URL) => new URL(input instanceof Request ? input.url : String(input), 'http://localhost').pathname;

describe('rpgChatterClient', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('tells the server to stop when the one being written is no longer wanted, and only then', async () => {
    const asked: string[] = [];
    let answer: (response: Response) => void = () => undefined;
    vi.stubGlobal('fetch', vi.fn((input: RequestInfo | URL) => {
      asked.push(path(input));
      if (asked.at(-1)?.endsWith('/stop')) return Promise.resolve(Response.json({ ok: true }));
      return new Promise<Response>((resolve) => { answer = resolve; });
    }));
    const wanted = new AbortController();
    const first = rpgChatterClient.make('c1', wanted.signal);
    await vi.waitFor(() => expect(asked).toHaveLength(1));
    answer(Response.json({ ok: true, conversation: null, reason: 'no_one' }));
    await first;
    wanted.abort();  // it had answered: there is nothing to stop
    expect(asked).toEqual(['/api/rpg/sessions/c1/chatter']);

    const dropped = new AbortController();
    const second = rpgChatterClient.make('c1', dropped.signal).catch(() => undefined);
    await vi.waitFor(() => expect(asked).toHaveLength(2));
    dropped.abort();
    await vi.waitFor(() => expect(asked.at(-1)).toBe('/api/rpg/sessions/c1/chatter/stop'));
    answer(Response.json({ ok: true, conversation: null, reason: 'stopped' }));
    await second;
  });
});
