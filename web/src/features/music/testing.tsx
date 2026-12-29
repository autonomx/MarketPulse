import { MantineProvider } from '@mantine/core';
import { QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { vi } from 'vitest';
import { omnixModules } from '../../app/modules';
import { omnixTheme } from '../../design/theme';
import { createTestQueryClient } from '../../test/renderWithProviders';
import { MusicWorkspace } from './MusicWorkspace';

export const engine = (state = 'empty') => ({
  info: {
    id: 'fake', label: 'Test tones', operations: ['create', 'redo', 'continue', 'intro', 'cover', 'analyze'], longest_seconds: 240,
    shortest_part_seconds: 3, longest_part_seconds: 90, timing: false, languages: ['en', 'de'], style_limit: 512, lyrics_limit: 4096,
    licence: '', licence_notes: [], credit: '', credit_url: '', owner_only: false, edits_its_own: false, redo_from_seconds: 0, may_end_early: false,
    styles: true, sounds_like: true,
  },
  credits: [],
  health: { state, engine: '', turn: 0, run_key: '', reason: '', message: '', note: '', wanted: false, memory: {}, singer: { installed: true, missing: '', waits_for: '', wanted: false, loaded: false, note: '' } },
  upload_suffixes: ['.wav', '.mp3'], most_upload_bytes: 200_000_000, rights_wording: 'I have the right to use it.',
  export_formats: ['wav', 'flac', 'mp3'], loudness_levels: ['none', 'streaming'],
  settings: { language: 'en', writer: '', export_format: 'flac', export_loudness: 'none', warn_at_gigabytes: 50 },
});

/** One model, in use; `more` adds others to choose from. */
export const engines = (more: Array<Record<string, unknown>> = [], values: Record<string, unknown> = {}) => ({
  may_choose: true, answered: true,
  choices: [{ info: engine().info, selected: true, standing: { id: 'fake', missing: '', needs_gpu_gb: 0, gpu_total_gb: null, gpu_free_gb: null } }, ...more],
  ...values,
});

export const take = (number: number, values: Record<string, unknown> = {}) => ({
  id: `take:${number}`, request_id: 'request:1', number, seed: 1, job_id: `job:${number}`, state: 'waiting', stage: '', progress: 0,
  waits_for: '', queue_place: number, error_code: '', error_message: '', audio_url: null, length_samples: 0, replaced_start: null,
  replaced_end: null, version_id: null, analysis: null, created_at: '2026-12-25T10:00:00Z', ...values,
});

export const request = (takes: Array<Record<string, unknown>>, values: Record<string, unknown> = {}) => ({
  id: 'request:1', operation: 'create', song_id: null, source_version_id: null, project_id: null, title: 'Leaving Home',
  inputs: { style: 'country' }, takes, created_at: '2026-12-25T10:00:00Z', ...values,
});

export const song = (values: Record<string, unknown> = {}) => ({
  id: 'song:1', title: 'Leaving Home', project_id: null, favourite: false, binned: false, current_version_id: 'version:1', versions: 2,
  style: 'country', length_samples: 48_000 * 60, audio_url: null, audio_bytes: 40_000_000, cover_url: null, cover_state: '', cover_message: '', created_at: '2026-12-25T10:00:00Z',
  updated_at: '2026-12-25T10:00:00Z', ...values,
});

export const version = (number: number, values: Record<string, unknown> = {}) => ({
  id: `version:${number}`, song_id: 'song:1', parent_version_id: null, number, kind: 'create', label: '', style: 'country', lyrics: [], regions: [],
  length_samples: 48_000 * 60, audio_url: null, audio_bytes: 20_000_000, rights: null, layers: [], engine: {}, deleted: false, created_at: '2026-12-25T10:00:00Z', ...values,
});

export const heardSound = (values: Record<string, unknown> = {}) => ({
  style: '', saved: false, edited: false, words: '', can_change_words: true, words_state: '', words_message: '', ...values,
});

export interface Call { method: string; path: string; query: URLSearchParams; body: Record<string, unknown> }
type Answer = (call: Call) => unknown;

/** Answers `METHOD /path` from the table, or with what every page asks for; returns the calls that change something. */
export function stubGateway(answers: Record<string, Answer>): Call[] {
  const sent: Call[] = [];
  const all: Record<string, Answer> = {
    'GET /api/music/engine': () => engine(),
    'GET /api/music/engines': () => engines(),
    'GET /api/music/projects': () => ({ projects: [] }),
    'GET /api/music/requests': () => ({ requests: [] }),
    'GET /api/music/songs': () => ({ items: [], next_cursor: null, has_more: false }),
    'GET /api/music/storage': () => ({ songs: 0, versions: 0, takes: 0, exports: 0, styles: 0, covers: 0, binned: 0, total: 0, warn_at: 50_000_000_000, shelves: { all: 0, favourites: 0, recent: 0, binned: 0 } }),
    'GET /api/music/versions/version:1/heard': () => heardSound(),
    'GET /api/music/exports': () => ({ exports: [] }),
    'GET /api/music/styles': () => ({ styles: [], wording: 'I may teach with it.', fewest_songs: 3, most_songs: 40 }),
    ...answers,
  };
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : input.toString(), 'http://localhost');
    const method = init?.method ?? 'GET';
    const path = decodeURIComponent(url.pathname);
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) as Record<string, unknown> : {};
    const call = { method, path, query: url.searchParams, body };
    if (method !== 'GET') sent.push(call);
    const answer = all[`${method} ${path}`];
    if (!answer) return new Response('not found', { status: 404 });
    const value = answer(call);
    return value instanceof Response ? value : Response.json(value);
  }));
  return sent;
}

export function renderMusic() {
  const module = omnixModules.find((entry) => entry.id === 'music');
  if (!module) throw new Error('The music module is missing');
  return render(
    <MantineProvider theme={omnixTheme} defaultColorScheme="dark" env="test">
      <QueryClientProvider client={createTestQueryClient()}><MusicWorkspace module={module} /></QueryClientProvider>
    </MantineProvider>,
  );
}
