import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { heardSound, engine, engines, renderMusic, request, song, stubGateway, take, version } from './testing';

const S = 48_000;
const line = (id: string, start: number | null, end: number | null) => ({
  id, section: 'Verse', text: `Line ${id}`, start_sample: start === null ? null : start * S, end_sample: end === null ? null : end * S, time_source: start === null ? '' : 'hand',
});
const wave = { per_second: 20, low: Array(1200).fill(-60), high: Array(1200).fill(60), sound_starts: S, fade_starts: 55 * S };
const heard = { lyrics: '[Verse 1]\nThe mill road', language: 'de', tempo: 92.04, musical_key: 'G major', time_signature: '4' };

function openSong(values: Record<string, unknown> = {}, answers: Parameters<typeof stubGateway>[0] = {}) {
  const made = version(1, { audio_url: '/api/assets/a/audio', language: 'en', ...values });
  const sent = stubGateway({
    'GET /api/music/songs/song:1': () => ({ song: song(), versions: [made] }),
    'GET /api/music/versions/version:1/waveform': () => wave,
    'POST /api/music/requests': () => request([take(1), take(2)], { id: 'request:9', operation: 'continue', song_id: 'song:1' }),
    'PATCH /api/music/versions/version:1': () => made,
    ...answers,
  });
  renderMusic();
  return sent;
}

async function openTool(name: string) {
  await screen.findByRole('region', { name: 'Edit version 1' });
  fireEvent.click(within(screen.getByRole('group', { name: 'Tools' })).getByRole('button', { name }));
  return within(screen.getByRole('form', { name }));
}

const page = (address: string) => window.history.replaceState(null, '', address);
beforeEach(() => page('/music?open=song%3A1'));
afterEach(() => vi.restoreAllMocks());

describe('New music before and after a song', () => {
  it('continues from the place before the fade, and drops the lines sung after it', async () => {
    const sent = openSong({ lyrics: [line('a', 5, 10), line('b', 56, 59), line('c', null, null)] });
    const tool = await openTool('Continue');
    await waitFor(() => expect(tool.getByLabelText('The old song stops at')).toHaveValue('0:55.0'));
    expect(screen.getByRole('checkbox', { name: /Line b/ })).toBeChecked();
    expect(tool.getByText(/doesn’t know when every line is sung/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('checkbox', { name: /Line c/ }));
    expect(tool.getByText('2 ticked lines go with the sound after this place.')).toBeInTheDocument();
    fireEvent.click(tool.getByLabelText('Bring the song to an end here'));
    fireEvent.change(tool.getByLabelText('Seconds to add'), { target: { value: '20' } });
    fireEvent.change(tool.getByLabelText('Lyrics for the new part'), { target: { value: 'Goodbye' } });
    expect(tool.getByText('The new version will be 1:15 long.')).toBeInTheDocument();
    fireEvent.click(tool.getByRole('button', { name: 'Make two takes' }));
    await tool.findByText('Two takes are on their way.');
    expect(sent[0]?.body).toMatchObject({ operation: 'continue', join: 55 * S, add: 20 * S, line_ids: ['b', 'c'], lyrics: 'Goodbye', style: '', ending: true });
  });

  it('keeps the new part inside what the engine can make', async () => {
    openSong({ length_samples: 200 * S }, { 'GET /api/music/versions/version:1/waveform': () => ({ ...wave, fade_starts: 200 * S }) });
    const tool = await openTool('Continue');
    fireEvent.change(tool.getByLabelText('Seconds to add'), { target: { value: '80' } });
    expect(tool.getByText('Choose 3 to 40 seconds.')).toBeInTheDocument();
    expect(tool.getByRole('button', { name: 'Make two takes' })).toBeDisabled();
  });

  it('puts an intro where the sound starts', async () => {
    const sent = openSong();
    const tool = await openTool('Add an intro');
    await waitFor(() => expect(tool.getByLabelText('The old song begins at')).toHaveValue('0:01.0'));
    fireEvent.click(tool.getByRole('button', { name: 'One take fewer' }));
    fireEvent.click(tool.getByRole('button', { name: 'Make one take' }));
    await tool.findByText('One take is on its way.');
    expect(sent[0]?.query.get('count')).toBe('1');
    expect(sent[0]?.body).toMatchObject({ operation: 'intro', join: S, add: 10 * S, lyrics: '', style: '' });
    expect(sent[0]?.body).not.toHaveProperty('ending');
  });
});

describe('Cover', () => {
  it('says what a cover does, and takes the song’s words and language', async () => {
    const sent = openSong({ lyrics: [line('a', null, null)], language: 'de' });
    const tool = await openTool('Cover');
    expect(tool.getByText('Cover makes a new version of the recording. The arrangement and the voice may change, but the singer may still sound like the original.')).toBeInTheDocument();
    expect(tool.getByLabelText('Lyrics of the cover')).toHaveValue('[Verse]\nLine a');
    fireEvent.change(tool.getByLabelText('Style of the cover'), { target: { value: '' } });
    expect(tool.getByRole('button', { name: 'Make two takes' })).toBeDisabled();
    fireEvent.change(tool.getByLabelText('Style of the cover'), { target: { value: 'bossa nova' } });
    fireEvent.click(tool.getByRole('button', { name: 'Make two takes' }));
    await tool.findByText('Two takes are on their way.');
    expect(sent[0]?.body).toMatchObject({ operation: 'cover', style: 'bossa nova', lyrics: '[Verse]\nLine a', language: 'de', instrumental: false, strength: 0.6 });
  });
});

describe('A cover in the voice of a recording', () => {
  it('asks for the voice with the recording that the cover sounds like', async () => {
    const sent = openSong({}, {
      'GET /api/music/songs': () => ({ items: [song({ id: 'song:2', title: 'Harbour', current_version_id: 'version:9', audio_url: '/a/9' })], next_cursor: '', has_more: false }),
      'GET /api/music/versions/version:9/voice': () => ({ of_a_person: true, wording: 'It is mine.' }),
    });
    const tool = await openTool('Cover');
    fireEvent.change(tool.getByLabelText('Lyrics of the cover'), { target: { value: 'La' } });
    fireEvent.click(tool.getByRole('button', { name: 'Choose the song: Make it sound like' }));
    fireEvent.click(await tool.findByRole('button', { name: 'Use Harbour: Make it sound like' }));
    fireEvent.click(tool.getByRole('radio', { name: 'The music and the voice' }));
    const mine = await tool.findByRole('checkbox', { name: 'It is mine.' });
    const make = tool.getByRole('button', { name: /^Make/ });
    expect(make).toBeDisabled();
    fireEvent.click(mine);
    fireEvent.click(make);
    await waitFor(() => expect(sent[0]?.body).toMatchObject({ operation: 'cover', sounds_like: 'version:9', in_its_voice: true, voice_confirmed: true }));
  });
});

describe('Change the singer', () => {
  const others = [song(), song({ id: 'song:2', title: 'Harbour', current_version_id: 'version:9', audio_url: '/api/assets/b/audio' })];
  const answers = (person: boolean) => ({
    'GET /api/music/songs': () => ({ items: others, next_cursor: '', has_more: false }),
    'GET /api/music/versions/version:9/voice': () => ({ of_a_person: person, wording: 'It is mine.' }),
  });
  const pickHarbour = async (tool: Awaited<ReturnType<typeof openTool>>) => {
    fireEvent.click(tool.getByRole('button', { name: 'Choose the song: The voice' }));
    fireEvent.click(await tool.findByRole('button', { name: 'Use Harbour: The voice' }));
  };

  it('asks for the song with the voice and how high it is sung, and for one take', async () => {
    const sent = openSong({}, answers(false));
    const tool = await openTool('Change the singer');
    const button = tool.getByRole('button', { name: 'Change the singer' });
    expect(button).toBeDisabled();
    expect(tool.getByText('Choose a song with the voice you want.')).toBeInTheDocument();
    await pickHarbour(tool);
    await waitFor(() => expect(button).toBeEnabled());
    expect(tool.queryByRole('checkbox')).toBeNull();
    fireEvent.change(tool.getByLabelText('How high'), { target: { value: 'octave_down' } });
    fireEvent.click(button);
    await tool.findByText(/It appears here when it is ready/);
    expect(sent[0]?.body).toMatchObject({ operation: 'singer', source_version_id: 'version:1', singer_version_id: 'version:9', shift: 'octave_down', voice_confirmed: false });
  });

  it('takes a person’s voice only once somebody says that they agreed, for each song anew', async () => {
    const sent = openSong({}, answers(true));
    const tool = await openTool('Change the singer');
    await pickHarbour(tool);
    fireEvent.click(await tool.findByRole('checkbox', { name: 'It is mine.' }));
    const button = tool.getByRole('button', { name: 'Change the singer' });
    expect(button).toBeEnabled();
    fireEvent.click(tool.getByRole('button', { name: 'Change the song: The voice' }));
    fireEvent.click(await tool.findByRole('button', { name: 'Use Harbour: The voice' }));
    expect(tool.getByRole('checkbox', { name: 'It is mine.' })).not.toBeChecked();
    expect(button).toBeDisabled();
    fireEvent.click(tool.getByRole('checkbox', { name: 'It is mine.' }));
    fireEvent.click(button);
    await waitFor(() => expect(sent[0]?.body).toMatchObject({ operation: 'singer', voice_confirmed: true }));
  });

  it('can be loaded for several songs, and unloaded again', async () => {
    const health = (wanted: boolean, note = '') => ({ ...engine().health, singer: { ...engine().health.singer, wanted, loaded: wanted, note } });
    let now = health(false);
    const sent = openSong({}, {
      'GET /api/music/engine': () => ({ ...engine(), health: now }),
      'POST /api/music/singer/load': () => { now = health(true); return now; },
      'POST /api/music/singer/unload': () => { now = health(false, 'The singer left for a new song.'); return now; },
    });
    const tool = await openTool('Change the singer');
    expect(tool.getByText(/loaded for each song and leaves after it/)).toBeInTheDocument();
    fireEvent.click(await tool.findByRole('button', { name: 'Load singer' }));
    fireEvent.click(await tool.findByRole('button', { name: 'Unload singer' }));
    expect(await tool.findByRole('button', { name: 'Load singer' })).toBeInTheDocument();
    expect(tool.getByText('The singer left for a new song.')).toBeInTheDocument();
    expect(sent.map((call) => call.path)).toEqual(['/api/music/singer/load', '/api/music/singer/unload']);
  });

  it('is loaded and unloaded by the owner of the computer alone', async () => {
    const guest = (wanted: boolean) => ({
      'GET /api/music/engines': () => engines([], { may_choose: false }),
      'GET /api/music/engine': () => ({ ...engine(), health: { ...engine().health, singer: { ...engine().health.singer, wanted, loaded: wanted } } }),
    });
    openSong({}, guest(true));
    const tool = await openTool('Change the singer');
    expect(tool.getByText('The singer is loaded and stays for your next songs.')).toBeInTheDocument();
    expect(tool.queryByRole('button', { name: /oad singer/ })).not.toBeInTheDocument();
  });

  it('says what is missing', async () => {
    const without = engine();
    openSong({}, { 'GET /api/music/engine': () => ({ ...without, health: { ...without.health, singer: { installed: false, missing: 'Install it in Models.', waits_for: '' } } }) });
    const tool = await openTool('Change the singer');
    expect(tool.getByText('Install it in Models.')).toBeInTheDocument();
    expect(tool.getByRole('button', { name: 'Change the singer' })).toBeDisabled();
  });
});

describe('A recording of one’s own', () => {
  it('is sent only after the rights are confirmed, for each file anew', async () => {
    page('/music?open=library');
    const sent = stubGateway({ 'POST /api/music/uploads': () => request([take(1)], { operation: 'upload' }) });
    renderMusic();
    fireEvent.click(await screen.findByRole('button', { name: 'Import' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Upload a recording' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Upload a recording' }));
    const form = within(screen.getByRole('group', { name: 'Upload a recording' }));
    const pick = (name: string) => fireEvent.change(form.getByLabelText('Recording'), { target: { files: [new File(['x'], name)] } });
    const rights = form.getByRole('checkbox', { name: engine().rights_wording });
    expect(rights).toBeDisabled();
    pick('demo.mp3');
    expect(rights).not.toBeChecked();
    expect(form.getByRole('button', { name: 'Upload' })).toBeDisabled();
    fireEvent.click(rights);
    expect(form.getByRole('button', { name: 'Upload' })).toBeEnabled();
    pick('song.txt');
    expect(rights).not.toBeChecked();
    expect(form.getByText('Use one of these: .wav, .mp3.')).toBeInTheDocument();
    pick('other.wav');
    fireEvent.click(rights);
    fireEvent.click(form.getByRole('button', { name: 'Upload' }));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(Object.fromEntries(sent[0]?.query ?? [])).toMatchObject({ file_name: 'other.wav', rights_confirmed: 'true' });
  });

  it('is the same upload when it is sent again after an error', async () => {
    page('/music?open=library');
    const sent = stubGateway({ 'POST /api/music/uploads': () => Response.json({ detail: 'x' }, { status: 503 }) });
    renderMusic();
    fireEvent.click(await screen.findByRole('button', { name: 'Import' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Upload a recording' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Upload a recording' }));
    const form = within(screen.getByRole('group', { name: 'Upload a recording' }));
    fireEvent.change(form.getByLabelText('Recording'), { target: { files: [new File(['x'], 'demo.wav', { lastModified: 1 })] } });
    fireEvent.click(form.getByRole('checkbox', { name: engine().rights_wording }));
    const send = form.getByRole('button', { name: 'Upload' });
    const again = async (times: number) => { fireEvent.click(send); await waitFor(() => expect(sent).toHaveLength(times)); await waitFor(() => expect(send).toBeEnabled()); };
    await again(1);
    await again(2);
    fireEvent.change(form.getByLabelText('Title'), { target: { value: 'Another name' } });
    await again(3);
    const keys = sent.map((call) => call.query.get('form_key'));
    expect(keys[1]).toBe(keys[0]);
    expect(keys[2]).not.toBe(keys[0]);
    // Enter in the title mustn't send a form that this stands in.
    expect(fireEvent.keyDown(form.getByLabelText('Title'), { key: 'Enter' })).toBe(false);
  });

  it('offers what the engine heard, and saves only what the owner takes', async () => {
    const sent = openSong({ kind: 'upload', language: '', style: '', tempo: null, musical_key: '', time_signature: '' }, {
      'GET /api/music/requests': () => ({ requests: [request([take(1, { state: 'ready', analysis: heard })], { operation: 'analyze', source_version_id: 'version:1', song_id: 'song:1' })] }),
    });
    const form = within(await screen.findByRole('form', { name: 'About this recording' }));
    expect(form.getByText(/doesn’t know the words of this recording/)).toBeInTheDocument();
    fireEvent.click(await form.findByRole('button', { name: 'Use the rest' }));
    expect(form.getByLabelText('Tempo')).toHaveValue('92');
    expect(form.getByLabelText('Lyrics of the recording')).toHaveValue('');
    expect(sent).toHaveLength(0);
    fireEvent.change(form.getByLabelText('Key'), { target: { value: '' } });
    fireEvent.click(form.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toMatchObject({ method: 'PATCH', body: { language: 'de', tempo: 92, time_signature: '4' } });
    expect(sent[0]?.body).not.toHaveProperty('lyrics');
    expect(sent[0]?.body).not.toHaveProperty('musical_key');
    // The reading isn't shown a second time among the takes, where nothing could be done with it.
    expect(screen.queryByRole('region', { name: 'Takes' })).not.toBeInTheDocument();
  });

  it('has the words of a recording read, and shows them in the form', async () => {
    const upload = (values = {}) => version(1, { kind: 'upload', language: '', tempo: null, musical_key: '', time_signature: '', ...values });
    let known = heardSound();
    let made = upload();
    const sent = openSong({}, {
      'GET /api/music/songs/song:1': () => ({ song: song(), versions: [made] }),
      'GET /api/music/versions/version:1/heard': () => known,
      'POST /api/music/versions/version:1/words': () => {
        const now = Response.json(known = heardSound({ words_state: 'making' }), { status: 202 });
        setTimeout(() => {
          known = heardSound({ words: 'Rain on the harbour' });
          made = upload({ lyrics: [{ id: 'line:1', text: 'Rain on the harbour', section: '' }] });
        }, 50);
        return now;
      },
    });
    const form = within(await screen.findByRole('form', { name: 'About this recording' }));
    fireEvent.click(await form.findByRole('button', { name: 'Read the words' }));
    expect(await form.findByText('Reading the words…')).toBeInTheDocument();
    await waitFor(() => expect(form.getByLabelText('Lyrics of the recording')).toHaveValue('Rain on the harbour'), { timeout: 4_000 });
    expect(sent.map((call) => call.path)).toEqual(['/api/music/versions/version:1/words']);
  }, 10_000);

  it('asks for a style where the recording has none', async () => {
    openSong({ kind: 'upload', style: '', tempo: null, musical_key: '', time_signature: '' });
    const tool = await openTool('Continue');
    expect(tool.getByLabelText('Style for this part')).toBeRequired();
  });
});
