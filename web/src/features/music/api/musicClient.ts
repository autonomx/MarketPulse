import { ApiError } from '../../../api/errors';
import { unwrap } from '../../../api/http';
import { api } from './gateway';
import type { components, paths } from './generated';

type Schemas = components['schemas'];
export type EngineView = Schemas['EngineView'];
export type EngineChoice = Schemas['EngineChoice'];
export type MusicProject = Schemas['MusicProject'];
export type MusicRequest = Schemas['MusicRequest'];
export type MusicTake = Schemas['MusicTake'];
export type MusicSong = Schemas['MusicSong'];
export type MusicVersion = Schemas['MusicVersion'];
export type SongDetail = Schemas['SongDetail'];
export type SongChange = Schemas['SongChange'];
export type VersionChange = Schemas['VersionChange'];
export type MusicExport = Schemas['MusicExport'];
export type ExportInput = Required<Schemas['ExportInput']>;
export interface SongFilter { search: string; project_id: string; favourites: boolean; binned: boolean; recent: boolean }
export type CreateSong = Schemas['CreateSong'];
export type SongRequest = NonNullable<paths['/api/music/requests']['post']['requestBody']>['content']['application/json'];
export type Region = Schemas['Region'];
export type Waveform = Schemas['Waveform'];
export type HeardSound = Schemas['HeardSound'];
export type DraftInput = Schemas['DraftInput'];
export type DraftView = Schemas['DraftView'];
export type SongDraft = Schemas['SongDraft'];
export type MusicStyle = Schemas['MusicStyle'];
export type StyleInput = Schemas['StyleInput'];

export const musicKeys = {
  all: ['feature', 'music'] as const,
  engine: ['feature', 'music', 'engine'] as const,
  engines: ['feature', 'music', 'engines'] as const,
  storage: ['feature', 'music', 'storage'] as const,
  projects: ['feature', 'music', 'projects'] as const,
  songs: ['feature', 'music', 'songs'] as const,
  song: (id: string) => ['feature', 'music', 'song', id] as const,
  // Not under `all`: a version's sound never changes.
  waveform: (id: string) => ['feature', 'music-waveform', id] as const,
  takeWaveform: (requestId: string, number: number) => ['feature', 'music-waveform', 'take', requestId, number] as const,
  voice: (versionId: string) => ['feature', 'music', 'voice', versionId] as const,
  heard: (versionId: string) => ['feature', 'music', 'heard', versionId] as const,
  requests: ['feature', 'music', 'requests'] as const,
  request: (id: string) => ['feature', 'music', 'request', id] as const,
  exports: ['feature', 'music', 'exports'] as const,
  draft: (id: string) => ['feature', 'music', 'draft', id] as const,
  styles: ['feature', 'music', 'styles'] as const,
};

/** Sends a file as it is: the backend writes it to the disk as it arrives. */
const rawBody = (file: File) => ({ body: file as unknown as string, bodySerializer: (body: unknown) => body as BodyInit, headers: { 'Content-Type': 'application/octet-stream' } });

export const lyricsUrl = (versionId: string, timed = false): string => `/api/music/versions/${encodeURIComponent(versionId)}/lyrics${timed ? '?timed=true' : ''}`;

export const musicClient = {
  engine: () => unwrap(api.GET('/api/music/engine')),
  engines: () => unwrap(api.GET('/api/music/engines')),
  chooseEngine: (engine: string) => unwrap(api.PUT('/api/music/engine', { body: { engine } })),
  loadSinger: () => unwrap(api.POST('/api/music/singer/load')),
  unloadSinger: () => unwrap(api.POST('/api/music/singer/unload')),
  loadModel: () => unwrap(api.POST('/api/music/model/load')),
  unloadModel: () => unwrap(api.POST('/api/music/model/unload')),
  stopTheSong: () => unwrap(api.POST('/api/music/stop')),
  projects: async () => (await unwrap(api.GET('/api/music/projects'))).projects,
  createProject: (name: string) => unwrap(api.POST('/api/music/projects', { body: { name } })),
  renameProject: (id: string, name: string) => unwrap(api.PATCH('/api/music/projects/{project_id}', { params: { path: { project_id: id } }, body: { name } })),
  deleteProject: (id: string) => unwrap(api.DELETE('/api/music/projects/{project_id}', { params: { path: { project_id: id } } })),
  songs: (filter: SongFilter, cursor: string) => unwrap(api.GET('/api/music/songs', { params: { query: { ...filter, cursor: cursor || undefined } } })),
  song: (id: string) => unwrap(api.GET('/api/music/songs/{song_id}', { params: { path: { song_id: id } } })),
  changeSong: (id: string, body: SongChange) => unwrap(api.PATCH('/api/music/songs/{song_id}', { params: { path: { song_id: id } }, body })),
  /** The image generator paints a cover from the song's style, and from an idea if there is one. */
  makeCover: (id: string, idea: string) => unwrap(api.POST('/api/music/songs/{song_id}/cover', { params: { path: { song_id: id } }, body: { idea } })),
  removeCover: (id: string, waitingOnly = false) => unwrap(api.DELETE('/api/music/songs/{song_id}/cover', { params: { path: { song_id: id }, query: { waiting_only: waitingOnly } } })),
  deleteSong: (id: string) => unwrap(api.DELETE('/api/music/songs/{song_id}', { params: { path: { song_id: id } } })),
  changeVersion: (id: string, body: VersionChange) => unwrap(api.PATCH('/api/music/versions/{version_id}', { params: { path: { version_id: id } }, body })),
  deleteVersion: (id: string) => unwrap(api.DELETE('/api/music/versions/{version_id}', { params: { path: { version_id: id } } })),
  deleteLayers: (id: string) => unwrap(api.DELETE('/api/music/versions/{version_id}/layers', { params: { path: { version_id: id } } })),
  /** Whose voice sings in it, for a song that is to be sung in the same one. */
  voice: (versionId: string) => unwrap(api.GET('/api/music/versions/{version_id}/voice', { params: { path: { version_id: versionId } } })),
  /** How a recording sounds, empty until the music model has listened to it, and what is sung in it. */
  heard: (versionId: string) => unwrap(api.GET('/api/music/versions/{version_id}/heard', { params: { path: { version_id: versionId } } })),
  describe: (versionId: string, style: string) => unwrap(api.PUT('/api/music/versions/{version_id}/heard', { params: { path: { version_id: versionId } }, body: { style } })),
  /** Speech recognition writes down what is sung in an upload. It is asked only if it is running. */
  readWords: (versionId: string) => unwrap(api.POST('/api/music/versions/{version_id}/words', { params: { path: { version_id: versionId } } })),
  stopReadingWords: (versionId: string) => unwrap(api.DELETE('/api/music/versions/{version_id}/words', { params: { path: { version_id: versionId } } })),
  storage: () => unwrap(api.GET('/api/music/storage')),
  exports: async () => (await unwrap(api.GET('/api/music/exports'))).exports,
  exportVersion: (body: ExportInput) => unwrap(api.POST('/api/music/exports', { body })),
  removeExport: (id: string) => unwrap(api.DELETE('/api/music/exports/{export_id}', { params: { path: { export_id: id } } })),
  backUp: (body: { form_key: string; project_id: string }) => unwrap(api.POST('/api/music/backups', { body })),
  restore: (file: File, formKey: string) => unwrap(api.POST('/api/music/backups/restore', {
    params: { query: { form_key: formKey, file_name: file.name } }, ...rawBody(file),
  })),
  upload: (file: File, query: { form_key: string; title: string; project_id: string; rights_confirmed: boolean }) => unwrap(api.POST('/api/music/uploads', {
    params: { query: { ...query, file_name: file.name } }, ...rawBody(file),
  })),
  requests: async (songId = '') => (await unwrap(api.GET('/api/music/requests', { params: { query: { song_id: songId } } }))).requests,
  request: (id: string) => unwrap(api.GET('/api/music/requests/{request_id}', { params: { path: { request_id: id } } })),
  waveform: (id: string) => unwrap(api.GET('/api/music/versions/{version_id}/waveform', { params: { path: { version_id: id } } })),
  takeWaveform: (id: string, number: number) => unwrap(api.GET('/api/music/requests/{request_id}/takes/{number}/waveform', { params: { path: { request_id: id, number } } })),
  submit: (body: SongRequest, count = 2) => unwrap(api.POST('/api/music/requests', { params: { query: { count } }, body })),
  dismiss: (id: string) => unwrap(api.DELETE('/api/music/requests/{request_id}', { params: { path: { request_id: id } } })),
  moreTakes: (id: string, shown: number, count: number) => unwrap(api.POST('/api/music/requests/{request_id}/takes', { params: { path: { request_id: id } }, body: { shown, count } })),
  makeNow: (id: string) => unwrap(api.POST('/api/music/requests/{request_id}/now', { params: { path: { request_id: id } } })),
  dropTake: (id: string, number: number) => unwrap(api.DELETE('/api/music/requests/{request_id}/takes/{number}', { params: { path: { request_id: id, number } } })),
  leaveAsMade: (id: string, number: number) => unwrap(api.POST('/api/music/requests/{request_id}/takes/{number}/as-made', { params: { path: { request_id: id, number } } })),
  keepTake: (id: string, number: number) => unwrap(api.POST('/api/music/requests/{request_id}/takes/{number}/keep', { params: { path: { request_id: id, number } } })),
  styles: () => unwrap(api.GET('/api/music/styles')),
  learnStyle: (body: StyleInput) => unwrap(api.POST('/api/music/styles', { body })),
  renameStyle: (id: string, name: string) => unwrap(api.PATCH('/api/music/styles/{style_id}', { params: { path: { style_id: id } }, body: { name } })),
  learnNow: (id: string) => unwrap(api.POST('/api/music/styles/{style_id}/now', { params: { path: { style_id: id } } })),
  deleteStyle: (id: string) => unwrap(api.DELETE('/api/music/styles/{style_id}', { params: { path: { style_id: id } } })),
  startDraft: (body: DraftInput) => unwrap(api.POST('/api/music/lyrics', { body })),
  draft: (id: string) => unwrap(api.GET('/api/music/lyrics/{draft_id}', { params: { path: { draft_id: id } } })),
  cancelDraft: (id: string) => unwrap(api.DELETE('/api/music/lyrics/{draft_id}', { params: { path: { draft_id: id } } })),
};

/** What went wrong, in the backend's own words where it wrote some for the owner. */
export function errorText(error: unknown): string {
  if (!(error instanceof ApiError)) return error instanceof Error ? error.message : 'Something went wrong.';
  try {
    const detail = (JSON.parse(error.body) as { detail?: unknown }).detail;
    if (Array.isArray(detail)) {
      const first = detail[0] as { msg?: string; loc?: unknown[] } | undefined;
      if (first?.msg?.startsWith('Value error, ')) return first.msg.slice('Value error, '.length);
      if (first?.msg) return `${first.loc?.at(-1) ?? 'Input'}: ${first.msg}`;
    }
    const message = (detail as { message?: unknown } | undefined)?.message;
    if (typeof message === 'string' && message) return message;
  } catch {
    // Not JSON: the status says enough.
  }
  return error.status === 404 ? 'This isn’t there any more.' : error.message;
}
