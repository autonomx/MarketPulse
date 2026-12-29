/** Hearing a film in movie mode (2026-11-29).
 *
 * When Companion Watch watches a movie, the screen share asks for the tab's or screen's sound as well. This module
 * cuts that sound into short pieces (``MOVIE_AUDIO_CHUNK_SECONDS``), turns each into 16 kHz mono WAV and sends it to
 * the gateway, which transcribes it with the local speech engine and keeps the lines as the film's dialogue. Quiet
 * pieces are not sent, one piece is in flight at a time, and only the newest waiting piece is kept: the dialogue is
 * there to follow the story, not to be complete. Nothing is kept in the browser.
 */
import { pipelineFetch } from '../../../api/fetchPipeline';
import { downsampleFloat32To16Khz } from './live-voice-websocket';
import { encodeWav16k } from './voiceprint-recording';

export const MOVIE_AUDIO_CHUNK_SECONDS = 8;
/** Below this loudness (RMS of the 16 kHz piece) a piece is silence and is not sent. */
export const MOVIE_AUDIO_QUIET_RMS = 0.004;
/** After the gateway refuses a piece, wait this long before sending again. */
export const MOVIE_AUDIO_REFUSED_BACKOFF_MS = 30_000;
/** Answers that the next piece would get too: chat gone, movie mode off, piece too long, no speech engine that
 * times its words (422), speech engine down (503). */
const REFUSED_STATUSES = new Set([404, 409, 413, 422, 503]);
const PROCESSOR_FRAMES = 4096;

/** Collects sound at the source rate and hands back whole pieces of ``seconds``, resampled to 16 kHz. */
export class MovieAudioChunker {
  private parts: Float32Array[] = [];
  private length = 0;

  constructor(private readonly sampleRate: number, private readonly seconds: number = MOVIE_AUDIO_CHUNK_SECONDS) {}

  push(samples: Float32Array): Float32Array | null {
    this.parts.push(samples.slice());
    this.length += samples.length;
    if (this.length < this.sampleRate * this.seconds) return null;
    const whole = new Float32Array(this.length);
    let offset = 0;
    for (const part of this.parts) {
      whole.set(part, offset);
      offset += part.length;
    }
    this.parts = [];
    this.length = 0;
    return downsampleFloat32To16Khz(whole, this.sampleRate);
  }

  reset(): void {
    this.parts = [];
    this.length = 0;
  }
}

export function rms(samples: Float32Array): number {
  if (samples.length === 0) return 0;
  let sum = 0;
  for (let index = 0; index < samples.length; index += 1) sum += samples[index] * samples[index];
  return Math.sqrt(sum / samples.length);
}

/** The channels of one processing block mixed to mono. */
export function mixToMono(channels: Float32Array[]): Float32Array {
  if (channels.length === 1) return channels[0];
  const mono = new Float32Array(channels[0]?.length ?? 0);
  for (const channel of channels) {
    for (let index = 0; index < mono.length; index += 1) mono[index] += channel[index] / channels.length;
  }
  return mono;
}

export type MovieAudioSend = (sessionId: string, wav: Blob, signal: AbortSignal) => Promise<number>;

/** Sends pieces one at a time; a piece that arrives while one is in flight replaces any other waiting piece. */
export class MovieAudioUploader {
  private inFlight = false;
  private waiting: Float32Array | null = null;
  private refusedUntilMs = 0;
  private stopped = false;
  private readonly abort = new AbortController();

  constructor(
    private readonly sessionId: string,
    private readonly send: MovieAudioSend = sendMovieAudio,
    private readonly now: () => number = () => Date.now(),
  ) {}

  /** Offer one 16 kHz piece; returns whether it was taken (sent now or waiting to be). */
  offer(samples: Float32Array): boolean {
    if (this.stopped || this.now() < this.refusedUntilMs || rms(samples) < MOVIE_AUDIO_QUIET_RMS) return false;
    if (this.inFlight) {
      this.waiting = samples;
      return true;
    }
    void this.upload(samples);
    return true;
  }

  /** Stop for good; a piece still on its way is cancelled, and the gateway drops one it was already transcribing. */
  stop(): void {
    this.stopped = true;
    this.waiting = null;
    this.abort.abort();
  }

  private async upload(samples: Float32Array): Promise<void> {
    this.inFlight = true;
    try {
      const status = await this.send(this.sessionId, encodeWav16k(samples), this.abort.signal);
      if (REFUSED_STATUSES.has(status)) this.refusedUntilMs = this.now() + MOVIE_AUDIO_REFUSED_BACKOFF_MS;
    } catch {
      // A piece that could not be sent is lost; the next one carries on.
    } finally {
      this.inFlight = false;
    }
    const next = this.waiting;
    this.waiting = null;
    if (next && !this.stopped && this.now() >= this.refusedUntilMs) await this.upload(next);
  }
}

export async function sendMovieAudio(sessionId: string, wav: Blob, signal: AbortSignal): Promise<number> {
  const form = new FormData();
  form.append('session_id', sessionId);
  form.append('file', wav, 'movie.wav');
  const response = await pipelineFetch('/api/desktop-companion/movie/audio', { method: 'POST', body: form, signal });
  return response.status;
}

/** Start hearing the share's sound for ``sessionId``; returns null when the share has no sound. */
export function startMovieAudioCapture(stream: MediaStream, sessionId: string): (() => void) | null {
  const track = stream.getAudioTracks()[0];
  if (!track || typeof window === 'undefined') return null;
  const AudioContextCtor = window.AudioContext
    || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextCtor) return null;
  const context = new AudioContextCtor();
  const source = context.createMediaStreamSource(new MediaStream([track]));
  const processor = context.createScriptProcessor(PROCESSOR_FRAMES, Math.min(2, source.channelCount || 1), 1);
  // The processor only runs while connected; a silent gain keeps the film from playing twice.
  const sink = context.createGain();
  sink.gain.value = 0;
  const chunker = new MovieAudioChunker(context.sampleRate);
  const uploader = new MovieAudioUploader(sessionId);
  processor.onaudioprocess = (event) => {
    const input = event.inputBuffer;
    const channels = Array.from({ length: input.numberOfChannels }, (_, index) => input.getChannelData(index));
    const piece = chunker.push(mixToMono(channels));
    if (piece) uploader.offer(piece);
  };
  source.connect(processor);
  processor.connect(sink);
  sink.connect(context.destination);
  void context.resume().catch(() => undefined);
  return () => {
    uploader.stop();
    chunker.reset();
    processor.onaudioprocess = null;
    source.disconnect();
    processor.disconnect();
    sink.disconnect();
    void context.close().catch(() => undefined);
  };
}
