import { useEffect, useRef } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { campaignMusicKey, rpgMusicClient, type RpgSong, type RpgSongs } from './api/rpgMusicClient';
import { SongCredits } from '../../shared/SongCredits';
import { setListening } from './sceneMusic/listening';

const POLL_MS = 5000;
const isBeingMade = (song: RpgSong) => song.state === 'writing' || song.state === 'making';

/** The campaign's songs (docs/rpg/design/music.md, 5), and what the journal can do with them. */
export function useDeedSongs(sessionId?: string) {
  const queries = useQueryClient();
  const key = ['feature', 'rpg', 'deed-songs', sessionId];
  const songs = useQuery({
    queryKey: key, queryFn: () => rpgMusicClient.songs(sessionId as string), enabled: Boolean(sessionId), retry: false,
    refetchInterval: (current) => (current.state.data?.songs.some(isBeingMade) ? POLL_MS : false),
  });
  const change = useMutation({
    mutationFn: (call: () => Promise<RpgSongs>) => call(),
    onSuccess: (now) => queries.setQueryData(key, now),
    onError: () => void queries.invalidateQueries({ queryKey: key }),
  });
  // What an inn sings changed: a song was finished or removed.
  const finished = (songs.data?.songs ?? []).filter((song) => song.state === 'ready').map((song) => song.id).join(' ');
  const known = useRef<string | null>(null);
  useEffect(() => {
    if (!sessionId || !songs.data) return;
    if (known.current !== null && known.current !== finished) void queries.invalidateQueries({ queryKey: campaignMusicKey(sessionId) });
    known.current = finished;
  }, [finished, queries, sessionId, songs.data]);
  return { ...change, data: songs.data };
}

export type DeedSongs = ReturnType<typeof useDeedSongs>;

/** *Have a song made of it*, on a row that tells of the hero's own deed. */
export function MakeSongOfDeed({ deed, sessionId, songs }: { deed: string; sessionId: string; songs: DeedSongs }) {
  const { data } = songs;
  if (!data?.can_make || data.songs.length >= data.most || data.songs.some((song) => song.deed === deed)) return null;
  const other = data.songs.some(isBeingMade);
  return (
    <button className="rpg-secondary-button rpg-chronicle-make-song" type="button" disabled={other || songs.isPending}
      title={other ? 'Another song is being made.' : undefined}
      onClick={() => songs.mutate(() => rpgMusicClient.makeSong(sessionId, deed, crypto.randomUUID()))}>
      Have a song made of it
    </button>
  );
}

function stateWords(song: RpgSong): string {
  if (song.state === 'writing') return 'The words are being written.';
  if (song.state === 'failed') return song.message || 'It could not be made.';
  if (song.state !== 'making') return '';
  return song.waits_for === 'quiet' ? 'The words are written. It waits until the voices and the chat have been quiet for a while.' : 'The words are written. The song is being made.';
}

function Song({ sessionId, song, songs }: { sessionId: string; song: RpgSong; songs: DeedSongs }) {
  // Removed or left while it plays: a player that is gone tells nobody that it stopped.
  useEffect(() => () => setListening(song.id, false), [song.id]);
  const name = song.title || 'A song';
  const act = (call: () => Promise<RpgSongs>) => () => songs.mutate(call);
  const words = stateWords(song);
  return (
    <li className="rpg-deed-song">
      <strong>{name}</strong>
      <span className="rpg-chronicle-cause">{song.line}</span>
      {words ? <p role="status">{words}</p> : null}
      {song.url ? (
        <audio controls preload="none" src={song.url} aria-label={`Listen to ${name}`}
          onPlay={() => setListening(song.id, true)} onPause={() => setListening(song.id, false)} onEnded={() => setListening(song.id, false)} />
      ) : null}
      {song.words ? <details><summary>Words</summary><p className="rpg-deed-song-words">{song.words}</p></details> : null}
      <div className="rpg-deed-song-actions">
        {song.state === 'failed' ? <button type="button" disabled={songs.isPending || !songs.data?.can_make} onClick={act(() => rpgMusicClient.songAgain(sessionId, song.id))}>Try again</button> : null}
        {song.state === 'making' && song.waits_for === 'quiet' ? <button type="button" disabled={songs.isPending} onClick={act(() => rpgMusicClient.songNow(sessionId, song.id))}>Make it now</button> : null}
        <button className="rpg-secondary-button" type="button" disabled={songs.isPending} aria-label={`Remove ${name}`}
          onClick={act(() => rpgMusicClient.removeSong(sessionId, song.id))}>{isBeingMade(song) ? 'Stop making it' : 'Remove'}</button>
      </div>
    </li>
  );
}

/** The songs made of the hero's deeds: an inn sings them on a later evening, and they can be heard here at any time. */
export function DeedSongList({ sessionId, songs }: { sessionId: string; songs: DeedSongs }) {
  if (!songs.data?.songs.length && !songs.isError) return null;
  return (
    <section aria-label="Songs of your deeds" className="rpg-chronicle-season">
      <h4>Songs of your deeds</h4>
      <SongCredits credits={songs.data?.credits} />
      {songs.isError ? <p role="alert">{songs.error.message}</p> : null}
      <ul className="rpg-list-stack">
        {(songs.data?.songs ?? []).map((song) => <Song key={song.id} sessionId={sessionId} song={song} songs={songs} />)}
      </ul>
    </section>
  );
}
