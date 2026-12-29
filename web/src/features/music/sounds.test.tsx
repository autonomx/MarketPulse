import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { engine, heardSound, renderMusic, request, song, stubGateway, take, version } from './testing';

const open = (value: string) => window.history.replaceState(null, '', `/music${value ? `?open=${value}` : ''}`);
beforeEach(() => { localStorage.clear(); open(''); });
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); open(''); });

const style = (values: Record<string, unknown> = {}) => ({
  id: 'style-1', name: 'My band', engine_id: 'fake', engine_label: 'Test tones', state: 'ready', stage: '', progress: 1, error_message: '', waits_for: '',
  fits: true, byte_size: 336_000_000, created_at: '2026-12-26T10:00:00Z', finished_at: '2026-12-26T10:20:00Z',
  songs: [{ version_id: 'version:1', title: 'Leaving Home', caption: 'country', confirmed_by: 'owner', confirmed_at: '2026-12-26T10:00:00Z', wording: 'I may.' }], ...values,
});
const library = (...titles: string[]) => () => ({
  items: titles.map((title, at) => song({ id: `song:${at}`, title, current_version_id: `version:${title}`, audio_url: `/a/${at}`, style: at ? '' : 'country' })), next_cursor: null, has_more: false,
});
const styles = (list: unknown[]) => () => ({ styles: list, wording: 'I may teach with it.', fewest_songs: 2, most_songs: 40 });
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe('What a song should sound like', () => {
  it('sends a new song with a learnt style and a recording to sound like, and warns about voices', async () => {
    const sent = stubGateway({
      'GET /api/music/styles': styles([style(), style({ id: 'style-2', name: 'Other', fits: false }), style({ id: 'style-3', name: 'Half', state: 'making' })]),
      'GET /api/music/songs': library('Mill Road'),
      'POST /api/music/requests': () => Response.json(request([take(1)]), { status: 202 }),
    });
    renderMusic();
    const choice = await screen.findByLabelText('Your style');
    expect(within(choice).getAllByRole('option').map((each) => each.textContent)).toEqual(['None', 'My band']);
    fireEvent.change(choice, { target: { value: 'style-1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Choose the song: Make it sound like' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Use Mill Road: Make it sound like' }));
    expect(screen.getByText(/use a voice only if its owner agrees/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Write Lyrics' }));
    // The style text has no say while the recording leads, so it isn't there to fill in.
    expect(screen.getByLabelText('Style')).not.toBeVisible();
    type('Lyrics', 'One line');
    expect(within(screen.getByRole('radiogroup', { name: 'Singer' })).getAllByRole('radio').map((each) => each.closest('label')?.textContent)).toEqual(['As recorded', 'A man', 'A woman']);
    fireEvent.click(screen.getByRole('radio', { name: 'A man' }));
    fireEvent.click(screen.getByRole('button', { name: 'Make two takes' }));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]?.body).toMatchObject({ trained_style: 'style-1', sounds_like: 'version:Mill Road', style: '', singer: 'male' });
    fireEvent.click(screen.getByRole('radio', { name: 'My style text' }));
    expect(screen.getByLabelText('Style')).toBeVisible();
    type('Style', 'folk');
    fireEvent.click(screen.getByRole('button', { name: 'Make two takes' }));
    await waitFor(() => expect(sent).toHaveLength(2));
    expect(sent[1]?.body).toMatchObject({ sounds_like: 'version:Mill Road', style: 'folk' });
    fireEvent.click(screen.getByRole('button', { name: 'Take the song away: Make it sound like' }));
    fireEvent.click(screen.getByRole('button', { name: 'Make two takes' }));
    await waitFor(() => expect(sent).toHaveLength(3));
    expect(sent[2]?.body).toMatchObject({ sounds_like: '', style: 'folk', singer: 'male' });
    // Nobody sings an instrumental.
    fireEvent.click(screen.getByLabelText('Instrumental'));
    expect(screen.queryByRole('radiogroup', { name: 'Singer' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Make two takes' }));
    await waitFor(() => expect(sent).toHaveLength(4));
    expect(sent[3]?.body).toMatchObject({ instrumental: true, singer: '' });
  });

  it('has a song sung in the recording’s own voice too, once its owner agreed, for each recording anew', async () => {
    const sent = stubGateway({
      'GET /api/music/songs': library('Mill Road', 'Harbour'),
      'GET /api/music/versions/version:Mill Road/voice': () => ({ of_a_person: true, wording: 'It is mine.' }),
      'GET /api/music/versions/version:Harbour/voice': () => ({ of_a_person: false, wording: 'It is mine.' }),
      'POST /api/music/requests': () => Response.json(request([take(1)]), { status: 202 }),
    });
    renderMusic();
    fireEvent.click(await screen.findByRole('button', { name: 'Choose the song: Make it sound like' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Use Mill Road: Make it sound like' }));
    fireEvent.click(screen.getByRole('button', { name: 'Write Lyrics' }));
    type('Lyrics', 'One line');
    const make = screen.getByRole('button', { name: 'Make two takes' });
    // The music alone, until somebody asks for the voice.
    expect(screen.getByRole('radio', { name: 'The music' })).toBeChecked();
    expect(make).toBeEnabled();
    fireEvent.click(screen.getByRole('radio', { name: 'The music and the voice' }));
    const mine = await screen.findByRole('checkbox', { name: 'It is mine.' });
    expect(screen.getByText('Confirm whose voice it is.')).toBeInTheDocument();
    expect(make).toBeDisabled();
    fireEvent.click(mine);
    fireEvent.click(make);
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]?.body).toMatchObject({ sounds_like: 'version:Mill Road', in_its_voice: true, voice_confirmed: true });
    // An agreement is about one voice.
    const pick = async (title: string) => {
      fireEvent.click(screen.getByRole('button', { name: 'Change the song: Make it sound like' }));
      fireEvent.click(await screen.findByRole('button', { name: `Use ${title}: Make it sound like` }));
    };
    await pick('Mill Road');
    expect(await screen.findByRole('checkbox', { name: 'It is mine.' })).not.toBeChecked();
    // A voice that Omnix made up needs nobody's.
    await pick('Harbour');
    await waitFor(() => expect(make).toBeEnabled());
    expect(screen.queryByRole('checkbox', { name: 'It is mine.' })).not.toBeInTheDocument();
    fireEvent.click(make);
    await waitFor(() => expect(sent).toHaveLength(2));
    expect(sent[1]?.body).toMatchObject({ sounds_like: 'version:Harbour', in_its_voice: true, voice_confirmed: false });
    // Nobody sings an instrumental, and without a recording there is no voice.
    fireEvent.click(screen.getByLabelText('Instrumental'));
    expect(screen.queryByRole('radio', { name: 'The music and the voice' })).not.toBeInTheDocument();
    fireEvent.click(make);
    await waitFor(() => expect(sent).toHaveLength(3));
    expect(sent[2]?.body).toMatchObject({ instrumental: true, in_its_voice: false, voice_confirmed: false });
    fireEvent.click(screen.getByLabelText('Instrumental'));
    fireEvent.click(screen.getByRole('button', { name: 'Take the song away: Make it sound like' }));
    fireEvent.click(make);
    await waitFor(() => expect(sent).toHaveLength(4));
    expect(sent[3]?.body).toMatchObject({ sounds_like: '', in_its_voice: false });
  });

  it('says why the recording’s voice can’t be had, and makes the song without it', async () => {
    localStorage.setItem('omnix.music.create.v1', JSON.stringify({ mode: 'write', lyrics: 'La', likeVersion: 'version:1', likeTitle: 'Toss', alsoVoice: true, voiceAgreed: true }));
    const without = engine();
    stubGateway({
      'GET /api/music/engine': () => ({ ...without, health: { ...without.health, singer: { ...without.health.singer, installed: false, missing: 'Install it in Models.' } } }),
      'GET /api/music/versions/version:1/voice': () => ({ of_a_person: false, wording: 'It is mine.' }),
    });
    renderMusic();
    expect((await screen.findAllByText('Install it in Models.')).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Make two takes' })).toBeDisabled();
    fireEvent.click(screen.getByRole('radio', { name: 'The music' }));
    expect(screen.getByRole('button', { name: 'Make two takes' })).toBeEnabled();
  });

  it('asks again whose voice it is when the page is opened anew', async () => {
    localStorage.setItem('omnix.music.create.v1', JSON.stringify({ mode: 'write', lyrics: 'La', likeVersion: 'version:1', likeTitle: 'Toss', alsoVoice: true, voiceAgreed: true }));
    stubGateway({ 'GET /api/music/versions/version:1/voice': () => ({ of_a_person: true, wording: 'It is mine.' }) });
    renderMusic();
    expect(await screen.findByRole('checkbox', { name: 'It is mine.' })).not.toBeChecked();
    expect(screen.getByRole('button', { name: 'Make two takes' })).toBeDisabled();
  });

  it('says of a take that it kept the singer it was made with, and why', async () => {
    stubGateway({ 'GET /api/music/requests': () => ({ requests: [request([take(1, { state: 'ready', audio_url: '/a/1', voice_not_changed: 'There is too little singing.' })], { inputs: { style: '', sounds_like: 'version:1', in_its_voice: true } })] }) });
    renderMusic();
    expect(await screen.findByText('Sung by the singer it was made with. There is too little singing.')).toBeInTheDocument();
    expect(screen.getByText('Sounds like the recording you chose, in its voice')).toBeInTheDocument();
  });

  it('lets a take that waits for its voice stay as it was made, and throws nothing away for that', async () => {
    const waiting = take(1, { state: 'waiting', stage: 'The audio service is not answering', music_made: true });
    let now = waiting;
    const sent = stubGateway({
      'GET /api/music/requests': () => ({ requests: [request([now], { inputs: { style: '', sounds_like: 'version:1', in_its_voice: true } })] }),
      'POST /api/music/requests/request:1/takes/1/as-made': () => { now = take(1, { state: 'ready', audio_url: '/a/1', voice_not_changed: 'Changing the voice was stopped.' }); return request([now]); },
    });
    renderMusic();
    fireEvent.click(await screen.findByRole('button', { name: 'Keep the singer of take 1' }));
    expect(await screen.findByText('Sung by the singer it was made with. Changing the voice was stopped.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Keep the singer of take 1' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Cancel take 1' })).toBeNull();
    expect(sent.some((call) => call.method === 'DELETE')).toBe(false);
  });

  it('lets the recording go before what the chat model wrote, not before what the owner types', async () => {
    const draft = { title: 'Coin', style: 'rap', lyrics: 'La', tempo: 92, musical_key: 'F minor', time_signature: '4' };
    // From before the form knew whose its measures were.
    localStorage.setItem('omnix.music.create.v1', JSON.stringify({ mode: 'write', lyrics: 'Old', style: 'old', tempo: '80', likeVersion: 'version:1', likeTitle: 'Toss' }));
    const sent = stubGateway({
      'GET /api/music/versions/version:1/heard': () => heardSound({ style: 'a gentle folk ballad', saved: true }),
      'POST /api/music/lyrics': () => Response.json({ id: 'job:draft', state: 'waiting', message: '', draft: null }, { status: 202 }),
      'GET /api/music/lyrics/job:draft': () => ({ id: 'job:draft', state: 'ready', message: '', draft }),
      'POST /api/music/requests': () => Response.json(request([take(1)]), { status: 202 }),
    });
    renderMusic();
    expect(await screen.findByLabelText('How the recording sounds')).toHaveValue('a gentle folk ballad');
    expect(screen.getByText('a gentle folk ballad', { selector: 'q' })).toBeVisible();
    expect(screen.getByLabelText('Tempo')).toHaveValue('');
    expect(screen.getByLabelText('Tempo')).toHaveAttribute('placeholder', 'As the recording');
    type('Key', 'D minor');
    fireEvent.click(screen.getByRole('button', { name: 'Describe' }));
    type('Describe the song', 'a bard and a coin');
    expect(screen.getByText(/to suit the recording/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Write the lyrics' }));
    await waitFor(() => expect(screen.getByLabelText('Title')).toHaveValue('Coin'));
    expect(sent[0]?.body).toMatchObject({ style: '', sounds_like: 'version:1', words_like: '' });
    fireEvent.click(screen.getByRole('button', { name: 'Make two takes' }));
    await waitFor(() => expect(sent).toHaveLength(2));
    expect(sent[1]?.body).toMatchObject({ sounds_like: 'version:1', style: '', tempo: null, musical_key: 'D minor', time_signature: '' });
    // Without the recording, what the chat model wrote counts again.
    fireEvent.click(screen.getByRole('radio', { name: /My style text/ }));
    expect(screen.getByLabelText('Tempo')).toHaveValue('92');
    expect(screen.getByLabelText('Style')).toHaveValue('old');
  });

  it('has the music model listen to the recording only when the owner says so', async () => {
    localStorage.setItem('omnix.music.create.v1', JSON.stringify({ likeVersion: 'version:1', likeTitle: 'Toss' }));
    let asked = false;
    const sent = stubGateway({
      'GET /api/music/requests': () => ({ requests: asked ? [request([take(1, { stage: 'Listening' })], { operation: 'analyze', source_version_id: 'version:1' })] : [] }),
      'POST /api/music/requests': () => { asked = true; return Response.json(request([take(1)]), { status: 202 }); },
    });
    renderMusic();
    const listen = await screen.findByRole('button', { name: 'Listen to it now' });
    expect(sent).toHaveLength(0);
    fireEvent.click(listen);
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Listen to it now' })).not.toBeInTheDocument());
    expect(sent[0]?.body).toMatchObject({ operation: 'analyze', source_version_id: 'version:1', describe_anew: true });
  });

  it('keeps the owner’s own description of the recording, and asks before it is replaced', async () => {
    localStorage.setItem('omnix.music.create.v1', JSON.stringify({ likeVersion: 'version:1', likeTitle: 'Toss' }));
    let known = heardSound({ style: 'a woman sings', saved: true });
    const ask = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true);
    const sent = stubGateway({
      'GET /api/music/versions/version:1/heard': () => known,
      'PUT /api/music/versions/version:1/heard': ({ body }) => { known = { ...known, style: String(body.style), edited: true }; return known; },
      'POST /api/music/requests': () => Response.json(request([take(1)]), { status: 202 }),
    });
    renderMusic();
    const box = await screen.findByLabelText('How the recording sounds');
    expect(box).toHaveValue('a woman sings');
    expect(screen.queryByRole('button', { name: 'Save', hidden: true })).not.toBeInTheDocument();
    fireEvent.change(box, { target: { value: 'a man sings, lute' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save', hidden: true }));
    expect(await screen.findByText('in your words')).toBeInTheDocument();
    expect(sent[0]?.body).toEqual({ style: 'a man sings, lute' });
    const again = screen.getByRole('button', { name: 'Listen again', hidden: true });
    fireEvent.click(again);
    expect(sent).toHaveLength(1);
    fireEvent.click(again);
    await waitFor(() => expect(sent).toHaveLength(2));
    expect(ask).toHaveBeenCalledTimes(2);
    expect(sent[1]?.body).toMatchObject({ operation: 'analyze', describe_anew: true });
  });

  it('reads the recording’s words, takes corrections, and has new ones written that way', async () => {
    localStorage.setItem('omnix.music.create.v1', JSON.stringify({ likeVersion: 'version:1', likeTitle: 'Toss', soundFrom: 'style' }));
    let known = heardSound();
    const sent = stubGateway({
      'GET /api/music/versions/version:1/heard': () => known,
      'POST /api/music/versions/version:1/words': () => {
        const now = Response.json(known = heardSound({ words_state: 'making' }), { status: 202 });
        setTimeout(() => { known = heardSound({ words: 'Rain on the harber' }); }, 50);
        return now;
      },
      'PATCH /api/music/versions/version:1': ({ body }) => { known = heardSound({ words: String(body.lyrics) }); return version(1); },
      'POST /api/music/lyrics': () => Response.json({ id: 'job:draft', state: 'waiting', message: '', draft: null }, { status: 202 }),
    });
    renderMusic();
    expect(await screen.findByText('not known yet')).toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: /^Write in the style of these words/ })).not.toBeInTheDocument();
    // In reach without opening anything.
    const read = screen.getByRole('button', { name: 'Read the words' });
    expect(read).toBeVisible();
    fireEvent.click(read);
    expect(await screen.findByText('Reading the words…')).toBeInTheDocument();
    expect(await screen.findByText('one line', undefined, { timeout: 4_000 })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Words of the recording'), { target: { value: 'Rain on the harbour' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save', hidden: true }));
    await waitFor(() => expect(sent.at(-1)).toMatchObject({ method: 'PATCH', body: { lyrics: 'Rain on the harbour' } }));
    fireEvent.click(screen.getByRole('checkbox', { name: /^Write in the style of these words/ }));
    expect(screen.getByText(/in the style of the recording’s words/)).toBeInTheDocument();
    type('Describe the song', 'a bard and a coin');
    fireEvent.click(screen.getByRole('button', { name: 'Write style and lyrics' }));
    await waitFor(() => expect(sent.at(-1)).toMatchObject({ path: '/api/music/lyrics', body: { words_like: 'version:1', sounds_like: '' } }));
    // Another recording has other words.
    fireEvent.click(screen.getByRole('button', { name: 'Take the song away: Make it sound like' }));
    expect(JSON.parse(localStorage.getItem('omnix.music.create.v1') ?? '{}')).toMatchObject({ likeWords: false });
  }, 10_000);

  it('says that speech recognition has to be started, and why a reading failed', async () => {
    localStorage.setItem('omnix.music.create.v1', JSON.stringify({ likeVersion: 'version:1', likeTitle: 'Toss' }));
    const sent = stubGateway({
      'GET /api/music/versions/version:1/heard': () => heardSound({ words_state: 'failed', words_message: 'No words were heard.' }),
      'POST /api/music/versions/version:1/words': () => Response.json({ detail: { code: 'music_speech_off', message: 'Start it from the Omnix launcher.' } }, { status: 409 }),
      'DELETE /api/music/versions/version:1/words': () => heardSound(),
    });
    renderMusic();
    expect(await screen.findByText('No words were heard.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Read the words', hidden: true }));
    expect(await screen.findByText(/Start it from the Omnix launcher/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Put away', hidden: true }));
    await waitFor(() => expect(sent.at(-1)?.method).toBe('DELETE'));
  });

  it('keeps them with the style, and in reach before anything is written', async () => {
    stubGateway({ 'GET /api/music/styles': styles([style()]) });
    renderMusic();
    await screen.findByLabelText('Your style');
    const group = screen.getByRole('group', { name: 'How it should sound' });
    expect(within(group).getByRole('group', { name: 'Make it sound like' })).toBeVisible();
    expect(within(group).getByLabelText('Style')).not.toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Write Lyrics' }));
    expect(within(group).getByLabelText('Style')).toBeVisible();
    expect(within(group).getByLabelText('Your style')).toBeVisible();
    expect(within(group).getByRole('group', { name: 'Make it sound like' })).toBeVisible();
  });

  it('asks for the rights to a recording that is uploaded from there, and uses it once it is read in', async () => {
    let read = false;
    const sent = stubGateway({
      'GET /api/music/requests/request:1': () => request([take(1, read ? { state: 'ready', version_id: 'version:up' } : {})], { operation: 'upload' }),
      'POST /api/music/requests': () => Response.json(request([take(1)]), { status: 202 }),
      'POST /api/music/uploads': () => Response.json(request([take(1)], { operation: 'upload', title: 'mill' }), { status: 202 }),
    });
    renderMusic();
    fireEvent.click(await screen.findByRole('button', { name: 'Upload a recording' }));
    const group = screen.getByRole('group', { name: 'Upload a recording' });
    fireEvent.change(within(group).getByLabelText('Recording'), { target: { files: [new File(['x'], 'mill.mp3')] } });
    const upload = within(group).getByRole('button', { name: 'Upload' });
    expect(upload).toBeDisabled();
    fireEvent.click(within(group).getByLabelText('I have the right to use it.'));
    fireEvent.click(upload);
    expect(await screen.findByText(/The recording is being read in/)).toBeInTheDocument();
    expect(sent[0]?.query.get('rights_confirmed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Write Lyrics' }));
    type('Lyrics', 'One line');
    expect(screen.getByText('The recording is still being read in.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Make two takes' })).toBeDisabled();
    read = true;
    await waitFor(() => expect(screen.getByRole('button', { name: 'Make two takes' })).toBeEnabled(), { timeout: 4_000 });
    expect(screen.getByRole('radio', { name: /^The recording/ })).toBeChecked();
    fireEvent.click(screen.getByRole('button', { name: 'Make two takes' }));
    await waitFor(() => expect(sent).toHaveLength(2));
    expect(sent[1]?.body).toMatchObject({ sounds_like: 'version:up', style: '' });
  });

  it('says why an upload can’t be used, and chooses nothing', async () => {
    localStorage.setItem('omnix.music.create.v1', JSON.stringify({ likeRequest: 'request:1', likeTitle: 'mill' }));
    stubGateway({ 'GET /api/music/requests/request:1': () => request([take(1, { state: 'failed', error_message: 'This file has no sound.' })], { operation: 'upload' }) });
    renderMusic();
    expect(await screen.findByText('This file has no sound.')).toBeInTheDocument();
    expect(screen.queryByRole('radiogroup', { name: 'What leads the sound?' })).not.toBeInTheDocument();
  });

  it('offers neither with an engine that can’t', async () => {
    const plain = engine();
    stubGateway({ 'GET /api/music/engine': () => ({ ...plain, info: { ...plain.info, styles: false, sounds_like: false } }), 'GET /api/music/styles': styles([style()]) });
    renderMusic();
    expect(await screen.findByText(/Test tones isn’t loaded/)).toBeInTheDocument();
    expect(screen.queryByLabelText('Your style')).not.toBeInTheDocument();
    expect(screen.queryByText(/Make it sound like/)).not.toBeInTheDocument();
    // The studio's own styles work with every engine; only teaching one needs an engine that can.
    fireEvent.click(screen.getByRole('button', { name: 'Styles' }));
    expect(await screen.findByRole('button', { name: 'Create a Custom Style' })).toBeDisabled();
  });

  it('says on a version what it was made to sound like', async () => {
    open('song:1');
    stubGateway({ 'GET /api/music/songs/song:1': () => ({ song: song(), versions: [version(1, { engine: { trained_style_name: 'My band', sounds_like_title: 'Mill Road' } })] }) });
    renderMusic();
    expect(await screen.findByText('Made in your style “My band”. Made to sound like “Mill Road”.')).toBeInTheDocument();
  });
});

describe('Styles', () => {
  it('plays a style of the studio, and puts it into the next song', async () => {
    open('styles');
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    stubGateway({});
    renderMusic();
    fireEvent.click(await screen.findByRole('button', { name: /^Play .*March/ }));
    expect(play).toHaveBeenCalled();
    const preview = within(screen.getByRole('region', { name: 'Preview of March' }));
    const words = preview.getByText((_, element) => element?.tagName === 'Q').textContent;
    fireEvent.click(preview.getByRole('button', { name: 'Use Style' }));
    expect(await screen.findByLabelText('Style')).toHaveValue(words);
    expect(screen.getByRole('button', { name: 'Write Lyrics' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('offers the same styles in the form, and has the lyrics written to suit the chosen one', async () => {
    const ask = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const sent = stubGateway({ 'POST /api/music/lyrics': () => Response.json({ id: 'job:draft', state: 'waiting', message: '', draft: null }, { status: 202 }) });
    renderMusic();
    const choice = screen.getByLabelText('Built-in style');
    expect(within(choice).getAllByRole('option').map((each) => each.textContent).slice(1)).toEqual(['Medieval Folk', 'Tavern', 'Epic Orchestral', 'March', 'Ballad', 'Mystic']);
    fireEvent.change(choice, { target: { value: 'march' } });
    fireEvent.change(choice, { target: { value: 'tavern' } });
    const words = screen.getByLabelText<HTMLTextAreaElement>('Style').value;
    expect(words).not.toBe('');
    type('Describe the song', 'a song about a lost boot');
    fireEvent.click(screen.getByRole('button', { name: 'Write the lyrics' }));
    await waitFor(() => expect(sent[0]?.body).toMatchObject({ part: 'song', style: words }));
    expect(ask).not.toHaveBeenCalled();
  });

  it('shows the owner’s own words as no built-in style, and keeps them after a no', () => {
    const ask = vi.spyOn(window, 'confirm').mockReturnValue(false);
    stubGateway({});
    renderMusic();
    const choice = screen.getByLabelText('Built-in style');
    fireEvent.change(choice, { target: { value: 'tavern' } });
    type('Style', 'my own words');
    expect(choice).toHaveValue('own');
    fireEvent.change(choice, { target: { value: 'ballad' } });
    expect(ask).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText('Style')).toHaveValue('my own words');
    type('Style', '');
    fireEvent.change(choice, { target: { value: 'ballad' } });
    expect(choice).toHaveValue('ballad');
    fireEvent.change(choice, { target: { value: '' } });
    expect(screen.getByLabelText('Style')).toHaveValue('');
  });

  it('replaces a style the owner wrote only after a yes', async () => {
    const ask = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true);
    stubGateway({});
    renderMusic();
    type('Style', 'my own words');
    fireEvent.click(screen.getByRole('button', { name: 'Styles' }));
    const use = await screen.findByRole('button', { name: 'Use Style' });
    fireEvent.click(use);
    expect(ask).toHaveBeenCalledTimes(1);
    expect(use).toBeInTheDocument();
    fireEvent.click(use);
    expect(await screen.findByLabelText('Style')).not.toHaveValue('my own words');
  });

  it('learns only from recordings that were confirmed one by one', async () => {
    open('styles');
    const sent = stubGateway({
      'GET /api/music/styles': styles([]), 'GET /api/music/songs': library('Mill Road', 'Old Tape'),
      'POST /api/music/styles': () => Response.json(style({ state: 'waiting' }), { status: 202 }),
    });
    renderMusic();
    const teach = await screen.findByRole('button', { name: 'Create a Custom Style' });
    await waitFor(() => expect(teach).toBeEnabled());
    fireEvent.click(teach);
    type('Name of the style', 'My band');
    fireEvent.click(await screen.findByRole('button', { name: 'Use Mill Road: Recordings to learn from' }));
    fireEvent.click(screen.getByRole('button', { name: 'Use Mill Road: Recordings to learn from' }));
    expect(screen.getByText('“Mill Road” is already chosen.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Use Old Tape: Recordings to learn from' }));
    const learn = screen.getByRole('button', { name: 'Learn this style' });
    const tape = screen.getAllByRole('listitem').find((row) => row.getAttribute('aria-label') === 'Old Tape') as HTMLElement;
    expect(screen.getByText('Say how each recording sounds.')).toBeInTheDocument();
    fireEvent.change(within(tape).getByLabelText('How it sounds'), { target: { value: 'hiss and piano' } });
    const ticks = screen.getAllByLabelText(/^I confirm this for/);
    ticks.forEach((tick) => expect(tick).not.toBeChecked());
    fireEvent.click(ticks[0] as HTMLElement);
    expect(learn).toBeDisabled();
    fireEvent.click(ticks[1] as HTMLElement);
    fireEvent.click(learn);
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]?.body).toMatchObject({ name: 'My band', songs: [
      { version_id: 'version:Mill Road', caption: 'country', confirmed: true }, { version_id: 'version:Old Tape', caption: 'hiss and piano', confirmed: true },
    ] });
  });

  it('shows how far a style is, and stops or deletes one after asking', async () => {
    open('styles');
    const ask = vi.spyOn(window, 'confirm').mockReturnValue(true);
    const sent = stubGateway({
      'GET /api/music/styles': styles([style({ id: 'a', name: 'Waiting one', state: 'waiting', stage: 'Waiting for a quiet moment.', waits_for: 'quiet' }), style({ id: 'b', name: 'Done one' })]),
      'POST /api/music/styles/a/now': () => style(), 'DELETE /api/music/styles/a': () => new Response(null, { status: 204 }),
    });
    renderMusic();
    const waiting = await screen.findByRole('listitem', { name: 'Waiting one' });
    expect(within(waiting).getByText('Waiting for a quiet moment.')).toBeInTheDocument();
    fireEvent.click(within(waiting).getByRole('button', { name: 'Learn it now' }));
    await waitFor(() => expect(sent.at(-1)?.path).toBe('/api/music/styles/a/now'));
    fireEvent.click(within(waiting).getByRole('button', { name: 'Stop' }));
    expect(ask).toHaveBeenCalledWith(expect.stringContaining('Stop learning “Waiting one”?'));
    await waitFor(() => expect(sent.at(-1)?.method).toBe('DELETE'));
    expect(within(screen.getByRole('listitem', { name: 'Done one' })).getByText('Ready · 336 MB')).toBeInTheDocument();
  });
});
