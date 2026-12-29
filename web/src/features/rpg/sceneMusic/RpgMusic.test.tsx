import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders, stubGateway } from '../../../test/renderWithProviders';
import { RpgMusic } from './RpgMusic';
import { setListening } from './listening';
import { MusicChoice } from './MusicChoice';
import { resetRpgMusicSettingsForTests, rpgMusicSettings } from './rpgMusicSettings';

const played: string[] = [];
const paused: string[] = [];
const audios: Array<{ src: string; volume: number }> = [];

class QuietAudio {
  src = ''; volume = 0; currentTime = 0; onended = null; onerror = null;
  constructor() { audios.push(this); }
  play() { played.push(this.src); return Promise.resolve(); }
  pause() { paused.push(this.src); }
}

const TITLE = { id: 'p1', cue: 'title', title: 'The Long Road', seconds: 90, made_with: '', url: '/api/assets/a/audio' };

describe('RpgMusic', () => {
  // Loaded when music plays; its first load can take longer than a query waits while other files run.
  beforeAll(() => import('./PlayedMusic').then(() => undefined));
  beforeEach(() => { vi.stubGlobal('Audio', QuietAudio); played.length = 0; paused.length = 0; audios.length = 0; });
  afterEach(() => { vi.unstubAllGlobals(); window.localStorage.clear(); resetRpgMusicSettingsForTests(); });

  it('plays the title’s theme, with a switch where there are no settings', async () => {
    stubGateway({ '/api/rpg/title/one/music': () => ({ ok: true, pieces: [TITLE] }) });
    const page = renderWithProviders(<RpgMusic campaignId="one" cues={['title']} withSwitch />);
    const button = await screen.findByRole('button', { name: 'Music on' });
    await waitFor(() => expect(played).toEqual(['/api/assets/a/audio']));
    await waitFor(() => expect(Math.max(...audios.map((audio) => audio.volume))).toBeGreaterThan(0));
    fireEvent.click(button);
    expect(screen.getByRole('button', { name: 'Music off' })).toHaveAttribute('aria-pressed', 'false');
    expect(Math.max(...audios.map((audio) => audio.volume))).toBe(0);
    act(() => page.unmount());
  });

  it('shows and plays nothing in a world without music, or where the music can’t be read', async () => {
    const fetched = stubGateway({ '/api/rpg/title/none/music': () => ({ ok: true, pieces: [] }) });
    renderWithProviders(<><RpgMusic campaignId="none" cues={['title']} withSwitch /><RpgMusic campaignId="gone" cues={['town']} withSwitch /><RpgMusic campaignId="quiet" cues={[]} /></>);
    await waitFor(() => expect(fetched).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(played).toEqual([]));
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('links to the makers of the songs, on the title and during play', async () => {
    const credits = [{ text: 'Its makers', url: 'https://makers.example' }];
    stubGateway({ '/api/rpg/title/one/music': () => ({ ok: true, pieces: [TITLE], credits }), '/api/rpg/title/two/music': () => ({ ok: true, pieces: [TITLE], credits: [] }) });
    const page = renderWithProviders(<RpgMusic campaignId="one" cues={['title']} withSwitch />);
    expect(await screen.findByRole('link', { name: 'Its makers' })).toHaveAttribute('href', 'https://makers.example');
    // Nothing plays in this moment, and the campaign has such songs all the same.
    page.rerender(<RpgMusic campaignId="one" cues={['town']} />);
    expect(await screen.findByRole('link', { name: 'Its makers' })).toBeInTheDocument();
    page.rerender(<RpgMusic campaignId="two" cues={['title']} />);
    await waitFor(() => expect(screen.queryByRole('link')).not.toBeInTheDocument());
    act(() => page.unmount());
  });

  it('is set on this device, at once', () => {
    renderWithProviders(<MusicChoice />);
    expect(screen.getByRole('radio', { name: 'Medium' })).toBeChecked();
    fireEvent.click(screen.getByRole('radio', { name: 'Off' }));
    expect(rpgMusicSettings()).toEqual({ on: false, loudness: 'medium' });
    fireEvent.click(screen.getByRole('radio', { name: 'Quiet' }));
    expect(rpgMusicSettings()).toEqual({ on: true, loudness: 'quiet' });
    expect(window.localStorage.getItem('omnix:rpg:music-loudness')).toBe('quiet');
  });

  it('asks again for what an inn sings as the evening comes, and is quiet while a song of the journal’s plays', async () => {
    const town = { ...TITLE, cue: 'town' };
    const fetched = stubGateway({ '/api/rpg/title/one/music': () => ({ ok: true, pieces: [town] }) });
    const page = renderWithProviders(<RpgMusic campaignId="one" cues={['town']} withSwitch />);
    await waitFor(() => expect(played).toHaveLength(1));
    act(() => setListening('song:1', true));
    await waitFor(() => expect(paused).toContain('/api/assets/a/audio'), { timeout: 4000 });
    act(() => setListening('song:1', false));
    page.rerender(<RpgMusic campaignId="one" cues={['song', 'inn', 'town']} withSwitch />);
    await waitFor(() => expect(fetched).toHaveBeenCalledTimes(2));
    act(() => page.unmount());
  });
});
