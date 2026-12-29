import type { MusicVersion } from './api/musicClient';
import { SAMPLE_RATE } from './musicText';

export type Layer = MusicVersion['layers'][number];
export type LayerKind = Layer['kind'];
/** How a layer is set in the mixer. Muting and soloing decide whether it is heard at all. */
export interface LayerSetting { gain: number; pan: number; muted: boolean; solo: boolean }
export type Mix = Partial<Record<LayerKind, LayerSetting>>;
export interface LayerLevel { kind: LayerKind; gain: number; pan: number }

export const AS_IT_WAS: LayerSetting = { gain: 1, pan: 0, muted: false, solo: false };

/** What the settings come to: a muted layer is gone, and so is every other one while some are soloed. */
export function levelsOf(layers: Layer[], mix: Mix): LayerLevel[] {
  const settings = layers.map(({ kind }) => ({ kind, ...AS_IT_WAS, ...mix[kind] }));
  const soloed = settings.some((each) => each.solo);
  return settings.map(({ kind, gain, pan, muted, solo }) => ({ kind, gain: muted || (soloed && !solo) ? 0 : gain, pan }));
}

// Decoded sound is held whole. A long song is heard at a lower rate, so that its four layers stay under 400 MB.
const LONG_SECONDS = 240;
const RATE_OF_LONG_SONGS = 32_000;
const SMOOTH_SECONDS = 0.02;

export interface LayerPlayer {
  /** From a place in seconds; `ended` runs when the song is over, not when it is stopped. */
  play: (from: number, ended: () => void) => Promise<void>;
  stop: () => void;
  /** The place in seconds that is heard now. */
  place: () => number;
  setLevels: (levels: LayerLevel[]) => void;
  close: () => void;
}

/** Loads the layers and plays them together, to the sample. Separate `<audio>` elements would drift apart. */
export async function openLayers(layers: Layer[], length: number): Promise<LayerPlayer> {
  const seconds = length / SAMPLE_RATE;
  const context = new AudioContext({ sampleRate: seconds > LONG_SECONDS ? RATE_OF_LONG_SONGS : SAMPLE_RATE });
  try {
    const tracks = await Promise.all(layers.map(async ({ kind, audio_url: url }) => {
      const answer = url ? await fetch(url) : null;
      if (!answer?.ok) throw new Error('A layer couldn’t be loaded.');
      const gain = context.createGain();
      const place = context.createStereoPanner();
      gain.connect(place).connect(context.destination);
      return { kind, gain, place, buffer: await context.decodeAudioData(await answer.arrayBuffer()) };
    }));
    let playing: AudioBufferSourceNode[] = [];
    let from = 0;
    let began = 0;
    const place = () => (playing.length ? Math.min(seconds, Math.max(from, from + context.currentTime - began)) : from);
    const stop = () => {
      from = place();
      for (const source of playing) { source.onended = null; source.stop(); }
      playing = [];
    };
    return {
      play: async (at, ended) => {
        stop();
        await context.resume();
        from = at;
        began = context.currentTime + 0.05;
        playing = tracks.map(({ gain, buffer }) => {
          const source = context.createBufferSource();
          source.buffer = buffer;
          source.connect(gain);
          source.start(began, at);
          return source;
        });
        if (playing[0]) playing[0].onended = () => { playing = []; from = 0; ended(); };
      },
      stop,
      place,
      setLevels: (levels) => {
        for (const { kind, gain, pan } of levels) {
          const track = tracks.find((each) => each.kind === kind);
          track?.gain.gain.setTargetAtTime(gain, context.currentTime, SMOOTH_SECONDS);
          track?.place.pan.setTargetAtTime(pan, context.currentTime, SMOOTH_SECONDS);
        }
      },
      close: () => { stop(); void context.close(); },
    };
  } catch (error) {
    void context.close();
    throw error;
  }
}
