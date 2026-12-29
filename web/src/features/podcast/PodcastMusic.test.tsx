import { fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../../test/renderWithProviders';
import { PodcastLibrary } from './PodcastLibrary';

const render = {
  id: 'job:render', module: 'podcast', type: 'tts.multi_speaker_synthesize', status: 'completed', resource_class: 'gpu:tts', priority: 0, stages: [],
  input_payload: { title: 'Tides', format: 'debate', script_speakers: [{ name: 'Ada' }] },
  output_refs: [{ type: 'audio', asset_id: 'audio:tides', audio_url: '/api/assets/audio:tides/audio', duration: 60 }],
  created_at: '2026-12-25T00:00:00Z', updated_at: '2026-12-25T00:00:00Z',
};
const song = { id: 'song:1', title: 'Morning Show', current_version_id: 'version:7', audio_url: '/api/assets/music:1/audio', length_samples: 48_000 * 90 };

function stub(music: boolean) {
  const sent: Array<Record<string, unknown>> = [];
  let asked = 0;
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : String(input), 'http://localhost');
    const method = input instanceof Request ? input.method : init?.method ?? 'GET';
    if (url.pathname === '/api/music/engine') return Response.json({ credits: [{ text: 'Its makers', url: 'https://makers.example' }] });
    if (url.pathname === '/api/music/songs') return music ? Response.json({ items: [song], next_cursor: null, has_more: false }) : Response.json({ detail: 'Not Found' }, { status: 404 });
    if (url.pathname === '/api/jobs' && method === 'POST') {
      sent.push(JSON.parse(input instanceof Request ? await input.text() : String(init?.body)));
      return Response.json({ ...render, id: 'job:music', type: 'podcast.music', status: 'queued', output_refs: [] });
    }
    if (url.pathname === '/api/jobs/job:music' || url.pathname === '/api/jobs/job%3Amusic') { asked += 1; return Response.json({ ...render, id: 'job:music', type: 'podcast.music', status: 'completed' }); }
    const done = asked ? [{ ...render, id: 'job:music', type: 'podcast.music', input_payload: { ...render.input_payload, render_job_id: 'job:render' } }] : [];
    return Response.json({ jobs: url.searchParams.get('type') === 'podcast.music' ? done : [render], has_more: false, next_cursor: null });
  }));
  return sent;
}

afterEach(() => vi.unstubAllGlobals());

it('lays a song of the library under an episode and shows the new one beside it', async () => {
  const sent = stub(true);
  renderWithProviders(<PodcastLibrary playingJobId={null} disabled={false} onPlay={() => undefined} />);
  const open = await screen.findByRole('button', { name: 'Music for Tides' });
  expect(screen.queryByRole('link', { name: 'Its makers' })).toBeNull();
  fireEvent.click(open);
  expect(screen.getByRole('button', { name: 'Add the music' })).toBeDisabled();
  expect(await screen.findByRole('link', { name: 'Its makers' })).toHaveAttribute('href', 'https://makers.example');
  fireEvent.click(screen.getByRole('button', { name: 'Choose the song: In the background' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Use Morning Show: In the background' }));
  fireEvent.change(screen.getByLabelText('How loud it is under the talk'), { target: { value: 'low' } });
  fireEvent.click(screen.getByRole('button', { name: 'Add the music' }));
  await waitFor(() => expect(sent).toHaveLength(1));
  expect(sent[0]).toMatchObject({
    module: 'podcast', type: 'podcast.music', resource_class: 'cpu',
    input_payload: { render_job_id: 'job:render', title: 'Tides', music: { opening: '', ending: '', background: 'version:7', level: 'low' } },
  });
  expect(await screen.findByText(/With music/)).toBeInTheDocument();
  expect(screen.queryByRole('form', { name: 'Music for Tides' })).toBeNull();
  // The episode is played here, so the makers stay named after the form has gone.
  expect(screen.getAllByRole('link', { name: 'Its makers' })).toHaveLength(1);
});

it('offers no music without the Music Studio', async () => {
  stub(false);
  renderWithProviders(<PodcastLibrary playingJobId={null} disabled={false} onPlay={() => undefined} />);
  expect(await screen.findByText('Tides')).toBeInTheDocument();
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(3));
  expect(screen.queryByRole('button', { name: 'Music for Tides' })).toBeNull();
});
