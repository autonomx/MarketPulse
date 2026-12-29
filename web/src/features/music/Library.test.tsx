import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderMusic, song, stubGateway, version } from './testing';
import { versionTree } from './versions';

beforeEach(() => { localStorage.clear(); window.history.replaceState(null, '', '/music?open=library'); });
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); window.history.replaceState(null, '', '/'); });

const page = (items: unknown[], next: string | null = null) => ({ items, next_cursor: next, has_more: Boolean(next) });

describe('The library', () => {
  it('searches, loads more, and opens a song', async () => {
    const asked: string[] = [];
    stubGateway({
      'GET /api/music/songs': ({ query }) => {
        asked.push(query.toString());
        return query.get('cursor') ? page([song({ id: 'song:2', title: 'Second' })]) : page([song()], 'more');
      },
      'GET /api/music/songs/song:1': () => ({ song: song(), versions: [version(1)] }),
    });
    renderMusic();
    await screen.findByRole('listitem', { name: 'Leaving Home' });
    fireEvent.click(screen.getByRole('button', { name: 'Show more' }));
    await screen.findByRole('listitem', { name: 'Second' });
    fireEvent.change(screen.getByLabelText('Search songs'), { target: { value: 'mill' } });
    await waitFor(() => expect(asked.some((query) => query.includes('search=mill'))).toBe(true));
    fireEvent.click(within(await screen.findByRole('listitem', { name: 'Leaving Home' })).getByRole('button', { name: /^Leaving Home/ }));
    await screen.findByRole('article', { name: 'Leaving Home' });
    expect(window.location.search).toBe('?open=song%3A1');
  });

  it('deletes forever only from the trash, after saying how much it frees', async () => {
    let songs = [song({ binned: true, audio_bytes: 120_000_000 })];
    const sent = stubGateway({
      'GET /api/music/songs': ({ query }) => page(query.get('binned') === 'true' ? songs : []),
      'DELETE /api/music/songs/song:1': () => { songs = []; return { freed_bytes: 120_000_000 }; },
    });
    const ask = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true);
    renderMusic();
    fireEvent.click(await screen.findByRole('button', { name: 'Trash' }));
    const forever = await screen.findByRole('button', { name: 'Delete forever' });
    fireEvent.click(forever);
    expect(ask.mock.calls[0]?.[0]).toContain('120 MB');
    expect(sent).toHaveLength(0);
    fireEvent.click(forever);
    expect(await screen.findByText('The trash is empty.')).toBeInTheDocument();
  });

  it('has a cover painted from a song’s menu, says how it goes, and stops or removes it', async () => {
    let one = song();
    const detail = () => ({ song: one, versions: [] });
    const sent = stubGateway({
      'GET /api/music/songs': () => page([one]),
      'POST /api/music/songs/song:1/cover': () => { one = song({ cover_state: 'making' }); return Response.json(detail(), { status: 202 }); },
      'DELETE /api/music/songs/song:1/cover': ({ query }) => { one = song(query.get('waiting_only') === 'true' ? { cover_url: '/api/assets/c/content' } : {}); return detail(); },
    });
    renderMusic();
    const row = await screen.findByRole('listitem', { name: 'Leaving Home' });
    const menu = () => fireEvent.click(within(row).getByRole('button', { name: 'More for Leaving Home' }));
    menu();
    fireEvent.click(within(row).getByRole('button', { name: 'Paint a cover' }));
    expect(await within(row).findByText('Painting the cover…')).toBeInTheDocument();
    expect(sent[0]?.body).toEqual({ idea: '' });
    fireEvent.click(within(row).getByRole('button', { name: 'Stop' }));
    await waitFor(() => expect(row.querySelector('img')).toHaveAttribute('src', '/api/assets/c/content'));
    menu();
    expect(within(row).getByRole('button', { name: 'Paint another cover' })).toBeInTheDocument();
    fireEvent.click(within(row).getByRole('button', { name: 'Remove the cover' }));
    await waitFor(() => expect(row.querySelector('img')).not.toHaveAttribute('src', '/api/assets/c/content'));
    expect(sent.map((call) => call.query.get('waiting_only'))).toEqual([null, 'true', sent[2]?.query.get('waiting_only')]);
  });

  it('shows the recent songs, and how many songs each shelf holds', async () => {
    const asked: string[] = [];
    stubGateway({
      'GET /api/music/songs': ({ query }) => { asked.push(query.toString()); return page(query.get('recent') === 'true' ? [song({ title: 'New one' })] : []); },
      'GET /api/music/storage': () => ({ songs: 0, versions: 0, takes: 0, exports: 0, styles: 0, covers: 0, binned: 0, total: 0, warn_at: 5, shelves: { all: 7, favourites: 3, recent: 1, binned: 2 } }),
    });
    renderMusic();
    const shelves = within(await screen.findByRole('navigation', { name: 'Shelves' }));
    await waitFor(() => expect(shelves.getByRole('button', { name: 'All Songs' })).toHaveTextContent('7'));
    expect(shelves.getByRole('button', { name: 'Trash' })).toHaveTextContent('2');
    fireEvent.click(shelves.getByRole('button', { name: 'Recent' }));
    expect(await screen.findByRole('listitem', { name: 'New one' })).toBeInTheDocument();
  });

  it('backs a project up and restores one from a file', async () => {
    let files: unknown[] = [];
    const file = (values: Record<string, unknown>) => ({
      id: 'export:1', kind: 'backup', version_id: null, project_id: 'project:1', state: 'ready', progress: 1, message: '',
      file_name: 'Album.zip', byte_size: 5_000_000, download_url: '/api/music/exports/export:1/file', created_at: '2026-12-25T10:00:00Z', ...values,
    });
    const sent = stubGateway({
      'GET /api/music/projects': () => ({ projects: [{ id: 'project:1', name: 'Album', songs: 1, created_at: '2026-12-25T10:00:00Z' }] }),
      'GET /api/music/exports': () => ({ exports: files }),
      'POST /api/music/backups': () => { files = [file({})]; return Response.json(files[0], { status: 202 }); },
      'POST /api/music/backups/restore': () => { files = [file({ id: 'export:2', kind: 'restore', download_url: null })]; return Response.json(files[0], { status: 202 }); },
    });
    renderMusic();
    await screen.findByRole('option', { name: 'Album' });
    fireEvent.change(screen.getByLabelText('Show a project'), { target: { value: 'project:1' } });
    fireEvent.click(await screen.findByRole('button', { name: 'Back up the project' }));
    expect(await screen.findByRole('button', { name: 'Save' })).toBeInTheDocument();
    expect(sent[0]?.body).toMatchObject({ project_id: 'project:1' });
    fireEvent.click(screen.getByRole('button', { name: 'All Songs' }));
    fireEvent.change(screen.getByLabelText('Backup file'), { target: { files: [new File(['zip'], 'Album.zip')] } });
    fireEvent.click(await screen.findByRole('button', { name: 'Open the project' }));
    expect(sent[1]?.query.get('file_name')).toBe('Album.zip');
    expect(await screen.findByLabelText('Project name')).toHaveValue('Album');
  });
});

describe('A song', () => {
  beforeEach(() => window.history.replaceState(null, '', '/music?open=song%3A1'));

  it('shows its versions as a tree, and makes another one current', async () => {
    let current = 'version:3';
    const versions = [version(1), version(2, { kind: 'redo', parent_version_id: 'version:1' }), version(3, { kind: 'trim', parent_version_id: 'version:1' })];
    const sent = stubGateway({
      'GET /api/music/songs/song:1': () => ({ song: song({ current_version_id: current }), versions }),
      'PATCH /api/music/songs/song:1': ({ body }) => { current = String(body.current_version_id); return { song: song({ current_version_id: current }), versions }; },
    });
    renderMusic();
    const second = await screen.findByRole('listitem', { name: 'Version 2' });
    expect(within(second).getByText(/Redo, from version 1/)).toBeInTheDocument();
    expect(within(screen.getByRole('listitem', { name: 'Version 3' })).queryByRole('button', { name: 'Delete' })).toBeNull();
    fireEvent.click(within(second).getByRole('button', { name: 'Make current' }));
    expect(await within(second).findByText('Current')).toBeInTheDocument();
    expect(sent[0]?.body).toEqual({ current_version_id: 'version:2' });
  });

  it('has a cover painted from the owner’s idea, and says why one could not be', async () => {
    let one = song();
    const sent = stubGateway({
      'GET /api/music/songs/song:1': () => ({ song: one, versions: [version(1)] }),
      'POST /api/music/songs/song:1/cover': () => { one = song({ cover_state: 'failed', cover_message: 'The image generator is not running.' }); return Response.json({ song: one, versions: [version(1)] }, { status: 202 }); },
    });
    renderMusic();
    const form = within(await screen.findByRole('form', { name: 'Cover picture' }));
    fireEvent.change(form.getByLabelText('Cover picture'), { target: { value: 'a lantern on a pier' } });
    fireEvent.click(form.getByRole('button', { name: 'Paint a cover' }));
    expect(await form.findByText('The image generator is not running.')).toBeInTheDocument();
    expect(sent[0]?.body).toEqual({ idea: 'a lantern on a pier' });
    expect(form.getByRole('button', { name: 'Paint a cover' })).toBeEnabled();
  });

  it('exports a version in the chosen format', async () => {
    const sent = stubGateway({
      'GET /api/music/songs/song:1': () => ({ song: song(), versions: [version(1)] }),
      'POST /api/music/exports': () => new Response('{}', { status: 202, headers: { 'Content-Type': 'application/json' } }),
    });
    renderMusic();
    fireEvent.click(await screen.findByRole('button', { name: 'Export' }));
    fireEvent.change(screen.getByLabelText('Format'), { target: { value: 'mp3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Write the file' }));
    expect(await screen.findByText('It appears under Files when it is ready.')).toBeInTheDocument();
    expect(sent[0]?.body).toMatchObject({ version_id: 'version:1', format: 'mp3', loudness: 'none' });
  });

  it('lists a version under the one it came from', () => {
    const list = versionTree([version(3, { parent_version_id: 'version:1' }), version(1), version(2), version(4, { parent_version_id: 'version:3' })] as never);
    expect(list.map(({ version: each, depth }) => [each.number, depth])).toEqual([[1, 0], [3, 1], [4, 2], [2, 0]]);
  });
});
