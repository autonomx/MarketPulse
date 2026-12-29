import { afterEach, describe, expect, it, vi } from 'vitest';
import type { JobRecord } from '../../api/client';
import { episodeFrom, episodeTranscript, listPodcastEpisodes } from './podcastEpisodes';

function job(fields: Partial<JobRecord> & { id: string }): JobRecord {
  return {
    module: 'podcast', type: 'tts.multi_speaker_synthesize', status: 'completed', resource_class: 'gpu:tts', priority: 0,
    input_payload: { title: `Episode ${fields.id}`, format: 'interview', script_speakers: [{ name: 'Host', count: 3 }] },
    stages: [], output_refs: [{ type: 'audio', asset_id: `audio:${fields.id}`, audio_url: `/api/assets/audio:${fields.id}/file`, duration: 61 }],
    created_at: '2026-11-24T00:00:00Z', updated_at: '2026-11-24T00:00:00Z',
    ...fields,
  } as JobRecord;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('podcast library', () => {
  it('reads an episode from a finished final render', () => {
    expect(episodeFrom(job({ id: 'a' }))).toEqual({
      jobId: 'a', assetId: 'audio:a', title: 'Episode a', createdAt: '2026-11-24T00:00:00Z', durationSeconds: 61,
      format: 'interview', speakers: ['Host'], audioUrl: '/api/assets/audio:a/file', renderJobId: 'a', withMusic: false,
    });
  });

  it('leaves out previews, unfinished renders, other modules and renders without audio', () => {
    expect(episodeFrom(job({ id: 'b', type: 'tts.synthesize' }))).toBeNull();
    expect(episodeFrom(job({ id: 'c', status: 'running' }))).toBeNull();
    expect(episodeFrom(job({ id: 'd', module: 'voice' }))).toBeNull();
    expect(episodeFrom(job({ id: 'e', output_refs: [{ type: 'audio', title: 'no audio' }] }))).toBeNull();
  });

  it('follows the jobs list page by page', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const query = new URL(String(input), 'http://localhost').searchParams;
      const cursor = query.get('cursor');
      if (query.get('type') === 'podcast.music') return Response.json({ jobs: [], has_more: false, next_cursor: null });
      return Response.json(cursor
        ? { jobs: [job({ id: 'old' })], has_more: false, next_cursor: null }
        : { jobs: [job({ id: 'new' }), job({ id: 'preview', type: 'tts.synthesize' })], has_more: true, next_cursor: 'page-2' });
    });
    vi.stubGlobal('fetch', fetchMock);
    expect((await listPodcastEpisodes()).map((episode) => episode.jobId)).toEqual(['new', 'old']);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('lists an episode with music beside the voices alone, and reads its script from the render', async () => {
    const withMusic = job({
      id: 'music', type: 'podcast.music', created_at: '2026-11-25T00:00:00Z',
      input_payload: { render_job_id: 'a', title: 'Episode a', script_speakers: [{ name: 'Host' }] },
      output_refs: [{ type: 'audio', asset_id: 'audio:music', audio_url: '/api/assets/audio:music/audio', duration: 79, timeline: [{ segment: 0, start: 6, end: 9 }] }],
    });
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input), 'http://localhost');
      if (url.pathname === '/api/jobs/music') return Response.json(withMusic);
      if (url.pathname === '/api/jobs/a') return Response.json(job({ id: 'a', input_payload: { script_segments: [{ speaker: 'Host', text: 'Hello.' }] } }));
      return Response.json({ jobs: [url.searchParams.get('type') === 'podcast.music' ? withMusic : job({ id: 'a' })], has_more: false, next_cursor: null });
    }));
    const [first, second] = await listPodcastEpisodes();
    expect([first.jobId, first.renderJobId, first.withMusic, second.jobId]).toEqual(['music', 'a', true, 'a']);
    expect(await episodeTranscript(first)).toEqual({ rows: [{ timestamp: '00:06', speaker: 'Host', text: 'Hello.' }], timeline: [{ line: 0, start: 6 }] });
  });

  it('reads the transcript from the whole job, spread over the episode', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json(job({
      id: 'a',
      input_payload: { script_segments: [{ index: 0, speaker: 'Host', text: 'Hello.' }, { index: 1, speaker: 'Guest', text: 'Hi.' }, { index: 2, speaker: 'Host', text: '' }] },
    }))));
    const episode = episodeFrom(job({ id: 'a' }));
    expect(await episodeTranscript(episode!)).toEqual({ rows: [
      { timestamp: '00:00', speaker: 'Host', text: 'Hello.' },
      { timestamp: '00:30', speaker: 'Guest', text: 'Hi.' },
    ], timeline: [] });
  });

  it('times the transcript by the render\'s timeline when it has one', async () => {
    const timed = job({ id: 'a', input_payload: { script_segments: [{ index: 0, speaker: 'Host', text: 'Hello.' }, { index: 1, speaker: 'Guest', text: 'Hi.' }] } });
    const ref = (timed.output_refs as Array<Record<string, unknown>>)[0];
    ref.timeline = [{ segment: 0, start: 2.5, end: 9 }, { segment: 1, start: 75, end: 80 }];
    vi.stubGlobal('fetch', vi.fn(async () => Response.json(timed)));
    const playback = await episodeTranscript(episodeFrom(job({ id: 'a' }))!);
    expect(playback.timeline).toEqual([{ line: 0, start: 2.5 }, { line: 1, start: 75 }]);
    expect(playback.rows.map((row) => row.timestamp)).toEqual(['00:02', '01:15']);
  });
});
