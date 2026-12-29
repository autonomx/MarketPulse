import { fireEvent, renderHook, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../../test/renderWithProviders';
import { page, project, renderStoryteller, storyServer } from '../../test/storytellerServer';
import type { StoryProject } from './api/storyClient';
import { storyImportMarkerKey } from './storyImport';
import { songUnder, storyMusic } from './storyMusic';
import { StoryMusicPanel } from './StoryMusicPanel';
import { useStoryMusic } from './useStoryMusic';

const calm = { version_id: 'version:1', title: 'Calm', audio_url: '/api/assets/music:1/audio', level: 'medium' as const };
const storm = { ...calm, version_id: 'version:2', title: 'Storm', audio_url: '/api/assets/music:2/audio' };
const story = (music?: unknown) => ({
  ...project('project-1', { pages: [page('p1', 'The tide went out.'), page('p2', 'Gulls cried.', { position: 2 })] }),
  read_settings: { readSpeed: 1.2, ...(music ? { music } : {}) },
}) as unknown as StoryProject;

class FakeAudio {
  static made: FakeAudio[] = [];
  src = ''; volume = 0; currentTime = 0; playing = false; onended = null; onerror = null;
  constructor() { FakeAudio.made.push(this); }
  play() { this.playing = true; return Promise.resolve(); }
  pause() { this.playing = false; }
}
const heard = () => FakeAudio.made.filter((audio) => audio.playing).map((audio) => [audio.src, Number(audio.volume.toFixed(3))]);

beforeEach(() => {
  FakeAudio.made = [];
  vi.stubGlobal('Audio', FakeAudio);
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({
    items: [{ id: 'song:1', title: 'Calm', current_version_id: 'version:1', audio_url: calm.audio_url, length_samples: 480_000 }], next_cursor: null, has_more: false,
    credits: [{ text: 'Its makers', url: 'https://makers.example' }],
  })));
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); window.localStorage.clear(); });

it('plays only recordings of this Omnix, a page before the whole story', () => {
  const music = storyMusic({ music: { everywhere: { ...calm, audio_url: 'https://elsewhere/song.mp3' }, pages: { p1: storm, p2: null } } });
  expect(songUnder(music, 'p1')).toEqual(storm);
  expect(songUnder(music, 'p2')).toBeNull();
  expect(songUnder(music, 'p3')).toBeNull();
  expect(storyMusic({ music: 'nonsense' })).toEqual({ everywhere: null, pages: {} });
});

it('keeps a song for the story and silence for a page, beside the other read settings', async () => {
  const onChange = vi.fn();
  const view = renderWithProviders(<StoryMusicPanel project={story()} onChange={onChange} />);
  expect(await screen.findByRole('link', { name: 'Its makers' })).toHaveAttribute('href', 'https://makers.example');
  fireEvent.click(await screen.findByRole('button', { name: 'Choose the song: The whole story' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Use Calm: The whole story' }));
  expect(onChange).toHaveBeenLastCalledWith({ readSpeed: 1.2, music: { everywhere: calm, pages: {} } });
  view.rerender(<StoryMusicPanel project={story({ everywhere: calm, pages: { p1: storm } })} onChange={onChange} />);
  fireEvent.click(screen.getByRole('button', { name: 'Choose for single pages' }));
  fireEvent.change(screen.getByLabelText('Music for page 2'), { target: { value: 'none' } });
  expect(onChange).toHaveBeenLastCalledWith({ readSpeed: 1.2, music: { everywhere: calm, pages: { p1: storm, p2: null } } });
  fireEvent.change(screen.getByLabelText('Music for page 1'), { target: { value: 'story' } });
  expect(onChange).toHaveBeenLastCalledWith({ readSpeed: 1.2, music: { everywhere: calm, pages: {} } });
});

it.each([['writing', 'Read this chapter aloud'], ['interactive', 'Read the newest page']])('names the makers where a %s story with songs is read aloud, and nowhere without', async (mode, button) => {
  window.localStorage.setItem(storyImportMarkerKey, '2026-12-26T00:00:00Z');
  const makers = () => screen.queryAllByRole('link', { name: 'Its makers' });
  const show = async (music?: unknown) => {
    const told = { ...project('project-1', { mode, pages: [page('p1', 'The tide went out.')] }), read_settings: music ? { music } : {} };
    storyServer({ projects: [told] });
    const answer = globalThis.fetch;
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => (
      new URL(input instanceof Request ? input.url : String(input), 'http://localhost').pathname === '/api/music/engine'
        ? Response.json({ credits: [{ text: 'Its makers', url: 'https://makers.example' }] })
        : answer(input, init)
    )));
    const view = renderStoryteller();
    await screen.findByRole('button', { name: button });
    return view;
  };
  const view = await show();
  expect(makers()).toEqual([]);
  view.unmount();
  await show({ everywhere: calm, pages: {} });
  await waitFor(() => expect(makers()).toHaveLength(1));
  expect(makers()[0]).toHaveAttribute('href', 'https://makers.example');
});

it('lowers the song under the voice, holds it for a pause and changes it with the page', () => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout', 'performance'] });
  const told = story({ everywhere: calm, pages: { p2: storm } });
  type Now = { speaking: { pageId: string; line: number | null } | null; paused: boolean };
  const { rerender, unmount } = renderHook(({ speaking, paused }: Now) => useStoryMusic(told, speaking, paused), { initialProps: { speaking: null, paused: false } as Now });
  expect(FakeAudio.made).toEqual([]);
  rerender({ speaking: { pageId: 'p1', line: null }, paused: false });
  vi.advanceTimersByTime(3000);
  expect(heard()).toEqual([[calm.audio_url, 0.5]]);
  rerender({ speaking: { pageId: 'p1', line: 0 }, paused: false });
  vi.advanceTimersByTime(3000);
  expect(heard()).toEqual([[calm.audio_url, 0.125]]);
  rerender({ speaking: { pageId: 'p1', line: 0 }, paused: true });
  vi.advanceTimersByTime(3000);
  expect(heard()).toEqual([]);
  rerender({ speaking: { pageId: 'p2', line: 0 }, paused: false });
  vi.advanceTimersByTime(3000);
  expect(heard()).toEqual([[storm.audio_url, 0.125]]);
  rerender({ speaking: null, paused: false });
  vi.advanceTimersByTime(3000);
  expect(heard()).toEqual([]);
  unmount();
});
