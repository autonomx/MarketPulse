import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { narrationBlocks, speakChatter, speakResponse, speakTalk, stopSpeaking, useRpgSpeaking, useVoiceAutoplay } from './rpgVoices';

const sink = vi.hoisted(() => ({
  pushed: [] as number[][],
  ended: 0,
  stopped: 0,
  heard: null as (() => void) | null,
  call: false,
  callListeners: new Set<() => void>(),
}));

const song = vi.hoisted(() => ({ speakAgain: null as (() => void) | null }));
vi.mock('../../shared/speechWaitsForSong', () => ({
  SONG_IN_THE_WAY_STATUS: 423,
  speechWaitsForSong: (speakAgain: () => void) => { song.speakAgain = speakAgain; },
  forgetSpeechWaitingForSong: () => { song.speakAgain = null; },
}));

vi.mock('../assistant', () => ({
  liveCallOpen: () => sink.call,
  onLiveCallChange: (listener: () => void) => { sink.callListeners.add(listener); return () => sink.callListeners.delete(listener); },
  openPcmSink: async () => ({
    push: (samples: Int16Array) => { sink.pushed.push(Array.from(samples)); },
    end: () => new Promise<void>((resolve) => { sink.ended += 1; sink.heard = resolve; }),
    pause: () => undefined,
    resume: () => undefined,
    stop: () => { sink.stopped += 1; sink.heard?.(); },
  }),
}));

async function asked(input: RequestInfo | URL, init?: RequestInit): Promise<{ url: string; body: string }> {
  if (typeof input === 'object' && 'url' in input) return { url: input.url, body: await input.clone().text() };
  return { url: String(input), body: String(init?.body ?? '') };
}

function pcm(...samples: number[]): Uint8Array {
  return new Uint8Array(new Int16Array(samples).buffer);
}

describe('speakResponse', () => {
  afterEach(() => {
    stopSpeaking();
    vi.unstubAllGlobals();
    Object.assign(sink, { pushed: [], ended: 0, stopped: 0, heard: null, call: false });
  });

  it('offers to speak again when a song has the voice, and says nothing of it for chatter', async () => {
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const request = await asked(input, init);
      return request.url.endsWith('/speech-plan')
        ? Response.json({ ready: true, segments: [{ speaker_id: 'narrator', voice_id: 'default', sentences: ['Dusk.'] }] })
        : Response.json({ detail: { error: 'music_has_gpu' } }, { status: 423 });
    }));
    expect(await speakChatter('campaign:test', { speaker: 'npc:a', text: 'Dusk.' }, () => undefined)).toBe('silent');
    expect(song.speakAgain).toBeNull();
    expect(await speakResponse('campaign:test', [{ speakerId: 'narrator', text: 'Dusk.' }], ['line:1'])).toBe('song');
    expect(song.speakAgain).not.toBeNull();
  });

  it('streams each sentence into one sink as it arrives, asking for the next before the first is heard', async () => {
    const sentences: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const request = await asked(input, init);
      if (request.url.endsWith('/speech-plan')) {
        return new Response(JSON.stringify({ segments: [{ speaker_id: 'narrator', voice_id: 'default',
          sentences: ['The grove is quiet.', 'The wind rises.'] }] }), { status: 200 });
      }
      const text = JSON.parse(request.body).text as string;
      sentences.push(text);
      const bytes = text.startsWith('The grove') ? pcm(1, 2, 3) : pcm(4);
      // The first sentence arrives in two parts, split inside a sample.
      const parts = text.startsWith('The grove') ? [bytes.slice(0, 3), bytes.slice(3)] : [bytes];
      return new Response(new ReadableStream({ start(controller) {
        for (const part of parts) controller.enqueue(part);
        controller.close();
      } }), { status: 200, headers: { 'Content-Type': 'application/x-omnix-pcm16', 'X-Omnix-Sample-Rate': '24000' } });
    }));

    const speaking = renderHook(() => useRpgSpeaking());
    let outcome: Promise<string> = Promise.resolve('');
    act(() => {
      outcome = speakResponse('campaign:test', [{ speakerId: 'narrator', text: 'The grove is quiet. The wind rises.' }],
        ['line:1']);
    });
    expect(speaking.result.current).toEqual({ owner: 'player', keys: ['line:1'], phase: 'loading' });
    await vi.waitFor(() => expect(sink.ended).toBe(1));
    await vi.waitFor(() => expect(speaking.result.current).toEqual({ owner: 'player', keys: ['line:1'], phase: 'playing' }));
    expect(sentences).toEqual(['The grove is quiet.', 'The wind rises.']);  // both asked for; nothing heard to its end yet
    expect(sink.pushed.flat()).toEqual([1, 2, 3, 4]);
    sink.heard?.();
    expect(await outcome).toBe('played');
    await vi.waitFor(() => expect(speaking.result.current).toBeNull());
  });

  it('reads an overheard conversation in each speaker\'s voice, and never during a live call', async () => {
    const plans: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const { url, body } = await asked(input, init);
      if (url.endsWith('/speech-plan')) plans.push(body);
      return new Response(JSON.stringify({ detail: { error: 'speech_unavailable' } }), { status: 503 });
    }));
    const thread = { id: 'talk:1', lines: [{ speaker: 'npc:liora', text: 'The ferry stopped.' },
      { speaker: 'npc:orik', text: 'Since spring?' }] };
    sink.call = true;
    expect(await speakTalk('campaign:test', thread)).toBe('silent');
    expect(plans).toEqual([]);  // nothing asked of the speech service during a call
    sink.call = false;
    await speakTalk('campaign:test', thread);
    expect(JSON.parse(plans[0]).blocks).toEqual([{ speaker_id: 'npc:liora', text: 'The ferry stopped.' },
      { speaker_id: 'npc:orik', text: 'Since spring?' }]);
  });

  it('stops a conversation being read when a live call opens, and lets the call go after', async () => {
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if ((await asked(input, init)).url.endsWith('/speech-plan')) {
        return new Response(JSON.stringify({ segments: [{ speaker_id: 'npc:liora', sentences: ['The ferry stopped.'] }] }),
          { status: 200 });
      }
      return new Response(new ReadableStream({ start(controller) {
        controller.enqueue(pcm(1, 2));
        controller.close();
      } }), { status: 200, headers: { 'X-Omnix-Sample-Rate': '24000' } });
    }));
    const heard = speakTalk('campaign:test', { id: 't1', lines: [{ speaker: 'npc:liora', text: 'The ferry stopped.' }] });
    await vi.waitFor(() => expect(sink.heard).not.toBeNull());  // it is being heard
    sink.call = true;
    sink.callListeners.forEach((listener) => listener());
    expect(await heard).toBe('stopped');
    expect(sink.callListeners.size).toBe(0);
  });

  it('chatter speaks softly, says when it is heard, and only when the voices are ready', async () => {
    let ready = true;
    const plans: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const { url, body } = await asked(input, init);
      if (url.endsWith('/speech-plan')) {
        plans.push(body);
        return new Response(JSON.stringify({ ready, segments: ready ? [{ speaker_id: 'npc:liora', sentences: ['Morning.'] }] : [] }),
          { status: 200 });
      }
      return new Response(new ReadableStream({ start(controller) {
        controller.enqueue(pcm(1000, -1000));
        controller.close();
      } }), { status: 200, headers: { 'X-Omnix-Sample-Rate': '24000' } });
    }));
    const begun = vi.fn();
    const line = { speaker: 'npc:liora', text: 'Morning.' };
    const heard = speakChatter('campaign:test', line, begun);
    await vi.waitFor(() => expect(sink.heard).not.toBeNull());
    expect(begun).toHaveBeenCalledTimes(1);
    expect(sink.pushed.flat()).toEqual([700, -700]);
    expect(JSON.parse(plans[0])).toMatchObject({ only_if_ready: true });
    expect(await speakChatter('campaign:test', line, begun)).toBe('silent');  // something is heard already
    sink.heard?.();
    expect(await heard).toBe('played');
    ready = false;
    expect(await speakChatter('campaign:test', line, begun)).toBe('silent');
    ready = true;
    sink.call = true;
    expect(await speakChatter('campaign:test', line, begun)).toBe('silent');
    expect(begun).toHaveBeenCalledTimes(1);
  });

  it('the story stops chatter at once, and stopping chatter never stops the story', async () => {
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if ((await asked(input, init)).url.endsWith('/speech-plan')) {
        return new Response(JSON.stringify({ ready: true, segments: [{ speaker_id: 'x', sentences: ['Morning.'] }] }), { status: 200 });
      }
      return new Response(new ReadableStream({ start(controller) {
        controller.enqueue(pcm(1));
        controller.close();
      } }), { status: 200, headers: { 'X-Omnix-Sample-Rate': '24000' } });
    }));
    const speaking = renderHook(() => useRpgSpeaking());
    const chatter = speakChatter('campaign:test', { speaker: 'npc:liora', text: 'Morning.' }, () => undefined);
    await vi.waitFor(() => expect(sink.heard).not.toBeNull());
    sink.ended = 0;
    let story: Promise<string> = Promise.resolve('');
    act(() => { story = speakResponse('campaign:test', [{ speakerId: 'narrator', text: 'Snow.' }], ['l'], { auto: true }); });
    expect(await chatter).toBe('stopped');
    await vi.waitFor(() => expect(sink.ended).toBe(1));
    stopSpeaking('chatter');
    expect(speaking.result.current).toMatchObject({ owner: 'story' });
    sink.heard?.();
    expect(await story).toBe('played');
  });

  it('is silent when the service cannot speak a sentence, and lets the sink go', async () => {
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if ((await asked(input, init)).url.endsWith('/speech-plan')) {
        return new Response(JSON.stringify({ segments: [{ speaker_id: 'narrator', voice_id: 'default',
          sentences: ['The grove is quiet.'] }] }), { status: 200 });
      }
      return new Response(JSON.stringify({ detail: { error: 'speech_unavailable' } }), { status: 503 });
    }));
    expect(await speakResponse('campaign:test', [{ speakerId: 'narrator', text: 'The grove is quiet.' }])).toBe('silent');
    expect(sink.stopped).toBe(1);
  });

  it('is silent when the service goes away, and a stop ends a stalled sentence and its request', async () => {
    const plan = () => new Response(JSON.stringify({ segments: [{ speaker_id: 'narrator', voice_id: 'default',
      sentences: ['The grove is quiet.'] }] }), { status: 200 });
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if ((await asked(input, init)).url.endsWith('/speech-plan')) return plan();
      throw new TypeError('the service went away');
    }));
    expect(await speakResponse('campaign:test', [{ speakerId: 'narrator', text: 'The grove is quiet.' }])).toBe('silent');
    expect(sink.stopped).toBe(1);

    let aborted = false;
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if ((await asked(input, init)).url.endsWith('/speech-plan')) return plan();
      const signal = (typeof input === 'object' && 'signal' in input ? input.signal : init?.signal) as AbortSignal;
      return new Response(new ReadableStream({ start(controller) {
        signal.addEventListener('abort', () => {
          aborted = true;
          controller.error(new DOMException('stopped', 'AbortError'));
        });
      } }), { status: 200 });
    }));
    const stoppedBefore = sink.stopped;
    const stalled = speakResponse('campaign:test', [{ speakerId: 'narrator', text: 'The grove is quiet.' }]);
    await vi.waitFor(() => expect(vi.mocked(fetch)).toHaveBeenCalledTimes(2));
    await new Promise((resolve) => { setTimeout(resolve, 0); });
    stopSpeaking();
    expect(await stalled).toBe('stopped');
    expect(aborted).toBe(true);
    expect(sink.stopped).toBeGreaterThan(stoppedBefore);
  });
});

describe('useVoiceAutoplay', () => {
  it('is one setting wherever it is shown, kept for the next visit', () => {
    window.localStorage.removeItem('omnix:rpg:voice-autoplay');
    const first = renderHook(() => useVoiceAutoplay());
    const second = renderHook(() => useVoiceAutoplay());
    expect(first.result.current[0]).toBe(false);
    act(() => first.result.current[1](true));
    expect(second.result.current[0]).toBe(true);
    expect(window.localStorage.getItem('omnix:rpg:voice-autoplay')).toBe('on');
    act(() => second.result.current[1](false));
    expect(first.result.current[0]).toBe(false);
  });
});

describe('narrationBlocks', () => {
  it('speaks a quote inside narration in its speakers voice and the rest in the narrators', () => {
    const text = 'Liora leans close. "Stay near me." The wind rises.';
    const start = text.indexOf('"');
    expect(narrationBlocks(text, [{ speaker_id: 'npc:liora-fen', start, end: start + 15 }])).toEqual([
      { speakerId: 'narrator', text: 'Liora leans close. ' },
      { speakerId: 'npc:liora-fen', text: '"Stay near me."' },
      { speakerId: 'narrator', text: ' The wind rises.' },
    ]);
  });
});
