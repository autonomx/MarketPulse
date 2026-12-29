import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RpgChatterConversation } from './api/rpgChatterClient';
import {
  ARRIVING_MS, createRpgChatterPlayer, LINE_MS, lineMs, type RpgChatterPlayer, type RpgChatterShown, type RpgChatterSituation, type RpgSaid,
} from './rpgChatterPlayer';

const TALK: RpgChatterConversation = {
  id: 3, revision: 7, place_id: 'inn', thread: 0,
  speakers: [{ npc_id: 'npc:liora', name: 'Liora' }, { npc_id: 'npc:orik', name: 'Orik' }],
  lines: [
    { npc_id: 'npc:liora', name: 'Liora', text: 'You snored again.' },
    { npc_id: 'npc:orik', name: 'Orik', text: 'I never do.' },
    { npc_id: 'npc:liora', name: 'Liora', text: 'The wall shook.' },
  ],
};

const HERE: RpgChatterSituation = {
  sessionId: 'c1', placeId: 'inn', moment: 't1', everyMs: 60_000, first: false, waits: false, aloud: false,
};

const make = vi.fn();
const now = vi.fn();
let seen: (RpgChatterShown | null)[];
let player: RpgChatterPlayer;

function start(more: Partial<Parameters<typeof createRpgChatterPlayer>[0]> = {}) {
  player = createRpgChatterPlayer({ make, now, random: () => 0.5, onChange: (shown) => seen.push(shown), ...more });
}

const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const last = () => seen.at(-1);

describe('chatter\'s clock', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    seen = [];
    make.mockReset().mockResolvedValue({ ok: true, conversation: TALK, reason: '' });
    now.mockReset().mockResolvedValue({ ok: true, held: false, revision: 7 });
    start();
  });
  afterEach(() => {
    player.close();
    vi.useRealTimers();
  });

  it('is heard soon after arriving, then waits from the last line shown', async () => {
    player.update(HERE);
    await pass(ARRIVING_MS - 1);
    expect(make).not.toHaveBeenCalled();
    await pass(1);
    expect(make).toHaveBeenCalledTimes(1);
    expect(last()).toMatchObject({ lines: 1, live: true });
    await pass(LINE_MS);
    expect(last()).toMatchObject({ lines: 2, live: true });
    await pass(2 * LINE_MS);
    expect(last()).toMatchObject({ lines: 3, live: false });  // gone quiet, its last line left
    expect(now).toHaveBeenCalledTimes(3);  // asked before every line
    await pass(59_999);
    expect(make).toHaveBeenCalledTimes(1);
    await pass(1);
    expect(make).toHaveBeenCalledTimes(2);
  });

  it('varies the wait by a quarter, and shows a long line longer', async () => {
    let chance = 0;
    start({ random: () => chance });
    player.update({ ...HERE, everyMs: 10_000 });  // arriving: 7.5 s at the least
    await pass(7500);
    expect(make).toHaveBeenCalledTimes(1);
    chance = 1;
    await pass(3 * LINE_MS + 12_499);
    expect(make).toHaveBeenCalledTimes(1);
    await pass(1);
    expect(make).toHaveBeenCalledTimes(2);
    expect(lineMs('a'.repeat(100))).toBeGreaterThan(5000);
  });

  it('waits while it is told to, then begins its wait again', async () => {
    player.update({ ...HERE, waits: true });
    await pass(600_000);
    expect(make).not.toHaveBeenCalled();
    player.update(HERE);
    await pass(5000);
    player.update({ ...HERE, first: true });
    await pass(600_000);
    player.update(HERE);
    await pass(ARRIVING_MS - 1);
    expect(make).not.toHaveBeenCalled();
    await pass(1);
    expect(make).toHaveBeenCalledTimes(1);
  });

  it('a hold that only keeps new talk away lets the one going on finish', async () => {
    player.update(HERE);
    await pass(ARRIVING_MS);
    player.update({ ...HERE, waits: true });
    await pass(3 * LINE_MS);
    expect(last()).toMatchObject({ lines: 3, live: false });
    await pass(600_000);
    expect(make).toHaveBeenCalledTimes(1);
  });

  it('a turn in the middle ends it: the line stays, the rest is dropped', async () => {
    player.update(HERE);
    await pass(ARRIVING_MS + LINE_MS);
    player.update({ ...HERE, first: true });
    expect(last()).toMatchObject({ lines: 2, live: false });
    await pass(60_000);
    expect(last()).toMatchObject({ lines: 2, live: false });
  });

  it('a turn while it is being written throws the answer away', async () => {
    let answer: (value: unknown) => void = () => undefined;
    make.mockImplementation((_id: string, signal: AbortSignal) => new Promise((resolve) => {
      answer = resolve;
      signal.addEventListener('abort', () => resolve({ ok: true, conversation: TALK, reason: '' }));
    }));
    player.update(HERE);
    await pass(ARRIVING_MS);
    player.update({ ...HERE, first: true });
    answer({ ok: true, conversation: TALK, reason: '' });
    await pass(60_000);
    expect(seen.filter(Boolean)).toEqual([]);
  });

  it.each([{ held: true, revision: 7 }, { held: false, revision: 8 }])(
    'a turn played elsewhere stops it before its next line: %o', async (state) => {
      player.update(HERE);
      await pass(ARRIVING_MS);
      now.mockResolvedValue({ ok: true, ...state });
      await pass(LINE_MS);
      expect(last()).toMatchObject({ lines: 1, live: false });
      await pass(59_999);
      expect(make).toHaveBeenCalledTimes(1);
      await pass(1);
      expect(make).toHaveBeenCalledTimes(2);
    });

  it('moving somewhere else clears it and starts afresh', async () => {
    player.update(HERE);
    await pass(ARRIVING_MS);
    player.update({ ...HERE, placeId: 'mill', moment: 't2' });
    expect(last()).toBeNull();
    await pass(ARRIVING_MS);
    expect(make).toHaveBeenCalledTimes(2);
  });

  it('asks no more where nobody can talk, until a turn', async () => {
    make.mockResolvedValue({ ok: true, conversation: null, reason: 'no_one' });
    player.update(HERE);
    await pass(600_000);
    expect(make).toHaveBeenCalledTimes(1);
    player.update({ ...HERE, moment: 't2' });
    await pass(60_000);
    expect(make).toHaveBeenCalledTimes(2);
  });

  it('waits as long as the server asks, and longer each time it can\'t be reached', async () => {
    make.mockResolvedValueOnce({ ok: true, conversation: null, reason: 'failed', retry_after_seconds: 160 });
    player.update(HERE);
    await pass(ARRIVING_MS + 159_999);
    expect(make).toHaveBeenCalledTimes(1);
    make.mockRejectedValue(new Error('gone'));
    await pass(1);
    expect(make).toHaveBeenCalledTimes(2);
    await pass(60_000 * 3);  // 20 s and 40 s are within the minute it waits anyway; then 80 s
    expect(make).toHaveBeenCalledTimes(4);
    await pass(79_999);
    expect(make).toHaveBeenCalledTimes(5);
  });

  it('off means off, and turning it on starts the wait', async () => {
    player.update({ ...HERE, everyMs: 0 });
    await pass(600_000);
    expect(make).not.toHaveBeenCalled();
    player.update(HERE);
    await pass(ARRIVING_MS);
    player.update({ ...HERE, everyMs: 0 });
    expect(last()).toMatchObject({ live: false });
    await pass(600_000);
    expect(make).toHaveBeenCalledTimes(1);
  });

  it('never has two at once, however often it is told the same', async () => {
    make.mockImplementation(() => new Promise((resolve) => {
      setTimeout(() => resolve({ ok: true, conversation: TALK, reason: '' }), 5000);
    }));
    player.update({ ...HERE, everyMs: 10_000 });
    for (let second = 0; second < 16; second += 1) {
      await pass(1000);
      player.update({ ...HERE, everyMs: 10_000 });
    }
    expect(make).toHaveBeenCalledTimes(1);
  });

  it('spoken, a line is shown when it is heard, and asks every two seconds whether it may go on', async () => {
    const say = vi.fn((_id: string, _line: unknown, begun: () => void) => new Promise<RpgSaid>((resolve) => {
      setTimeout(begun, 500);
      setTimeout(() => resolve('played'), 4500);
    }));
    const hush = vi.fn();
    start({ say, hush });
    player.update({ ...HERE, aloud: true });
    await pass(ARRIVING_MS);
    expect(seen.filter(Boolean)).toEqual([]);
    await pass(500);
    expect(last()).toMatchObject({ lines: 1, live: true });
    await pass(4000);
    expect(say).toHaveBeenCalledTimes(2);
    now.mockResolvedValue({ ok: true, held: true, revision: 7 });
    await pass(2000);
    expect(hush).toHaveBeenCalled();
    expect(last()).toMatchObject({ lines: 2, live: false });
  });

  it('with no voice ready the lines are only shown, and it tries once', async () => {
    const say = vi.fn(async () => 'silent' as const);
    start({ say });
    player.update({ ...HERE, aloud: true });
    await pass(ARRIVING_MS + 3 * LINE_MS);
    expect(say).toHaveBeenCalledTimes(1);
    expect(last()).toMatchObject({ lines: 3, live: false });
  });
});
