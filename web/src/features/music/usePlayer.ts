import { useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { SAMPLE_RATE } from './musicText';
import { useVolume } from './volume';

/** How far a slider or a sound is, for the stylesheet. */
export const filled = (part: number) => ({ '--filled': `${Math.min(100, Math.max(0, part * 100))}%` }) as CSSProperties;

interface Options { samples: number; sound?: RefObject<HTMLAudioElement | null>; onTime?: (audio: HTMLAudioElement) => void; onPause?: () => void }

/** One sound of the page: whether it plays, where it is, and the way to start, stop and move it. */
export function usePlayer({ samples, sound, onTime, onPause }: Options) {
  const own = useRef<HTMLAudioElement>(null);
  const audio = sound ?? own;
  const loud = useVolume();
  const [at, setAt] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [broken, setBroken] = useState(false);
  useEffect(() => { if (audio.current) audio.current.volume = loud; }, [audio, loud]);

  const toggle = () => {
    if (!audio.current) return;
    if (playing) { audio.current.pause(); return; }
    if (broken) { setBroken(false); audio.current.load(); }
    // Stopped again before it began is no fault; a sound that can't be read is told by `onError`.
    audio.current.play().catch(() => undefined);
  };
  const seek = (place: number) => { if (audio.current) audio.current.currentTime = place; setAt(place); };
  return {
    audio, at, playing, broken, loud, toggle, seek,
    length: Math.max(samples / SAMPLE_RATE, 0.1),
    events: {
      onPlay: () => setPlaying(true),
      onPause: () => { setPlaying(false); onPause?.(); },
      onEnded: () => setPlaying(false),
      // Another sound took its place.
      onEmptied: () => { setPlaying(false); setAt(0); },
      onTimeUpdate: (event: { currentTarget: HTMLAudioElement }) => { setAt(event.currentTarget.currentTime); onTime?.(event.currentTarget); },
      onError: () => { setPlaying(false); setBroken(true); },
    },
  };
}
