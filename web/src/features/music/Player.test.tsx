import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Player } from './Player';
import { setVolume } from './volume';

const play = vi.fn(async function (this: HTMLMediaElement) { fireEvent.play(this); });
const pause = vi.fn(function (this: HTMLMediaElement) { fireEvent.pause(this); });

beforeEach(() => {
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(play);
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(pause);
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => undefined);
});
afterEach(() => { setVolume(1); vi.restoreAllMocks(); play.mockClear(); pause.mockClear(); });

const show = () => render(<Player what="take 1" src="/take.flac" samples={48_000 * 90} />);

it('plays and pauses, and shows the length before anything is loaded', () => {
  show();
  expect(screen.getByText('1:30')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Play take 1' }));
  expect(play).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByRole('button', { name: 'Pause take 1' }));
  expect(pause).toHaveBeenCalledOnce();
  expect(screen.getByRole('button', { name: 'Play take 1' })).toBeTruthy();
});

it('goes to the place that is chosen', () => {
  show();
  fireEvent.change(screen.getByRole('slider', { name: 'Place in take 1' }), { target: { value: '30' } });
  expect(screen.getByLabelText<HTMLAudioElement>('Listen to take 1').currentTime).toBe(30);
  expect(screen.getByText('0:30')).toBeTruthy();
});

it('keeps one loudness for every player', () => {
  render(<><Player what="take 1" src="/1.flac" samples={48_000} /><Player what="take 2" src="/2.flac" samples={48_000} /></>);
  fireEvent.change(screen.getAllByLabelText('Volume')[0], { target: { value: '0.4' } });
  expect(screen.getByLabelText<HTMLAudioElement>('Listen to take 2').volume).toBeCloseTo(0.4);
  expect(window.localStorage.getItem('omnix.music.volume')).toBe('0.4');
});

it('says so when the sound can’t be played, and loads it again at the next press', () => {
  show();
  fireEvent.error(screen.getByLabelText('Listen to take 1'));
  expect(screen.getByRole('alert').textContent).toContain('can’t be played');
  fireEvent.click(screen.getByRole('button', { name: 'Play take 1' }));
  expect(HTMLMediaElement.prototype.load).toHaveBeenCalledOnce();
  expect(screen.queryByRole('alert')).toBeNull();
});
