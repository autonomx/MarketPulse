import { useQuery } from '@tanstack/react-query';
import { useId, type RefObject } from 'react';
import { musicClient, musicKeys, type MusicRequest, type MusicTake, type Waveform } from './api/musicClient';
import { PauseIcon, PlayIcon, VolumeIcon } from './icons';
import { Menu } from './Menu';
import { clock } from './musicText';
import { filled, usePlayer } from './usePlayer';
import { setVolume } from './volume';

const BARS = 88;

/** Bars from the loudest places of the sound, 88 across and 100 high. */
function bars(wave: Waveform): string {
  const count = wave.high.length;
  if (!count) return '';
  const heights = Array.from({ length: BARS }, (_, bar) => {
    const from = Math.floor((bar * count) / BARS);
    const to = Math.max(from + 1, Math.floor(((bar + 1) * count) / BARS));
    let top = 0;
    for (let at = from; at < to; at += 1) top = Math.max(top, wave.high[at] ?? 0, -(wave.low[at] ?? 0));
    return top;
  });
  const loudest = Math.max(1, ...heights);
  return heights.map((height, bar) => { const half = Math.max(2, (height / loudest) * 48); return `M${bar + 0.2} ${50 - half}h.6v${2 * half}h-.6z`; }).join('');
}

/** Plays a take from a picture of its sound. */
export function TakePlayer({ request, take, src, sound }: { request: MusicRequest; take: MusicTake; src: string; sound: RefObject<HTMLAudioElement | null> }) {
  const what = `take ${take.number}`;
  const { audio, at, playing, broken, loud, length, toggle, seek, events } = usePlayer({ samples: take.length_samples, sound });
  const wave = useQuery({ queryKey: musicKeys.takeWaveform(request.id, take.number), queryFn: () => musicClient.takeWaveform(request.id, take.number), staleTime: Infinity, retry: false });
  const id = useId();
  const path = wave.data ? bars(wave.data) : '';
  return (
    <div className="take-player">
      <audio ref={audio} preload="none" src={src} aria-label={`Listen to ${what}`} {...events} />
      <div className={path ? 'take-wave' : 'take-wave plain'} style={filled(at / length)}>
        {path ? (
          <svg viewBox={`0 0 ${BARS} 100`} preserveAspectRatio="none" aria-hidden="true" focusable="false">
            <clipPath id={id}><rect width={(Math.min(at, length) / length) * BARS} height="100" /></clipPath>
            <path className="take-wave-rest" d={path} /><path className="take-wave-played" d={path} clipPath={`url(#${id})`} />
          </svg>
        ) : null}
        <input type="range" aria-label={`Place in ${what}`} aria-valuetext={`${clock(at)} of ${clock(length)}`} min={0} max={length} step={0.1} value={Math.min(at, length)} onChange={(event) => seek(Number(event.currentTarget.value))} />
      </div>
      <Menu label="Volume" face={<VolumeIcon />} className="end quiet" stays>
        <input type="range" aria-label="How loud songs are played" min={0} max={1} step={0.05} value={loud} onChange={(event) => setVolume(Number(event.currentTarget.value))} />
      </Menu>
      <button type="button" className="music-play large" aria-label={`${playing ? 'Pause' : 'Play'} ${what}`} onClick={toggle}>{playing ? <PauseIcon /> : <PlayIcon />}</button>
      {at > 0 ? <small className="take-place">{clock(at)} / {clock(length)}</small> : null}
      {broken ? <small role="alert" className="take-place">The sound can’t be played. Press play to try again.</small> : null}
    </div>
  );
}
