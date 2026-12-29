/**
 * A campaign's voices on the play screen (evolution roadmap EV-13): a finished response is spoken block by block, each
 * in its speaker's cast voice (a quote inside narration in its speaker's), sentence by sentence, each sentence's audio
 * from the campaign's cache or streamed as it is synthesized (and kept), heard as one stream from its first audio.
 * Only text shown as final is spoken; a response still being written has nothing to play. Press to play by default; auto-play is a setting, off until the player switches it on. With the
 * speech service down the text stands, silent, and the play button says so.
 */
import { useSyncExternalStore } from 'react';
import { api } from './api/gateway';
import { liveCallOpen, onLiveCallChange, openPcmSink, type PcmSink } from '../assistant';
import { forgetSpeechWaitingForSong, SONG_IN_THE_WAY_STATUS, speechWaitsForSong } from '../../shared/speechWaitsForSong';
import { tellRpgTabs } from './rpgTabs';

const AUTOPLAY_KEY = 'omnix:rpg:voice-autoplay';

export interface RpgSpokenBlock {
  speakerId: string;
  text: string;
}

export interface RpgVoiceSpan {
  speaker_id: string;
  start: number;
  end: number;
}

/** `song`: a song is being made, and the page's notice says so. */
export type RpgSpeechOutcome = 'played' | 'silent' | 'stopped' | 'song';
type Spoken = Exclude<RpgSpeechOutcome, 'song'>;

/** Whose speech it is (npc-chatter.md, 7): the story as auto-play reads it, anything the player started by hand, or
 * people chatting in passing, who speak only while nothing else does and make way at once. */
export type RpgSpeechOwner = 'story' | 'player' | 'chatter';

/** What is being spoken now: the story lines it reads (their keys), and whether their audio has begun. */
export interface RpgSpeaking {
  keys: readonly string[];
  phase: 'loading' | 'playing';
  owner: RpgSpeechOwner;
}

let speaking: RpgSpeaking | null = null;
let autoplayOn: boolean | null = null;
const listeners = new Set<() => void>();

function changed(): void {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** While the player listens to something, the other tabs are told, so their chatter keeps quiet; told again and again,
 * since a tab may open or close meanwhile. */
const STILL_HEARD_MS = 2000;
let telling: ReturnType<typeof setInterval> | null = null;

function setSpeaking(next: RpgSpeaking | null): void {
  speaking = next;
  const heard = next !== null && next.owner !== 'chatter';
  if (heard && telling === null) {
    const tell = () => tellRpgTabs({ first: 'voice', sessionId: '' });
    tell();
    telling = setInterval(tell, STILL_HEARD_MS);
  } else if (!heard && telling !== null) {
    clearInterval(telling);
    telling = null;
  }
  changed();
}

/** The lines being spoken now, for their play buttons; null while nothing is. */
export function useRpgSpeaking(): RpgSpeaking | null {
  return useSyncExternalStore(subscribe, () => speaking, () => null);
}

/** The auto-play setting, the same wherever it is shown, and its switch. */
export function useVoiceAutoplay(): [boolean, (on: boolean) => void] {
  return [useSyncExternalStore(subscribe, voiceAutoplay, () => false), setVoiceAutoplay];
}

export function voiceAutoplay(): boolean {
  try {
    const stored = window.localStorage.getItem(AUTOPLAY_KEY);
    if (stored !== null) return stored === 'on';
  } catch {
    // a private window: the setting lasts the page
  }
  return autoplayOn ?? false;
}

export function setVoiceAutoplay(on: boolean): void {
  autoplayOn = on;
  try {
    window.localStorage.setItem(AUTOPLAY_KEY, on ? 'on' : 'off');
  } catch {
    // a private window: the setting lasts the page
  }
  changed();
}

/** A narration's text as its spoken blocks: the narrator's, and each quote in its speaker's voice. */
export function narrationBlocks(text: string, voices: RpgVoiceSpan[] = [], speakerId = 'narrator'): RpgSpokenBlock[] {
  const blocks: RpgSpokenBlock[] = [];
  const points = Array.from(text);  // the engine counts characters (code points); the page, UTF-16 units
  const unit = (index: number) => points.slice(0, index).join('').length;
  let at = 0;
  for (const span of [...voices].map((row) => ({ ...row, start: unit(row.start), end: unit(row.end) }))
    .sort((a, b) => a.start - b.start)) {
    if (span.start < at || span.end > text.length) continue;
    if (span.start > at) blocks.push({ speakerId, text: text.slice(at, span.start) });
    blocks.push({ speakerId: span.speaker_id, text: text.slice(span.start, span.end) });
    at = span.end;
  }
  if (at < text.length) blocks.push({ speakerId, text: text.slice(at) });
  return blocks.filter((block) => block.text.trim());
}

let playing = 0;
let stopCurrent: (() => void) | null = null;  // the response being heard, let go when another starts or it stops

/** One sentence's audio, pushed into ``sink`` as it arrives; false when the service could not speak it. ``onSong``
 * when that is because a song is being made. */
async function streamSentence(sessionId: string, sentence: { speakerId: string; text: string }, sink: PcmSink,
  signal: AbortSignal, volume: number, onSong: () => void): Promise<boolean> {
  const { data, response } = await api.POST('/api/rpg/sessions/{session_id}/speech-audio', {
    params: { path: { session_id: sessionId } },
    body: { speaker_id: sentence.speakerId, text: sentence.text },
    parseAs: 'stream',
    signal,
  });
  const body = data as ReadableStream<Uint8Array> | null | undefined;
  if (response.status === SONG_IN_THE_WAY_STATUS) onSong();
  if (!response.ok || !body) return false;
  const rate = Number(response.headers.get('X-Omnix-Sample-Rate')) || 24_000;
  const reader = body.getReader();
  let carry = new Uint8Array(0);  // an odd byte waits for its sample's other half
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return true;
    const bytes = new Uint8Array(carry.length + value.length);
    bytes.set(carry);
    bytes.set(value, carry.length);
    const whole = bytes.length - (bytes.length % 2);
    carry = bytes.slice(whole);
    if (!whole) continue;
    const samples = new Int16Array(bytes.buffer.slice(0, whole));
    sink.push(volume === 1 ? samples : samples.map((sample) => sample * volume), rate);
  }
}

/** Speak ``blocks`` (a finished response's): each in its speaker's voice, sentence by sentence, as one stream heard
 * from its first audio; a new call stops the one before, its requests too. Anything failing leaves the text silent.
 * ``keys`` name the story lines being read, so their play buttons show it (``useRpgSpeaking``). */
export async function speakResponse(sessionId: string, blocks: RpgSpokenBlock[],
  keys: readonly string[] = [], { auto = false }: { auto?: boolean } = {}): Promise<RpgSpeechOutcome> {
  // Started again by hand from the notice, so it is the player's then.
  let song = false;
  const onSong = () => {
    song = true;
    speechWaitsForSong(() => void speakResponse(sessionId, blocks, keys));
  };
  const outcome = await speak(sessionId, blocks, keys, { owner: auto ? 'story' : 'player', onSong });
  return outcome === 'silent' && song ? 'song' : outcome;
}

interface RunOptions {
  owner: RpgSpeechOwner;
  volume?: number;
  /** Speak only if no engine would have to be loaded for it. */
  onlyIfReady?: boolean;
  /** A song has the voice (chatter just stays quiet). */
  onSong: () => void;
  /** Its first sound is on its way to the speakers. */
  begun?: () => void;
}

async function speak(sessionId: string, blocks: RpgSpokenBlock[], keys: readonly string[],
  options: RunOptions): Promise<Spoken> {
  const spoken = blocks.filter((block) => block.text.trim());
  if (!sessionId || !spoken.length) return 'silent';
  const run = ++playing;
  stopCurrent?.();
  if (options.owner !== 'chatter') forgetSpeechWaitingForSong();
  setSpeaking({ owner: options.owner, keys, phase: 'loading' });
  try {
    return await speakRun(sessionId, spoken, run, options);
  } finally {
    if (run === playing) setSpeaking(null);
  }
}

async function speakRun(sessionId: string, spoken: RpgSpokenBlock[], run: number,
  { volume = 1, onlyIfReady, onSong, begun }: RunOptions): Promise<Spoken> {
  const requests = new AbortController();
  let sink: PcmSink | null = null;
  stopCurrent = () => {
    requests.abort();
    sink?.stop();
  };
  try {
    const { data, error } = await api.POST('/api/rpg/sessions/{session_id}/speech-plan', {
      params: { path: { session_id: sessionId } },
      body: {
        blocks: spoken.map((block) => ({ speaker_id: block.speakerId || 'narrator', text: block.text })),
        only_if_ready: onlyIfReady ?? false,
      },
      signal: requests.signal,
    });
    const plan = data as { ready?: boolean; segments?: Array<{ speaker_id: string; sentences: string[] }> } | undefined;
    const segments = plan?.segments;
    if (error || !segments || plan?.ready === false) return run === playing ? 'silent' : 'stopped';
    const opened = await openPcmSink();
    if (run !== playing) {
      opened?.stop();
      return 'stopped';
    }
    if (!opened) return 'silent';
    sink = opened;
    setSpeaking(speaking && { ...speaking, phase: 'playing' });
    let told = false;
    const sounding: PcmSink = !begun ? opened : {
      ...opened,
      push: (samples, rate) => {
        opened.push(samples, rate);
        if (!told) begun();
        told = true;
      },
    };
    // Each sentence is asked for when the one before has arrived, not when it has been heard: the service speaks
    // faster than real time, so the stream stays ahead of what is heard.
    for (const segment of segments) {
      for (const text of segment.sentences) {
        if (!await streamSentence(sessionId, { speakerId: segment.speaker_id, text }, sounding,
          requests.signal, volume, onSong)) {
          opened.stop();
          return run === playing ? 'silent' : 'stopped';
        }
      }
    }
    await opened.end();
    return run === playing ? 'played' : 'stopped';
  } catch {  // the service gone mid-sentence, or this response stopped: its requests aborted
    sink?.stop();
    return run === playing ? 'silent' : 'stopped';
  }
}

/** Stop what is being spoken; with an ``owner``, only a run of theirs. */
export function stopSpeaking(owner?: RpgSpeechOwner): void {
  if (owner && speaking?.owner !== owner) return;
  if (!owner) forgetSpeechWaitingForSong();
  playing += 1;
  stopCurrent?.();
  stopCurrent = null;
  if (speaking) setSpeaking(null);
}

/** An overheard conversation read aloud (ambient-talk.md, Q-442): its stored lines, each in its speaker's designed
 * voice, only when the player presses Play and never during a live call. It plays what is stored and makes nothing. */
export function speakTalk(sessionId: string, thread: { id: string; lines: { speaker: string; text: string }[] }):
  Promise<RpgSpeechOutcome> {
  if (liveCallOpen()) return Promise.resolve('silent');
  const key = `talk:${thread.id}`;
  // A call opened while it is read stops it, wherever the player is on the screen.
  const letGo = onLiveCallChange(() => {
    if (liveCallOpen() && speaking?.keys.includes(key)) stopSpeaking();
  });
  return speakResponse(sessionId, thread.lines.map((line) => ({ speakerId: line.speaker, text: line.text })), [key])
    .finally(letGo);
}

/** Chatter is a little quieter than the story. */
const CHATTER_VOLUME = 0.7;

/** One line of people chatting in passing (npc-chatter.md, 7), in its speaker's voice: only while nothing else is
 * heard, never during a live call, and only if the voices are ready. ``begun`` when it is first heard. */
export function speakChatter(sessionId: string, line: { speaker: string; text: string }, begun: () => void):
  Promise<Spoken> {
  if (speaking || liveCallOpen()) return Promise.resolve('silent');
  return speak(sessionId, [{ speakerId: line.speaker, text: line.text }], [],
    { owner: 'chatter', volume: CHATTER_VOLUME, onlyIfReady: true, onSong: () => undefined, begun });
}
