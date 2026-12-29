import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { engine, engines, renderMusic, request, stubGateway, take } from './testing';

beforeEach(() => localStorage.clear());
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
/** The form opens on the description; the words themselves are behind the other half of the switch. */
const turnTo = (half: 'Describe' | 'Write Lyrics') => fireEvent.click(screen.getByRole('button', { name: half }));

describe('Create a song', () => {
  it('sends the form as typed, and shows the two takes with what they wait for', async () => {
    let asked: unknown[] = [];
    const sent = stubGateway({
      'GET /api/music/requests': () => ({ requests: asked }),
      'POST /api/music/requests': () => {
        const made = request([take(1, { waits_for: 'quiet', stage: 'Waiting until nothing has been spoken for three minutes.' }), take(2)]);
        asked = [made];
        return Response.json(made, { status: 202 });
      },
      'POST /api/music/requests/request:1/now': () => asked[0],
    });
    renderMusic();
    turnTo('Write Lyrics');
    expect(await screen.findByText('Your generated songs and edits will appear here.')).toBeInTheDocument();
    const make = screen.getByRole('button', { name: 'Make two takes' });
    expect(make).toBeDisabled();
    type('Title', 'Leaving Home');
    type('Style', 'country, slow');
    type('Lyrics', '[Verse 1]\nThe mill road');
    type('Length', '3:20');
    type('Tempo', '72');
    fireEvent.click(make);
    const card = await screen.findByRole('article', { name: 'Leaving Home' });
    expect(sent[0]?.body).toMatchObject({
      operation: 'create', title: 'Leaving Home', style: 'country, slow', lyrics: '[Verse 1]\nThe mill road', language: 'en',
      length_seconds: 200, tempo: 72, instrumental: false,
    });
    expect(within(card).getByText('Waiting until nothing has been spoken for three minutes.')).toBeInTheDocument();
    expect(within(card).getByText(/Place 2 in the queue/)).toBeInTheDocument();
    fireEvent.click(within(card).getByRole('button', { name: 'Make it now' }));
    await waitFor(() => expect(sent.at(-1)?.path).toBe('/api/music/requests/request:1/now'));
  });

  it('gives a changed form a new key, and keeps the key of an unchanged one', async () => {
    const sent = stubGateway({ 'POST /api/music/requests': () => Response.json(request([take(1)]), { status: 202 }) });
    renderMusic();
    turnTo('Write Lyrics');
    type('Style', 'folk');
    type('Lyrics', 'One line');
    const make = screen.getByRole('button', { name: 'Make two takes' });
    fireEvent.click(make);
    await waitFor(() => expect(sent).toHaveLength(1));
    await waitFor(() => expect(make).not.toHaveAttribute('data-loading'));
    fireEvent.click(make);
    expect(await screen.findByText(/You already asked for this song/)).toBeInTheDocument();
    expect(sent[1]?.body.form_key).toBe(sent[0]?.body.form_key);
    type('Style', 'folk, fast');
    fireEvent.click(make);
    await waitFor(() => expect(sent).toHaveLength(3));
    expect(sent[2]?.body.form_key).not.toBe(sent[1]?.body.form_key);
  });

  it('clears every field with one button, and can take that back', async () => {
    stubGateway({});
    renderMusic();
    expect(screen.getByRole('button', { name: 'Reset' })).toBeDisabled();
    type('Describe the song', 'A mill on a river');
    turnTo('Write Lyrics');
    type('Title', 'The Mill');
    type('Lyrics', 'One line');
    type('Tempo', '72');
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    for (const label of ['Describe the song', 'Title', 'Lyrics', 'Tempo']) expect(screen.getByLabelText(label)).toHaveValue('');
    fireEvent.click(screen.getByRole('button', { name: 'Undo reset' }));
    expect(screen.getByLabelText('Describe the song')).toHaveValue('A mill on a river');
    expect(screen.getByLabelText('Lyrics')).toHaveValue('One line');
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    type('Title', 'Another');
    expect(screen.getByRole('button', { name: 'Reset' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Undo reset' })).toBeNull();
  });

  it('asks again for a song to be made now, when it still waits', async () => {
    const waiting = request([take(1, { waits_for: 'quiet', stage: 'Waiting.' })]);
    const sent = stubGateway({ 'GET /api/music/requests': () => ({ requests: [waiting] }), 'POST /api/music/requests/request:1/now': () => waiting });
    renderMusic();
    const now = await screen.findByRole('button', { name: 'Make it now' });
    fireEvent.click(now);
    await waitFor(() => expect(sent).toHaveLength(1));
    await waitFor(() => expect(now).toBeEnabled());
    fireEvent.click(now);
    await waitFor(() => expect(sent).toHaveLength(2));
  });

  it('leaves out a project that is gone, and knows after a visit elsewhere what it asked for', async () => {
    let projects = [{ id: 'project:1', name: 'Album', songs: 0, created_at: '2026-12-25T10:00:00Z' }];
    const sent = stubGateway({
      'GET /api/music/projects': () => ({ projects }),
      'POST /api/music/requests': () => Response.json(request([take(1)]), { status: 202 }),
    });
    const first = renderMusic();
    turnTo('Write Lyrics');
    type('Style', 'folk');
    type('Lyrics', 'One line');
    fireEvent.change(await screen.findByLabelText('Project'), { target: { value: 'project:1' } });
    first.unmount();
    projects = [{ id: 'project:2', name: 'Another', songs: 0, created_at: '2026-12-25T10:00:00Z' }];
    const second = renderMusic();
    expect(await screen.findByLabelText('Project')).toHaveValue('');
    fireEvent.click(screen.getByRole('button', { name: 'Make two takes' }));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]?.body.project_id ?? '').toBe('');
    await waitFor(() => expect(localStorage.length).toBeGreaterThan(0));
    await waitFor(() => expect(JSON.stringify({ ...localStorage })).toContain('request:1'));
    second.unmount();
    renderMusic();
    await screen.findByLabelText('Project');
    fireEvent.click(screen.getByRole('button', { name: 'Make two takes' }));
    expect(await screen.findByText(/You already asked for this song/)).toBeInTheDocument();
  });

  it('puts a draft into the form, and what was there back', async () => {
    const sent = stubGateway({
      'POST /api/music/lyrics': () => Response.json({ id: 'job:draft', state: 'waiting', message: '', draft: null }, { status: 202 }),
      'GET /api/music/lyrics/job:draft': () => ({
        id: 'job:draft', state: 'ready', message: '',
        draft: { title: 'Mill Road', style: 'country', lyrics: '[Verse 1]\nThe road', tempo: 72, musical_key: 'G major', time_signature: '3' },
      }),
    });
    renderMusic();
    type('Style', 'my own style');
    type('Describe the song', 'a slow country song');
    // The owner’s words are kept unless they let the chat model write the style.
    fireEvent.change(screen.getByLabelText('Built-in style'), { target: { value: '' } });
    expect(screen.getByLabelText('Style')).toHaveValue('my own style');
    fireEvent.click(screen.getByRole('button', { name: 'Write style and lyrics' }));
    await waitFor(() => expect(screen.getByLabelText('Style')).toHaveValue('country'));
    expect(sent[0]?.body).toMatchObject({ description: 'a slow country song', style: '', language: 'en', instrumental: false });
    expect(screen.getByLabelText('Lyrics')).toHaveValue('[Verse 1]\nThe road');
    expect(screen.getByLabelText('Time signature')).toHaveValue('3');
    fireEvent.click(screen.getByRole('button', { name: 'Put back what I had' }));
    expect(screen.getByLabelText('Style')).toHaveValue('my own style');
    expect(sent.filter((call) => call.path === '/api/music/requests')).toHaveLength(0);
  });

  it('has the words written to suit a style of the owner’s own, and a style of its own written anew', async () => {
    let written = 0;
    const sent = stubGateway({
      'POST /api/music/lyrics': () => Response.json({ id: `job:${++written}`, state: 'waiting', message: '', draft: null }, { status: 202 }),
      ...Object.fromEntries([1, 2, 3].map((number) => [`GET /api/music/lyrics/job:${number}`, () => ({
        id: `job:${number}`, state: 'ready', message: '',
        draft: { title: `Draft ${number}`, style: `style ${number}`, lyrics: 'La', tempo: null, musical_key: '', time_signature: '' },
      })])),
    });
    renderMusic();
    type('Style', 'slow sea shanty');
    expect(screen.getByLabelText('Built-in style')).toHaveDisplayValue('My own words: slow sea shanty');
    type('Describe the song', 'a harbour in the rain');
    fireEvent.click(screen.getByRole('button', { name: 'Write the lyrics' }));
    await waitFor(() => expect(screen.getByLabelText('Title')).toHaveValue('Draft 1'));
    expect(screen.getByLabelText('Style')).toHaveValue('slow sea shanty');
    turnTo('Describe');
    fireEvent.change(screen.getByLabelText('Built-in style'), { target: { value: '' } });
    for (const number of [2, 3]) {
      turnTo('Describe');
      fireEvent.click(screen.getByRole('button', { name: 'Write style and lyrics' }));
      await waitFor(() => expect(screen.getByLabelText('Style')).toHaveValue(`style ${number}`));
    }
    expect(sent.map((call) => call.body.style)).toEqual(['slow sea shanty', '', '']);
  });

  it('has only the lyrics written, to suit the style, and leaves the rest of the form alone', async () => {
    const sent = stubGateway({
      'POST /api/music/lyrics': () => Response.json({ id: 'job:words', state: 'waiting', message: '', draft: null }, { status: 202 }),
      'GET /api/music/lyrics/job:words': () => ({
        id: 'job:words', state: 'ready', message: '',
        draft: { title: '', style: '', lyrics: '[Verse 1]\nThe road', tempo: null, musical_key: '', time_signature: '' },
      }),
    });
    renderMusic();
    turnTo('Write Lyrics');
    const write = screen.getByRole('button', { name: 'Write lyrics' });
    expect(write).toBeDisabled();
    type('Title', 'My title');
    type('Style', 'my own style');
    type('Tempo', '90');
    type('Lyrics', 'My words');
    type('What the lyrics are about', 'leaving home at dawn');
    fireEvent.click(write);
    await waitFor(() => expect(screen.getByLabelText('Lyrics')).toHaveValue('[Verse 1]\nThe road'));
    expect(sent[0]?.body).toMatchObject({ part: 'lyrics', description: 'leaving home at dawn', style: 'my own style', language: 'en', instrumental: false });
    expect(screen.getByLabelText('Title')).toHaveValue('My title');
    expect(screen.getByLabelText('Style')).toHaveValue('my own style');
    expect(screen.getByLabelText('Tempo')).toHaveValue('90');
    type('Style', 'another style');
    fireEvent.click(screen.getByRole('button', { name: 'Put back what I had' }));
    expect(screen.getByLabelText('Lyrics')).toHaveValue('My words');
    expect(screen.getByLabelText('Style')).toHaveValue('another style');
    expect(sent).toHaveLength(1);
  });

  it('says beside the lyrics why they were not written, and writes one thing at a time', async () => {
    let state = 'making';
    stubGateway({
      'POST /api/music/lyrics': () => Response.json({ id: 'job:words', state: 'waiting', message: '', draft: null }, { status: 202 }),
      'GET /api/music/lyrics/job:words': () => ({ id: 'job:words', state, message: state === 'failed' ? 'No chat model is set up.' : '', draft: null }),
    });
    renderMusic();
    type('Describe the song', 'a slow country song');
    turnTo('Write Lyrics');
    type('What the lyrics are about', 'leaving home at dawn');
    fireEvent.click(screen.getByRole('button', { name: 'Write lyrics' }));
    expect(await screen.findByText('Writing the lyrics…')).toBeInTheDocument();
    const bar = screen.getByRole('progressbar', { name: 'Writing, estimated progress' });
    await waitFor(() => expect(Number(bar.getAttribute('value'))).toBeGreaterThan(0));
    turnTo('Describe');
    expect(screen.getByRole('button', { name: 'Write style and lyrics' })).toBeDisabled();
    turnTo('Write Lyrics');
    state = 'failed';
    expect(await screen.findAllByText('No chat model is set up.', {}, { timeout: 3_000 })).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Write lyrics' })).toBeEnabled();
  });

  it('says why a draft or a song was refused, and what the form still needs', async () => {
    stubGateway({
      'POST /api/music/lyrics': () => Response.json({ id: 'job:draft', state: 'waiting', message: '', draft: null }, { status: 202 }),
      'GET /api/music/lyrics/job:draft': () => ({ id: 'job:draft', state: 'failed', message: 'No chat model is set up.', draft: null }),
      'POST /api/music/requests': () => Response.json({ detail: { code: 'music_not_possible', message: 'Test tones doesn’t sing in this language.' } }, { status: 422 }),
    });
    renderMusic();
    type('Describe the song', 'a slow country song');
    fireEvent.click(screen.getByRole('button', { name: 'Write style and lyrics' }));
    expect(await screen.findByText('No chat model is set up.')).toBeInTheDocument();
    turnTo('Write Lyrics');
    type('Style', 'folk');
    expect(screen.getByText('Write some lyrics, or choose Instrumental.')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Instrumental'));
    expect(screen.queryByLabelText('Lyrics')).not.toBeInTheDocument();
    type('Length', '9:00');
    expect(screen.getByText('A song can be at most 4:00 long.')).toBeInTheDocument();
    type('Length', '');
    fireEvent.click(screen.getByRole('button', { name: 'Make two takes' }));
    expect(await screen.findByText('Test tones doesn’t sing in this language.')).toBeInTheDocument();
  });

  it('plays a finished take, keeps it, and asks for two more', async () => {
    let takes: Array<Record<string, unknown>> = [take(1, { state: 'ready', audio_url: '/api/assets/a/content', length_samples: 48_000 * 204 }), take(2, { state: 'failed', error_message: 'Not enough memory is free: 16 GB needed, 11 GB free.' })];
    const sent = stubGateway({
      'GET /api/music/requests': () => ({ requests: [request(takes)] }),
      'POST /api/music/requests/request:1/takes/1/keep': () => {
        takes = [{ ...takes[0]!, version_id: 'version:1' }, takes[1]!];
        return { version_id: 'version:1', created: true, became_current: true, detail: { song: { id: 'song:1' }, versions: [] } };
      },
      'POST /api/music/requests/request:1/takes': () => request(takes),
    });
    renderMusic();
    const first = await screen.findByRole('listitem', { name: 'Take 1' });
    expect(within(first).getByText('Ready to listen • 3:24')).toBeInTheDocument();
    expect(within(first).getByLabelText('Listen to take 1')).toHaveAttribute('src', '/api/assets/a/content');
    expect(screen.getByText('Not enough memory is free: 16 GB needed, 11 GB free.')).toBeInTheDocument();
    fireEvent.click(within(first).getByRole('button', { name: 'Keep take 1' }));
    expect(await within(first).findByText('Kept')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Two more takes' }));
    await waitFor(() => expect(sent.at(-1)?.body).toEqual({ shown: 2, count: 2 }));
    const footer = within(screen.getByRole('group', { name: 'How many more takes' }));
    fireEvent.click(footer.getByRole('button', { name: 'One take more' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Three more takes' }));
    await waitFor(() => expect(sent.at(-1)?.body).toEqual({ shown: 2, count: 3 }));
  });

  it('makes as many takes as were asked for, and remembers how many', async () => {
    const sent = stubGateway({ 'POST /api/music/requests': () => Response.json(request([take(1)]), { status: 202 }) });
    const page = renderMusic();
    turnTo('Write Lyrics');
    type('Style', 'folk');
    type('Lyrics', 'One line');
    const fewer = screen.getByRole('button', { name: 'One take fewer' });
    const more = screen.getByRole('button', { name: 'One take more' });
    fireEvent.click(fewer);
    expect(fewer).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Make one take' })).toBeEnabled();
    for (let press = 0; press < 7; press += 1) fireEvent.click(more);
    expect(more).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Make eight takes' }));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]?.query.get('count')).toBe('8');
    page.unmount();
    renderMusic();
    expect(screen.getByRole('button', { name: 'Make eight takes' })).toBeInTheDocument();
  });

  it('removes the takes that were not kept, and leaves the kept one', async () => {
    const heard = { state: 'ready', audio_url: '/a', length_samples: 48_000 };
    const asked = request([take(1, { ...heard, version_id: 'version:1' }), take(2, heard), take(3, heard)], { song_id: 'song:1' });
    const gone = () => new Response(null, { status: 204 });
    const sent = stubGateway({
      'GET /api/music/requests': () => ({ requests: [asked] }),
      'DELETE /api/music/requests/request:1/takes/2': gone, 'DELETE /api/music/requests/request:1/takes/3': gone,
    });
    renderMusic();
    expect(within(await screen.findByRole('listitem', { name: 'Take 1' })).queryByRole('button', { name: 'Throw away take 1' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Remove the takes I didn’t keep' }));
    await waitFor(() => expect(sent.map((call) => `${call.method} ${call.path}`)).toEqual(['DELETE /api/music/requests/request:1/takes/2', 'DELETE /api/music/requests/request:1/takes/3']));
  });

  it('offers no such removal while nothing was kept, but throws one take away', async () => {
    const sent = stubGateway({
      'GET /api/music/requests': () => ({ requests: [request([take(1, { state: 'ready', audio_url: '/a' })])] }),
      'DELETE /api/music/requests/request:1/takes/1': () => new Response(null, { status: 204 }),
    });
    renderMusic();
    fireEvent.click(await screen.findByRole('button', { name: 'Throw away take 1' }));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(screen.queryByRole('button', { name: 'Remove the takes I didn’t keep' })).toBeNull();
  });

  it('clears every request after saying what is thrown away', async () => {
    let asked = [request([take(1, { state: 'ready', audio_url: '/a' }), take(2, { state: 'failed' })])];
    const sent = stubGateway({
      'GET /api/music/requests': () => ({ requests: asked }),
      'DELETE /api/music/requests/request:1': () => { asked = []; return new Response(null, { status: 204 }); },
    });
    const ask = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true);
    renderMusic();
    const clear = await screen.findByRole('button', { name: 'Clear the takes' });
    fireEvent.click(clear);
    expect(ask.mock.calls[0]?.[0]).toContain('One take that you didn’t keep is thrown away');
    expect(sent).toHaveLength(0);
    fireEvent.click(clear);
    await waitFor(() => expect(screen.queryByRole('listitem', { name: 'Take 1' })).toBeNull());
    expect(sent).toHaveLength(1);
  });

  it('names the song a cover was made of', async () => {
    stubGateway({
      'GET /api/music/engine': () => engine(),
      'GET /api/music/requests': () => ({ requests: [request([take(1, { state: 'ready' })], { operation: 'cover', title: '', song_id: 'song:1', song_title: 'Kitchen Light' })] }),
    });
    renderMusic();
    expect(await screen.findByRole('article', { name: 'Cover: Kitchen Light' })).toBeInTheDocument();
  });

  it('says that a song may end earlier than asked, for an engine that ends songs itself', async () => {
    const own = engine();
    stubGateway({ 'GET /api/music/engine': () => ({ ...own, info: { ...own.info, label: 'Early', may_end_early: true } }) });
    renderMusic();
    await screen.findByLabelText('Length');
    expect(screen.queryByText(/ends a song where its music ends/)).not.toBeInTheDocument();
    type('Length', '3:20');
    expect(await screen.findByText(/^Early ends a song where its music ends/)).toBeInTheDocument();
  });

  it('loads the model only when the button is pressed, and unloads it again', async () => {
    const health = (state: string, values: Record<string, unknown> = {}) => ({ ...engine(state).health, ...values });
    let now = health('empty');
    const change = (next: ReturnType<typeof health>) => () => { now = next; return now; };
    const sent = stubGateway({
      'GET /api/music/engine': () => ({ ...engine(), health: now }),
      'POST /api/music/model/load': change(health('empty', { wanted: true, note: 'Waiting for the voice jobs that are running.' })),
      'POST /api/music/model/unload': change(health('empty', { note: 'A call began, so the music model was unloaded.' })),
      'GET /api/music/requests': () => ({ requests: [request([take(1, { waits_for: 'not_loaded', stage: 'The music model isn’t loaded.' })])] }),
    });
    renderMusic();
    expect(await screen.findByText('Model not loaded')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Make it now' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Write Lyrics' }));
    expect(await screen.findByText(/Songs wait until you load it/)).toBeInTheDocument();
    expect(sent).toHaveLength(0);
    fireEvent.click(await screen.findByRole('button', { name: 'Load the model to make them' }));
    expect(await screen.findByText('Waiting for the voice jobs that are running.')).toBeInTheDocument();
    expect(screen.queryByText(/Songs wait until you load it/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Don’t load' }));
    expect(await screen.findByText(/A call began/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Load model' })).toBeEnabled();
    expect(sent.map((call) => call.path)).toEqual(['/api/music/model/load', '/api/music/model/unload']);
  });

  it('lets somebody who can’t load the model stop the song while music has the graphics card', async () => {
    const sent = stubGateway({ 'GET /api/music/engine': () => engine('making'), 'GET /api/music/engines': () => engines([], { may_choose: false }), 'POST /api/music/stop': () => ({ answered: true }) });
    renderMusic();
    expect(await screen.findByText(/a chat reply may appear as text only/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Unload model' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Stop the song' }));
    await waitFor(() => expect(sent[0]?.path).toBe('/api/music/stop'));
  });

  it('keeps the words when the page is left', async () => {
    stubGateway({});
    const page = renderMusic();
    type('Lyrics', 'Words I wrote');
    page.unmount();
    renderMusic();
    expect(screen.getByLabelText('Lyrics')).toHaveValue('Words I wrote');
  });
});
