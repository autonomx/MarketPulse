import { describe, expect, it } from 'vitest';

import {
  MOVIE_AUDIO_REFUSED_BACKOFF_MS,
  MovieAudioChunker,
  MovieAudioUploader,
  mixToMono,
  rms,
} from './movie-audio-capture';

const tone = (length: number, level = 0.2) => Float32Array.from({ length }, (_, index) => (index % 2 ? level : -level));

describe('movie audio pieces', () => {
  it('hands back one 16 kHz piece once enough sound has gathered', () => {
    const chunker = new MovieAudioChunker(48_000, 1);

    expect(chunker.push(tone(24_000))).toBeNull();
    const piece = chunker.push(tone(24_000));
    expect(piece).not.toBeNull();
    expect(piece!.length).toBeGreaterThan(15_000);
    expect(piece!.length).toBeLessThanOrEqual(16_000);
    expect(chunker.push(tone(1_000))).toBeNull();
  });

  it('mixes stereo to mono and measures loudness', () => {
    const mono = mixToMono([Float32Array.of(1, 0), Float32Array.of(0, 1)]);
    expect(Array.from(mono)).toEqual([0.5, 0.5]);
    expect(rms(new Float32Array(10))).toBe(0);
    expect(rms(tone(10, 0.5))).toBeCloseTo(0.5);
  });
});

describe('movie audio uploads', () => {
  it('skips silence, sends one piece at a time and keeps only the newest waiting', async () => {
    const sent: number[] = [];
    let finish!: () => void;
    const send = async (_sessionId: string, wav: Blob) => {
      sent.push(wav.size);
      if (sent.length === 1) await new Promise<void>((resolve) => { finish = resolve; });
      return 200;
    };
    const uploader = new MovieAudioUploader('chat-1', send);

    expect(uploader.offer(new Float32Array(16_000))).toBe(false);
    expect(uploader.offer(tone(100))).toBe(true);
    expect(uploader.offer(tone(200))).toBe(true);
    expect(uploader.offer(tone(300))).toBe(true);
    expect(sent).toHaveLength(1);

    finish();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(sent).toEqual([44 + 200, 44 + 600]);
  });

  it('waits after the gateway refuses, and stops for good', async () => {
    let now = 0;
    const sent: string[] = [];
    const uploader = new MovieAudioUploader('chat-1', async (sessionId) => {
      sent.push(sessionId);
      return 409;
    }, () => now);

    uploader.offer(tone(100));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(uploader.offer(tone(100))).toBe(false);
    now = MOVIE_AUDIO_REFUSED_BACKOFF_MS;
    expect(uploader.offer(tone(100))).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 0));
    uploader.stop();
    now += MOVIE_AUDIO_REFUSED_BACKOFF_MS;
    expect(uploader.offer(tone(100))).toBe(false);
    expect(sent).toEqual(['chat-1', 'chat-1']);
  });

  it('cancels the piece on its way when it stops, and backs off when no speech engine can time words', async () => {
    let now = 0;
    const signals: AbortSignal[] = [];
    let finish!: (status: number) => void;
    const uploader = new MovieAudioUploader('chat-1', (_sessionId, _wav, signal) => {
      signals.push(signal);
      return new Promise<number>((resolve) => { finish = resolve; });
    }, () => now);

    uploader.offer(tone(100));
    finish(422);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(uploader.offer(tone(100))).toBe(false);
    now = MOVIE_AUDIO_REFUSED_BACKOFF_MS;
    expect(uploader.offer(tone(100))).toBe(true);
    expect(signals[1].aborted).toBe(false);
    uploader.stop();
    expect(signals[1].aborted).toBe(true);
  });
});
