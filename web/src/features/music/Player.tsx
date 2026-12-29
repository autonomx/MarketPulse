import type { RefObject } from 'react';
import { PauseIcon, PlayIcon, VolumeIcon } from './icons';
import { clock } from './musicText';
import { filled, usePlayer } from './usePlayer';
import { setVolume } from './volume';
import './Player.css';

interface Props {
  /** What is heard, as in "Play take 1". */
  what: string;
  src: string;
  /** The length of the sound, which is shown before anything of it is loaded. */
  samples: number;
  /** For a page that moves the sound itself. */
  sound?: RefObject<HTMLAudioElement | null>;
  preload?: 'none' | 'metadata';
  onTime?: (audio: HTMLAudioElement) => void;
  onPause?: () => void;
}

/** Plays one song: start and stop, the place in it, and how loud songs are. */
export function Player({ what, src, samples, sound, preload = 'none', onTime, onPause }: Props) {
  const { audio, at, playing, broken, loud, length, toggle, seek, events } = usePlayer({ samples, sound, onTime, onPause });
  return (
    <div className="sound-player" data-own-theme>
      <audio ref={audio} preload={preload} src={src} aria-label={`Listen to ${what}`} {...events} />
      <button type="button" className="sound-player-button" aria-label={`${playing ? 'Pause' : 'Play'} ${what}`} onClick={toggle}>{playing ? <PauseIcon /> : <PlayIcon />}</button>
      <span className="sound-player-time">{clock(at)}</span>
      <input type="range" className="sound-player-place" aria-label={`Place in ${what}`} aria-valuetext={`${clock(at)} of ${clock(length)}`} min={0} max={length} step={0.1} value={Math.min(at, length)} style={filled(at / length)} onChange={(event) => seek(Number(event.currentTarget.value))} />
      <span className="sound-player-time">{clock(length)}</span>
      <label className="sound-player-volume" title="How loud songs are played"><VolumeIcon />
        <input type="range" aria-label="Volume" min={0} max={1} step={0.05} value={loud} style={filled(loud)} onChange={(event) => setVolume(Number(event.currentTarget.value))} /></label>
      {broken ? <span role="alert" className="sound-player-broken">The sound can’t be played. Press play to try again.</span> : null}
    </div>
  );
}
