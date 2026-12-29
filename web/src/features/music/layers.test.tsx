import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { levelsOf } from './layerPlayer';
import { renderMusic, request, song, stubGateway, take, version } from './testing';

const layer = (kind: string) => ({ kind, audio_asset_id: `asset:${kind}`, audio_url: `/api/assets/${kind}/audio`, audio_bytes: 20_000_000 });
const LAYERS = ['vocals', 'drums', 'bass', 'other'].map(layer);
const wave = { per_second: 20, low: Array(1200).fill(-60), high: Array(1200).fill(60), sound_starts: 0, fade_starts: 48_000 * 60 };

class Node {
  gain = { setTargetAtTime: vi.fn() };
  pan = { setTargetAtTime: vi.fn() };
  buffer: unknown = null;
  onended: (() => void) | null = null;
  start = vi.fn();
  stop = vi.fn();
  connect(next: unknown) { return next; }
}

/** A browser's sound, on a clock the test turns. */
class Sound {
  static last: Sound;
  currentTime = 0;
  destination = {};
  gains: Node[] = [];
  sources: Node[] = [];
  close = vi.fn(() => Promise.resolve());
  options: { sampleRate: number };
  constructor(options: { sampleRate: number }) { this.options = options; Sound.last = this; }
  resume() { return Promise.resolve(); }
  createGain() { const node = new Node(); this.gains.push(node); return node; }
  createStereoPanner() { return new Node(); }
  createBufferSource() { const node = new Node(); this.sources.push(node); return node; }
  decodeAudioData() { return Promise.resolve({}); }
}

function openSong(values: Record<string, unknown>, answers: Parameters<typeof stubGateway>[0] = {}) {
  const sent = stubGateway({
    'GET /api/music/songs/song:1': () => ({ song: song(), versions: [version(1, { audio_url: '/api/assets/a/audio', ...values })] }),
    'GET /api/music/versions/version:1/waveform': () => wave,
    'POST /api/music/requests': () => request([take(1)], { id: 'request:9', operation: 'mix', song_id: 'song:1' }),
    'DELETE /api/music/versions/version:1/layers': () => version(1),
    ...Object.fromEntries(LAYERS.map(({ audio_url: url }) => [`GET ${url}`, () => new Response(new Uint8Array(4))])),
    ...answers,
  });
  const page = renderMusic();
  return { sent, page };
}

async function openMixer() {
  await screen.findByRole('region', { name: 'Edit version 1' });
  fireEvent.click(within(screen.getByRole('group', { name: 'Tools' })).getByRole('button', { name: 'Layers' }));
  return within(screen.getByRole('form', { name: 'Layers' }));
}

beforeEach(() => {
  window.history.replaceState(null, '', '/music?open=song%3A1');
  vi.stubGlobal('AudioContext', Sound);
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('Layers', () => {
  it('asks for the song to be split first', async () => {
    const { sent } = openSong({});
    const tool = await openMixer();
    fireEvent.click(tool.getByRole('button', { name: 'Split into layers' }));
    await tool.findByText(/The song is being split/);
    expect(sent[0]?.body).toMatchObject({ operation: 'layers', source_version_id: 'version:1' });
  });

  it('offers the download where the desktop app has no audio service', async () => {
    openSong({}, { 'GET /api/model-packs/capabilities': () => ({ desktop: true, capabilities: {
      music_voices: { label: 'Song voices and layers', installed: false, running: false } } }) });
    const tool = await openMixer();
    expect(await tool.findByRole('link', { name: 'Download Song voices and layers' })).toHaveAttribute('href', '/setup');
    expect(tool.getByText(/^Splitting a song needs song voices and layers/)).toBeInTheDocument();
    expect(tool.getByRole('button', { name: 'Split into layers' })).toBeDisabled();
  });

  it('makes a karaoke version, and nothing while the song is as it was', async () => {
    const { sent } = openSong({ layers: LAYERS });
    const tool = await openMixer();
    expect(tool.getByRole('button', { name: 'Make the version' })).toBeDisabled();
    fireEvent.click(tool.getByRole('button', { name: 'Karaoke' }));
    fireEvent.change(within(tool.getByRole('listitem', { name: 'Drums' })).getByLabelText(/^Level/), { target: { value: '1.5' } });
    fireEvent.click(tool.getByRole('button', { name: 'Make the version' }));
    await tool.findByText('The new version appears below in a moment.');
    expect(sent[0]?.body).toMatchObject({ operation: 'mix', levels: [
      { kind: 'vocals', gain: 0, pan: 0 }, { kind: 'drums', gain: 1.5, pan: 0 }, { kind: 'bass', gain: 1, pan: 0 }, { kind: 'other', gain: 1, pan: 0 },
    ] });
  });

  it('plays the layers together, and stops them for the song’s own player', async () => {
    const { page } = openSong({ layers: LAYERS });
    const tool = await openMixer();
    fireEvent.click(tool.getByRole('button', { name: 'Play the layers' }));
    await tool.findByRole('button', { name: 'Stop' });
    const sound = Sound.last;
    expect(sound.options.sampleRate).toBe(48_000);
    expect(new Set(sound.sources.map((source) => JSON.stringify(source.start.mock.calls)))).toEqual(new Set(['[[0.05,0]]']));
    fireEvent.click(within(tool.getByRole('listitem', { name: 'Bass' })).getByRole('button', { name: 'Solo' }));
    await waitFor(() => expect(sound.gains.map((node) => node.gain.setTargetAtTime.mock.lastCall?.[0])).toEqual([0, 0, 1, 0]));
    sound.currentTime = 5.05;
    fireEvent.play(screen.getByLabelText('Listen to the song'));
    await tool.findByRole('button', { name: 'Play the layers' });
    expect(sound.sources.every((source) => source.stop.mock.calls.length === 1)).toBe(true);
    expect(screen.getByLabelText<HTMLAudioElement>('Listen to the song').currentTime).toBe(5);
    page.unmount();
    expect(sound.close).toHaveBeenCalled();
  });

  it('says when a layer can’t be loaded', async () => {
    openSong({ layers: LAYERS }, { [`GET ${LAYERS[2]?.audio_url}`]: () => new Response('gone', { status: 404 }) });
    const tool = await openMixer();
    fireEvent.click(tool.getByRole('button', { name: 'Play the layers' }));
    expect(await tool.findByRole('alert')).toHaveTextContent('A layer couldn’t be loaded.');
    expect(Sound.last.close).toHaveBeenCalled();
  });

  it('frees the space of the layers', async () => {
    const { sent } = openSong({ layers: LAYERS });
    const tool = await openMixer();
    fireEvent.click(tool.getByRole('button', { name: 'Remove the layers (80 MB)' }));
    await waitFor(() => expect(sent[0]).toMatchObject({ method: 'DELETE', path: '/api/music/versions/version:1/layers' }));
  });

  it('lets a muted layer be quiet even when it is soloed', () => {
    const layers = LAYERS as Parameters<typeof levelsOf>[0];
    const mix = { vocals: { gain: 1, pan: 0, muted: true, solo: true }, bass: { gain: 0.5, pan: -1, muted: false, solo: true } };
    expect(levelsOf(layers, mix).map((level) => level.gain)).toEqual([0, 0, 0.5, 0]);
  });
});
