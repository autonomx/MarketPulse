import { Text } from '@mantine/core';
import { useMutation } from '@tanstack/react-query';
import { errorText, musicClient, type MusicSong } from './api/musicClient';
import { DotsIcon, PauseIcon, PictureIcon, PlayIcon, StarIcon, TrashIcon, VolumeIcon } from './icons';
import { Menu } from './Menu';
import { clock, sampleClock, sizeText } from './musicText';
import { shortStyle } from './presets';
import { SongArt } from './SongArt';
import { useCover } from './useCover';
import { useRefresh } from './useMusic';
import { filled, usePlayer } from './usePlayer';
import { setVolume } from './volume';

/** A kept song in the library: heard here, opened, starred, given a cover, or put in the trash. */
export function SongRow({ song, onOpen }: { song: MusicSong; onOpen: (id: string) => void }) {
  const refresh = useRefresh();
  const change = useMutation({ mutationFn: (values: Parameters<typeof musicClient.changeSong>[1]) => musicClient.changeSong(song.id, values), onSettled: refresh });
  const remove = useMutation({ mutationFn: () => musicClient.deleteSong(song.id), onSettled: refresh });
  const cover = useCover(song);
  const { audio, at, playing, broken, loud, length, toggle, seek, events } = usePlayer({ samples: song.length_samples });
  const forever = () => {
    if (window.confirm(`Delete “${song.title}” forever? Its ${song.versions === 1 ? 'one version' : `${song.versions} versions`} and its takes are removed from the disk. This frees about ${sizeText(song.audio_bytes)} and can’t be undone.`)) remove.mutate();
  };
  const error = change.error ?? remove.error;
  const heard = playing || at > 0;
  return (
    <li className="music-song" aria-label={song.title} data-playing={heard || undefined}>
      <div className="music-song-head">
        <button type="button" className="music-song-open" onClick={() => onOpen(song.id)} title={[song.style, song.versions === 1 ? '1 version' : `${song.versions} versions`, sizeText(song.audio_bytes)].filter(Boolean).join(' · ')}>
          <SongArt id={song.id} style={song.style} cover={song.cover_url} />
          <span><b>{song.title}</b><small>{[shortStyle(song.style), `v${song.versions}`].filter(Boolean).join(' · ')}</small></span>
        </button>
        <small className="music-song-length">{sampleClock(song.length_samples)}</small>
        {song.audio_url ? <button type="button" className="music-play" aria-label={`${playing ? 'Pause' : 'Play'} ${song.title}`} onClick={toggle}>{playing ? <PauseIcon /> : <PlayIcon />}</button> : null}
        {song.binned ? null : <button type="button" className="music-star" aria-pressed={song.favourite} aria-label={`Favourite: ${song.title}`} onClick={() => change.mutate({ favourite: !song.favourite })}><StarIcon filled={song.favourite} /></button>}
        {song.binned ? null : (
          <Menu label={`More for ${song.title}`} face={<DotsIcon />} className="end quiet">
            <button type="button" onClick={() => onOpen(song.id)}>Open the song</button>
            <button type="button" disabled={cover.busy || cover.making} onClick={() => cover.make()}><PictureIcon />{cover.label}</button>
            {song.cover_url ? <button type="button" disabled={cover.busy} onClick={cover.remove}>Remove the cover</button> : null}
            <button type="button" disabled={change.isPending} onClick={() => change.mutate({ binned: true })}><TrashIcon />Move to the trash</button>
          </Menu>
        )}
      </div>
      {song.binned ? (
        <div className="music-take-actions">
          <button type="button" className="music-outline" disabled={change.isPending} onClick={() => change.mutate({ binned: false })}>Put back</button>
          <button type="button" className="music-outline danger" disabled={remove.isPending} onClick={forever}>Delete forever</button>
        </div>
      ) : null}
      {song.audio_url ? <audio ref={audio} preload="none" src={song.audio_url} aria-label={`Listen to ${song.title}`} {...events} /> : null}
      {song.audio_url && heard ? (
        <div className="sound-player">
          <span className="sound-player-time">{clock(at)}</span>
          <input type="range" aria-label={`Place in ${song.title}`} aria-valuetext={`${clock(at)} of ${clock(length)}`} min={0} max={length} step={0.1} value={Math.min(at, length)} style={filled(at / length)} onChange={(event) => seek(Number(event.currentTarget.value))} />
          <label className="sound-player-volume"><VolumeIcon /><input type="range" aria-label="Volume" min={0} max={1} step={0.05} value={loud} style={filled(loud)} onChange={(event) => setVolume(Number(event.currentTarget.value))} /></label>
        </div>
      ) : null}
      {broken ? <Text size="xs" role="alert">The sound can’t be played. Press play to try again.</Text> : null}
      {cover.making ? <div className="music-cover-state" role="status"><span className="music-ring" aria-hidden="true" />Painting the cover…<button type="button" className="music-quiet-button" disabled={cover.busy} onClick={cover.stop}>Stop</button></div> : null}
      {error || cover.problem ? <Text size="xs" role="alert">{error ? errorText(error) : cover.problem}</Text> : null}
    </li>
  );
}
