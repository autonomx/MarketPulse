import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { lyricsText, markedLines, partSize, songText, waveformPath, widened } from './editing';
import { pauseOthers, PLAYS_TOGETHER } from './oneAtATime';
import { preciseClock, samplesFrom } from './musicText';
import { engine, renderMusic, request, song, stubGateway, take, version } from './testing';

const S = 48_000;
const line = (id: string, start: number | null, end: number | null, values: Record<string, unknown> = {}) => ({
  id, section: 'Verse', text: `Line ${id}`, start_sample: start === null ? null : start * S, end_sample: end === null ? null : end * S, time_source: start === null ? '' : 'hand', ...values,
});
const wave = { per_second: 20, low: Array(1200).fill(-60), high: Array(1200).fill(60), sound_starts: 0, fade_starts: 55 * S };

/** The waveform is 600 pixels wide for a song of 60 seconds: 10 pixels a second. */
function dragOver(from: number, to: number) {
  const track = screen.getByRole('group', { name: /^Waveform/ });
  track.getBoundingClientRect = () => ({ left: 0, width: 600 }) as DOMRect;
  fireEvent(track, new MouseEvent('pointerdown', { bubbles: true, clientX: from * 10 }));
  fireEvent(track, new MouseEvent('pointermove', { bubbles: true, clientX: to * 10 }));
  fireEvent(track, new MouseEvent('pointerup', { bubbles: true, clientX: to * 10 }));
}

function openSong(values: Record<string, unknown> = {}, answers: Parameters<typeof stubGateway>[0] = {}) {
  const made = version(1, { audio_url: '/api/assets/a/audio', ...values });
  const sent = stubGateway({
    'GET /api/music/songs/song:1': () => ({ song: song(), versions: [made] }),
    'GET /api/music/versions/version:1/waveform': () => wave,
    'POST /api/music/requests': () => request([take(1), take(2)], { id: 'request:9', operation: 'redo', song_id: 'song:1' }),
    'PATCH /api/music/versions/version:1': () => made,
    ...answers,
  });
  renderMusic();
  return sent;
}

beforeEach(() => window.history.replaceState(null, '', '/music?open=song%3A1'));
afterEach(() => vi.restoreAllMocks());

describe('The editor', () => {
  it('redoes the selected part with the lines that are sung in it', async () => {
    const sent = openSong({ lyrics: [line('a', 5, 10), line('b', 20, 25), line('c', null, null)] });
    await screen.findByRole('region', { name: 'Edit version 1' });
    dragOver(18, 40);
    expect(screen.getByText(/^22\.0 seconds selected\./)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Redo this part' }));
    const words = screen.getByLabelText('Lyrics for this part');
    expect(words).toHaveValue('Line b');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Line c' }));
    expect(words).toHaveValue('Line b\nLine c');
    fireEvent.change(words, { target: { value: 'Something else' } });
    fireEvent.click(screen.getByRole('button', { name: 'Make two takes' }));
    expect(await screen.findByText('Two takes are on their way.')).toBeInTheDocument();
    expect(sent[0]?.body).toMatchObject({ operation: 'redo', source_version_id: 'version:1', start: 18 * S, end: 40 * S, line_ids: ['b', 'c'], lyrics: 'Something else', insert_after: '' });
    // Pressed again it is the same request, and the page says so.
    fireEvent.click(screen.getByRole('button', { name: 'Make two takes' }));
    expect(await screen.findByText(/already asked for this/)).toBeInTheDocument();
    expect(sent[1]?.body.form_key).toBe(sent[0]?.body.form_key);
  });

  it('offers to redo and continue only what the engine made itself, when that is all it can change', async () => {
    const own = engine();
    const picky = { ...own, info: { ...own.info, label: 'Quick one', edits_its_own: true, redo_from_seconds: 1 }, credits: [{ text: 'Its makers', url: 'https://makers.example' }] };
    openSong({ engine: { id: 'another' } }, { 'GET /api/music/engine': () => picky });
    expect(await screen.findByText(/^Quick one can redo and continue only songs it made itself/)).toBeInTheDocument();
    for (const [name, off] of [['Redo this part', true], ['Continue', true], ['Trim and fade', false]] as const) expect((screen.getByRole('button', { name }) as HTMLButtonElement).disabled).toBe(off);
    expect(screen.getByRole('link', { name: 'Its makers' })).toHaveAttribute('href', 'https://makers.example');
    cleanup();
    openSong({ engine: { id: 'fake' } }, { 'GET /api/music/engine': () => picky });
    expect(await screen.findByRole('button', { name: 'Redo this part' })).toBeEnabled();
    dragOver(0, 10);
    expect(screen.getByText(/can’t remake the very beginning/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Redo this part' }));
    expect(screen.getByRole('button', { name: 'Make two takes' })).toBeDisabled();
    // Widened, the part still begins where the engine can.
    dragOver(1.5, 2.5);
    fireEvent.click(screen.getByRole('button', { name: 'Widen it to 3 seconds' }));
    expect([screen.getByLabelText('From'), screen.getByLabelText('To')].map((field) => (field as HTMLInputElement).value)).toEqual(['0:01.0', '0:04.0']);
    expect(screen.getByRole('button', { name: 'Make two takes' })).toBeEnabled();
  });

  it('advises a cover for a long part only where the engine makes covers', async () => {
    const own = engine();
    const short = (operations: string[]) => ({ ...own, info: { ...own.info, operations, longest_part_seconds: 20 } });
    openSong({}, { 'GET /api/music/engine': () => short(own.info.operations) });
    await screen.findByRole('region', { name: 'Edit version 1' });
    dragOver(10, 50);
    expect(screen.getByText(/Pick a shorter part, or make a cover of the whole song\./)).toBeInTheDocument();
    cleanup();
    openSong({}, { 'GET /api/music/engine': () => short(['create', 'redo']) });
    await screen.findByRole('region', { name: 'Edit version 1' });
    dragOver(10, 50);
    expect(screen.getByText(/Pick a shorter part\./)).toBeInTheDocument();
  });

  it('says what a short or a long part means, and widens it only when asked', async () => {
    openSong();
    await screen.findByRole('region', { name: 'Edit version 1' });
    dragOver(20, 22);
    fireEvent.click(screen.getByRole('button', { name: 'Redo this part' }));
    expect(screen.getByText(/only this part is replaced/)).toBeInTheDocument();
    expect(screen.getByLabelText('From')).toHaveValue('0:20.0');
    fireEvent.click(screen.getByRole('button', { name: 'Widen it to 3 seconds' }));
    expect([screen.getByLabelText('From'), screen.getByLabelText('To')].map((field) => (field as HTMLInputElement).value)).toEqual(['0:19.5', '0:22.5']);
    dragOver(30, 30.5);
    expect(screen.getByRole('button', { name: 'Make two takes' })).toBeDisabled();
  });

  it('trims without a model, and warns about lines without a time', async () => {
    const sent = openSong({ lyrics: [line('a', null, null)] });
    await screen.findByRole('region', { name: 'Edit version 1' });
    fireEvent.click(screen.getByRole('button', { name: 'Trim and fade' }));
    expect(screen.getByRole('button', { name: 'Make the version' })).toBeDisabled();
    dragOver(2, 50);
    expect(screen.getByText(/check its lyrics/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Fade out, seconds'), { target: { value: '4' } });
    fireEvent.click(screen.getByRole('button', { name: 'Make the version' }));
    await waitFor(() => expect(sent[0]?.body).toMatchObject({ operation: 'trim', start: 2 * S, end: 50 * S, fade_in: 0, fade_out: 4 * S }));
  });

  it('marks a section by hand, and shows a suggested one as unsure until it is confirmed', async () => {
    const guess = { id: 'r1', label: 'Chorus', start_sample: 30 * S, end_sample: 45 * S, source: 'suggested', confidence: 0.4 };
    const sent = openSong({ regions: [guess] });
    fireEvent.click(await screen.findByRole('button', { name: 'Chorus?' }));
    expect(screen.getByLabelText('From')).toHaveValue('0:30.0');
    fireEvent.click(screen.getByRole('button', { name: 'This is right' }));
    await waitFor(() => expect(sent[0]?.body).toMatchObject({ regions: [{ id: 'r1', source: 'confirmed' }] }));
    dragOver(5, 20);
    fireEvent.change(screen.getByLabelText('Name of the new section'), { target: { value: 'Verse 1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Mark as a section' }));
    await waitFor(() => expect(sent[1]?.body).toMatchObject({ regions: [{ label: 'Verse 1', start_sample: 5 * S, end_sample: 20 * S, source: 'hand' }, { id: 'r1' }] }));
  });

  it('gives the ticked line the time of the selection', async () => {
    const sent = openSong({ lyrics: [line('a', null, null)] });
    await screen.findByRole('region', { name: 'Edit version 1' });
    dragOver(5, 9);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Line a' }));
    fireEvent.click(screen.getByRole('button', { name: 'The ticked line is sung exactly here' }));
    await waitFor(() => expect(sent[0]?.body).toMatchObject({ lines: [{ id: 'a', start_sample: 5 * S, end_sample: 9 * S, time_source: 'hand' }] }));
  });

  it('plays a take in place and changes between the old and the new part', async () => {
    const played: HTMLMediaElement[] = [];
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(function play(this: HTMLMediaElement) { played.push(this); return Promise.resolve(); });
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
    vi.spyOn(HTMLMediaElement.prototype, 'paused', 'get').mockReturnValue(false);
    const redo = request([take(1, { state: 'ready', audio_url: '/api/assets/new/audio', length_samples: 60 * S, replaced_start: 20 * S, replaced_end: 25 * S })], { operation: 'redo', song_id: 'song:1', source_version_id: 'version:1' });
    openSong({}, { 'GET /api/music/requests': () => ({ requests: [redo] }) });
    const place = await screen.findByRole('group', { name: 'Take 1 in place' });
    fireEvent.click(within(place).getByRole('button', { name: 'Hear it in place' }));
    const [fresh, old] = Array.from(place.querySelectorAll('audio'));
    expect(played).toContain(fresh);
    expect([fresh?.currentTime, old?.currentTime]).toEqual([16, 16]);
    expect([fresh?.muted, old?.muted]).toEqual([false, true]);
    fireEvent.click(within(place).getByRole('button', { name: 'Hearing the new part' }));
    expect([fresh?.muted, old?.muted]).toEqual([true, false]);
  });
});

describe('While something is being edited', () => {
  it('stays on its version when a new one becomes current, and goes to it when asked', async () => {
    let versions = [version(1, { audio_url: '/api/assets/a/audio' })];
    let asked: unknown[] = [];
    openSong({}, {
      'GET /api/music/songs/song:1': () => ({ song: song({ current_version_id: versions.at(-1)?.id }), versions }),
      'GET /api/music/versions/version:2/waveform': () => wave,
      'GET /api/music/requests': () => ({ requests: asked }),
      'POST /api/music/requests': () => {
        versions = [...versions, version(2, { audio_url: '/api/assets/b/audio', parent_version_id: 'version:1' })];
        asked = [request([take(1), take(2)], { id: 'request:9', operation: 'redo', song_id: 'song:1' })];
        return asked[0];
      },
    });
    await screen.findByRole('region', { name: 'Edit version 1' });
    dragOver(18, 40);
    fireEvent.click(screen.getByRole('button', { name: 'Redo this part' }));
    fireEvent.change(screen.getByLabelText('Lyrics for this part'), { target: { value: 'Half a thought' } });
    fireEvent.click(screen.getByRole('button', { name: 'Make two takes' }));
    const go = await screen.findByRole('button', { name: 'Edit version 2' });
    expect(screen.getByRole('region', { name: 'Edit version 1' })).toBeInTheDocument();
    expect(screen.getByLabelText('Lyrics for this part')).toHaveValue('Half a thought');
    fireEvent.click(go);
    expect(await screen.findByRole('region', { name: 'Edit version 2' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit version 2' })).not.toBeInTheDocument();
  });

  it('keeps the page when the song can’t be read for a moment', async () => {
    let gone = false;
    openSong({}, {
      'GET /api/music/songs/song:1': () => (gone ? Response.json({ detail: 'x' }, { status: 503 }) : { song: song(), versions: [version(1, { audio_url: '/api/assets/a/audio' })] }),
      'POST /api/music/requests': () => { gone = true; return request([take(1)], { id: 'request:9', operation: 'redo', song_id: 'song:1' }); },
    });
    await screen.findByRole('region', { name: 'Edit version 1' });
    dragOver(18, 40);
    fireEvent.click(screen.getByRole('button', { name: 'Redo this part' }));
    fireEvent.click(screen.getByRole('button', { name: 'Make two takes' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Edit version 1' })).toBeInTheDocument();
    expect(screen.getByLabelText('Lyrics for this part')).toBeInTheDocument();
  });

  it('lets a part be typed without a mouse', async () => {
    openSong();
    await screen.findByRole('region', { name: 'Edit version 1' });
    const type = (label: string, value: string) => { const field = screen.getByLabelText(label); fireEvent.change(field, { target: { value } }); fireEvent.blur(field); };
    type('From', '0:18');
    type('To', '0:40');
    expect(screen.getByText(/^22\.0 seconds selected\./)).toBeInTheDocument();
  });

  it('stops the other players, but not the one that sounds together with it', () => {
    const page = document.createElement('div');
    const together = document.createElement('div');
    together.setAttribute(Object.keys(PLAYS_TOGETHER)[0]!, '');
    const [other, fresh, old] = [0, 1, 2].map(() => document.createElement('audio')) as [HTMLAudioElement, HTMLAudioElement, HTMLAudioElement];
    together.append(fresh, old);
    page.append(other, together);
    const stopped: HTMLMediaElement[] = [];
    vi.spyOn(HTMLMediaElement.prototype, 'paused', 'get').mockReturnValue(false);
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(function pause(this: HTMLMediaElement) { stopped.push(this); });
    pauseOthers(page, fresh);
    expect(stopped).toEqual([other]);
    pauseOthers(page, null);
    expect(stopped).toEqual([other, other, fresh, old]);
  });
});

describe('Editing helpers', () => {
  it('writes the words of a song with every heading the owner wrote', () => {
    const lines = [
      line('a', null, null, { section: 'Verse 1', tags: ['Intro', 'Verse 1'] }), line('b', null, null, { section: 'Verse 1' }),
      line('c', null, null, { section: 'Chorus', tags: ['Chorus'] }), line('d', null, null, { section: 'Chorus', tags: ['Chorus'], closing: ['Outro'] }),
    ] as never;
    expect(songText(lines)).toBe('[Intro]\n\n[Verse 1]\nLine a\nLine b\n\n[Chorus]\nLine c\n\n[Chorus]\nLine d\n\n[Outro]');
  });

  it('counts a line to a part when half of it lies inside', () => {
    const lines = [line('a', 8, 12), line('b', 10, 20), line('c', null, null)] as never;
    expect(markedLines(lines, { start: 10 * S, end: 14 * S }, {}).map((each) => each.id)).toEqual(['a']);
    expect(markedLines(lines, { start: 10 * S, end: 14 * S }, { a: false, c: true }).map((each) => each.id)).toEqual(['c']);
    expect(lyricsText([line('a', 1, 2), line('b', 2, 3, { section: 'Chorus' })] as never)).toBe('Line a\n\n[Chorus]\nLine b');
  });

  it('keeps a widened part inside the song', () => {
    expect(widened({ start: 0, end: 10 }, 30, 100)).toEqual({ start: 0, end: 30 });
    expect(widened({ start: 95, end: 100 }, 30, 100)).toEqual({ start: 70, end: 100 });
    expect(widened({ start: 6, end: 16 }, 30, 100, 5)).toEqual({ start: 5, end: 35 });
    expect(widened({ start: 6, end: 16 }, 30, 25, 5)).toEqual({ start: 5, end: 25 });
    expect(partSize({ start: 0, end: 91 * S }, { shortest: 3 * S, longest: 90 * S })).toBe('long');
  });

  it('reads and writes places', () => {
    expect(preciseClock(74.2 * S)).toBe('1:14.2');
    expect(preciseClock(59.96 * S)).toBe('1:00.0');
    expect(samplesFrom('1:14,5')).toBe(74.5 * S);
    expect(samplesFrom('soon')).toBeNull();
    expect(waveformPath({ low: [-10, -20], high: [10, 20] } as never, 2)).toBe('M0,-10L1,-20L1,20L0,10Z');
  });
});
