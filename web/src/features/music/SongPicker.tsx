import { useQuery } from '@tanstack/react-query';
import { useDeferredValue, useState, type ReactNode } from 'react';
import { errorText, musicClient, musicKeys, type SongFilter } from './api/musicClient';
import { keepEnter } from './keepEnter';
import { Player } from './Player';
import './SongPicker.css';

/** A song as another workspace keeps it: the version that was heard when it was chosen. */
export interface PickedSong { versionId: string; title: string; audioUrl: string; style: string }

const every: SongFilter = { search: '', project_id: '', favourites: false, recent: false, binned: false };

/** Whether this Omnix has a music library: without the Music Studio nothing offers a song. */
export function useMusicLibraryIsHere(): boolean {
  return useQuery({
    queryKey: [...musicKeys.songs, 'library-here'], queryFn: async () => { await musicClient.songs(every, ''); return true; },
    retry: false, staleTime: 5 * 60_000, refetchOnWindowFocus: false,
  }).data === true;
}

export function SongList({ label, onPick }: { label: string; onPick: (song: PickedSong) => void }) {
  const [typed, setTyped] = useState('');
  const search = useDeferredValue(typed.trim());
  const songs = useQuery({
    queryKey: [...musicKeys.songs, 'picker', search], queryFn: () => musicClient.songs({ ...every, search }, ''), retry: false,
  });
  const found = (songs.data?.items ?? []).flatMap((song) => (song.current_version_id && song.audio_url ? [{ ...song, versionId: song.current_version_id, audioUrl: song.audio_url }] : []));
  return (
    <div className="song-picker-list">
      <input type="search" aria-label={`Search songs: ${label}`} placeholder="Search your songs" value={typed} onKeyDown={keepEnter} onChange={(event) => setTyped(event.currentTarget.value)} />
      {songs.error ? <p role="alert">{errorText(songs.error)}</p> : null}
      {songs.data && !found.length ? <p>{search ? 'No song has that name.' : 'Your library has no songs yet. Make one in the Music Studio.'}</p> : null}
      <ul>
        {found.map((song) => (
          <li key={song.id}>
            <span>{song.title}</span>
            <button type="button" aria-label={`Use ${song.title}: ${label}`} onClick={() => onPick({ versionId: song.versionId, title: song.title, audioUrl: song.audioUrl, style: song.style })}>Use</button>
            <Player what={song.title} src={song.audioUrl} samples={song.length_samples} />
          </li>
        ))}
      </ul>
      {songs.data?.has_more ? <p>There are more songs. Search for one by name.</p> : null}
    </div>
  );
}

/** One place for a song: what is chosen, and the library to choose from when it is opened. */
export function SongPicker({ label, title, none = 'None', other, disabled = false, onPick }: {
  label: string;
  /** The chosen song's name; empty when there is none. */
  title: string;
  /** What stands there when no song is chosen. */
  none?: string;
  /** Another way to a song than the library, offered while one is being chosen. */
  other?: ReactNode;
  disabled?: boolean;
  /** The song that was chosen, or null when it was taken away. */
  onPick: (song: PickedSong | null) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="song-picker" role="group" aria-label={label}>
      <div className="song-picker-row">
        <span><b>{label}</b> <small>{title || none}</small></span>
        <button type="button" disabled={disabled} aria-expanded={open} aria-label={`${title ? 'Change' : 'Choose'} the song: ${label}`} onClick={() => setOpen(!open)}>{open ? 'Close' : title ? 'Change' : 'Choose'}</button>
        {open || !title ? other : null}
        {title ? <button type="button" disabled={disabled} aria-label={`Take the song away: ${label}`} onClick={() => { setOpen(false); onPick(null); }}>Remove</button> : null}
      </div>
      {open && !disabled ? <SongList label={label} onPick={(song) => { setOpen(false); onPick(song); }} /> : null}
    </div>
  );
}
