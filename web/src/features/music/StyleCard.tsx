import type { ReactNode } from 'react';
import { PauseIcon, PlayIcon } from './icons';
import { PREVIEW_SAMPLES, type StylePreset } from './presets';
import { usePlayer } from './usePlayer';

interface Props { preset: StylePreset; small?: boolean; selected?: boolean; playing: boolean; onPlay: () => void; onChoose: () => void; children?: ReactNode }

/** One of the studio's styles: its picture, its name, and a song to hear. */
export function StyleCard({ preset, small = false, selected, playing, onPlay, onChoose, children }: Props) {
  return (
    <li className={small ? 'music-style-card small' : 'music-style-card'} data-selected={selected || undefined}>
      <button type="button" className="music-style-choose" aria-pressed={selected} aria-label={small ? `Open the style ${preset.name}` : `Choose ${preset.name}`} onClick={onChoose}>
        <img src={small ? preset.card : preset.picture} alt="" decoding="async" />
        <span><b>{preset.name}</b><small>{small ? preset.tags : preset.line}</small></span>
      </button>
      <button type="button" className="music-play" aria-label={`${playing ? 'Pause' : 'Play'} the ${preset.name} preview`} onClick={onPlay}>{playing ? <PauseIcon /> : <PlayIcon />}</button>
      {children}
    </li>
  );
}

/** The same card with a player of its own, for a page without a preview panel. */
export function PlayingStyleCard({ preset, onChoose }: { preset: StylePreset; onChoose: () => void }) {
  const player = usePlayer({ samples: PREVIEW_SAMPLES });
  return (
    <StyleCard preset={preset} small playing={player.playing} onPlay={player.toggle} onChoose={onChoose}>
      <audio ref={player.audio} preload="none" src={preset.sound} aria-label={`Listen to ${preset.name}`} {...player.events} />
    </StyleCard>
  );
}
