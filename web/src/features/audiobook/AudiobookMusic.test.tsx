import { fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../../test/renderWithProviders';
import { AudiobookMusic } from './AudiobookMusic';
import type { ProjectDetail } from './audiobookTypes';

const calm = { version_id: 'version:1', title: 'Calm', level: 'medium' as const };
const book = (music?: ProjectDetail['music']) => ({
  id: 'book-one', chapters: [{ id: 'one', ordinal: 0, title: 'Opening' }, { id: 'two', ordinal: 1, title: 'Middle' }], music,
}) as unknown as ProjectDetail;

function stub(library: boolean) {
  const saved: unknown[] = [];
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(new URL(String(input), 'http://localhost'), init);
    const path = new URL(request.url).pathname;
    if (path === '/api/music/songs') return library
      ? Response.json({ items: [{ id: 'song:1', title: 'Calm', current_version_id: 'version:1', audio_url: '/api/assets/music:1/audio', length_samples: 480_000 }], next_cursor: null, has_more: false })
      : Response.json({ detail: 'Not Found' }, { status: 404 });
    if (path === '/api/music/engine') return library ? Response.json({ credits: [{ text: 'Its makers', url: 'https://makers.example' }] }) : Response.json({ detail: 'Not Found' }, { status: 404 });
    if (path === '/api/audiobook/projects/book-one/music' && request.method === 'PUT') { const body = await request.json(); saved.push(body); return Response.json(body); }
    throw new Error(`unexpected request ${path}`);
  }));
  return saved;
}

afterEach(() => vi.unstubAllGlobals());

it('keeps a song for the whole book', async () => {
  const saved = stub(true);
  renderWithProviders(<AudiobookMusic project={book()} />);
  expect(await screen.findByRole('link', { name: 'Its makers' })).toHaveAttribute('href', 'https://makers.example');
  fireEvent.click(await screen.findByRole('button', { name: 'Choose the song: The whole book' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Use Calm: The whole book' }));
  await waitFor(() => expect(saved).toEqual([{ everywhere: calm, chapters: {} }]));
});

it('gives one chapter its own song and another silence', async () => {
  const saved = stub(true);
  renderWithProviders(<AudiobookMusic project={book({ everywhere: { ...calm, level: 'low' }, chapters: { two: calm } })} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Choose for single chapters' }));
  expect(screen.getByLabelText('Music for Middle')).toHaveValue('own');
  fireEvent.change(screen.getByLabelText('Music for Opening'), { target: { value: 'none' } });
  await waitFor(() => expect(saved).toEqual([{ everywhere: { ...calm, level: 'low' }, chapters: { one: null, two: calm } }]));
  await waitFor(() => expect(screen.getByLabelText('Music for Middle')).toBeEnabled());
  fireEvent.change(screen.getByLabelText('Music for Middle'), { target: { value: 'book' } });
  await waitFor(() => expect(saved[1]).toEqual({ everywhere: { ...calm, level: 'low' }, chapters: {} }));
});

it('shows nothing without a music library, unless the book already has songs', async () => {
  stub(false);
  const { rerender } = renderWithProviders(<AudiobookMusic project={book()} />);
  await waitFor(() => expect(fetch).toHaveBeenCalled());
  expect(screen.queryByRole('region', { name: 'Background music' })).toBeNull();
  rerender(<AudiobookMusic project={book({ everywhere: calm, chapters: {} })} />);
  expect(screen.getByRole('button', { name: 'Take the song away: The whole book' })).toBeInTheDocument();
});
