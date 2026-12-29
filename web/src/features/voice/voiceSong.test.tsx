import { act, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../../test/renderWithProviders';
import { forgetSpeechWaitingForSong, speechWaitsForSong } from '../../shared/speechWaitsForSong';
import { VoiceSongNotice } from './voiceSong';

let away = true;
let refuses = false;
const asked: string[] = [];

beforeEach(() => {
  away = true;
  refuses = false;
  asked.length = 0;
  vi.useFakeTimers();
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(new URL(String(input), 'http://localhost'), init);
    asked.push(`${request.method} ${new URL(request.url, 'http://localhost').pathname}`);
    if (refuses && request.method === 'POST') return Response.json({ detail: 'x' }, { status: 503 });
    return Response.json({ away });
  }));
});

afterEach(() => {
  forgetSpeechWaitingForSong();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const pass = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

describe('VoiceSongNotice', () => {
  it('is not there until speech is refused for a song, and goes when the song is over, saying nothing', async () => {
    const speakAgain = vi.fn();
    renderWithProviders(<VoiceSongNotice />);
    expect(screen.queryByText(/A song is being made/)).toBeNull();
    act(() => speechWaitsForSong(speakAgain));
    expect(screen.getByRole('status')).toHaveTextContent('A song is being made. The voice is back after this song.');
    await pass(3000);
    expect(screen.getByRole('status')).toBeInTheDocument();
    away = false;
    await pass(3000);
    expect(screen.queryByRole('status')).toBeNull();
    expect(speakAgain).not.toHaveBeenCalled();
    expect(asked).not.toContain('POST /api/tts/song/stop');
  });

  it('stops the song, and speaks once the voice is back', async () => {
    const speakAgain = vi.fn();
    renderWithProviders(<VoiceSongNotice />);
    act(() => speechWaitsForSong(speakAgain));
    fireEvent.click(screen.getByRole('button', { name: 'Stop the song' }));
    await pass(0);
    expect(asked).toContain('POST /api/tts/song/stop');
    expect(screen.getByRole('button', { name: 'Stop the song' })).toBeDisabled();
    expect(speakAgain).not.toHaveBeenCalled();
    away = false;
    await pass(3000);
    expect(speakAgain).toHaveBeenCalledTimes(1);
    expect(asked.filter((call) => call.startsWith('POST'))).toHaveLength(1);
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('can be pressed again when the song couldn’t be stopped', async () => {
    refuses = true;
    renderWithProviders(<VoiceSongNotice />);
    act(() => speechWaitsForSong(vi.fn()));
    fireEvent.click(screen.getByRole('button', { name: 'Stop the song' }));
    await pass(0);
    expect(screen.getByRole('status')).toHaveTextContent('The song couldn’t be stopped.');
    refuses = false;
    fireEvent.click(screen.getByRole('button', { name: 'Stop the song' }));
    await pass(0);
    expect(screen.getByRole('status')).toHaveTextContent('Stopping the song.');
    expect(asked.filter((call) => call.startsWith('POST'))).toHaveLength(2);
  });

  it('is forgotten when the page is left', async () => {
    const { unmount } = renderWithProviders(<VoiceSongNotice />);
    act(() => speechWaitsForSong(vi.fn()));
    unmount();
    await act(async () => undefined);
    renderWithProviders(<VoiceSongNotice />);
    expect(screen.queryByRole('status')).toBeNull();
  });
});
