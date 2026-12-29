import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { rpgMusicClient, type RpgCueName, type RpgMusicCue, type RpgMusicTake, type RpgWorldMusic as WorldMusic } from './api/rpgMusicClient';
import { SongCredits } from '../../shared/SongCredits';
import './RpgWorldMusic.css';

const POLL_MS = 4000;

/** What each moment is, in the order an author reads them (docs/rpg/design/music.md, 2). */
const MOMENTS: Array<[RpgCueName, string, string]> = [
  ['title', 'Title', 'The world’s theme, on the title screen.'],
  ['town', 'In a town', 'Its streets and rooms, by day.'],
  ['inn', 'In an inn', 'Where there is lodging, food or drink.'],
  ['song', 'A song in the inn', 'Sung now and then in the evening. Choose songs with voices.'],
  ['wilds', 'Open country', 'Roads, woods and fields.'],
  ['harsh', 'Harsh land', 'Desert, snow, high mountains, swamp, or a storm.'],
  ['deep', 'Under the ground', 'Caves, cellars and ruins.'],
  ['night', 'Night', 'Out of doors after dark.'],
  ['fight', 'A fight', 'Without a piece, a fight is silent.'],
  ['boss', 'A fight with a boss', 'Falls back to the fight’s music.'],
  ['fallen', 'The hero’s defeat', 'Without a piece, silence.'],
];

const BUSY = ['waiting', 'making'];

/** 95 → 1:35 */
export function minutes(seconds: number): string {
  const whole = Math.round(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

function takeLine(take: RpgMusicTake): string {
  if (take.state === 'waiting') return take.waits_for === 'quiet' ? 'Waits until the voices and the chat have been quiet for a while.' : 'Waits for its turn.';
  if (take.state === 'making') return 'Being made.';
  if (take.state === 'failed') return take.message || 'It could not be made.';
  return take.state === 'ready' ? '' : 'Not made.';
}

type Act = (call: () => Promise<WorldMusic>) => void;
interface RowProps { act: Act; busy: boolean; state: WorldMusic; worldId: string }

function Library({ act, busy, cue, worldId }: RowProps & { cue: RpgCueName }) {
  const [search, setSearch] = useState('');
  const songs = useQuery({
    queryKey: ['feature', 'rpg', 'music-library', search], queryFn: () => rpgMusicClient.library(search), retry: false,
  });
  return (
    <div className="rpg-world-music-choice">
      <label>Search your library <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
      {songs.isError ? <p className="rpg-world-catalog-error">{songs.error.message}</p> : null}
      {songs.data && !songs.data.length ? <p>{search ? 'No song has that name.' : 'Your library has no songs yet. Make one in the Music Studio.'}</p> : null}
      <ul>
        {(songs.data ?? []).map((song) => (
          <li key={song.version_id}>
            <span>{song.title} <small>{minutes(song.seconds)}</small></span>
            {song.url ? <audio controls preload="none" src={song.url} aria-label={`Listen to ${song.title}`} /> : null}
            <button className="rpg-secondary-button" type="button" disabled={busy || song.too_long}
              title={song.too_long ? 'It is too long for a world.' : undefined}
              onClick={() => act(() => rpgMusicClient.addSong(worldId, cue, song.version_id))}>
              {song.too_long ? 'Too long' : 'Use it'}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function MakeOne({ act, busy, row, cue, worldId }: RowProps & { cue: RpgCueName; row: RpgMusicCue }) {
  const [words, setWords] = useState(row.words);
  const [formKey] = useState(() => crypto.randomUUID());
  return (
    <form className="rpg-world-music-choice" onSubmit={(event) => { event.preventDefault(); act(() => rpgMusicClient.make(worldId, cue, words.trim(), formKey)); }}>
      <label>What it should sound like <textarea rows={3} maxLength={2000} value={words} onChange={(event) => setWords(event.target.value)} /></label>
      <p>Two takes of a minute and a half, without voices. They are made while the voices and the chat are quiet.</p>
      <button type="submit" disabled={busy || words.trim().length < 3}>Make it</button>
    </form>
  );
}

function Making({ act, busy, row, cue, worldId }: RowProps & { cue: RpgCueName; row: RpgMusicCue }) {
  if (!row.making.length) return null;
  const waits = row.making.some((take) => take.state === 'waiting' && take.waits_for === 'quiet');
  return (
    <div className="rpg-world-music-choice">
      <ul>
        {row.making.map((take) => (
          <li key={take.number}>
            <span>Take {take.number} <small role="status">{takeLine(take)}</small></span>
            {take.url ? <audio controls preload="none" src={take.url} aria-label={`Listen to take ${take.number}`} /> : null}
            {take.state === 'ready' ? (
              <button type="button" disabled={busy} onClick={() => act(() => rpgMusicClient.useTake(worldId, cue, take.number))}>Use take {take.number}</button>
            ) : null}
          </li>
        ))}
      </ul>
      <div className="rpg-world-music-actions">
        {waits ? <button type="button" disabled={busy} onClick={() => act(() => rpgMusicClient.makeNow(worldId, cue))}>Make it now</button> : null}
        <button className="rpg-secondary-button" type="button" disabled={busy} onClick={() => act(() => rpgMusicClient.putAway(worldId, cue))}>
          {row.making.some((take) => BUSY.includes(take.state)) ? 'Stop making it' : 'Put the takes away'}
        </button>
      </div>
    </div>
  );
}

function Moment(props: RowProps & { moment: [RpgCueName, string, string]; row: RpgMusicCue }) {
  const { act, busy, moment: [cue, name, about], row, state, worldId } = props;
  const [open, setOpen] = useState<'' | 'library' | 'make'>('');
  const full = row.pieces.length >= state.limits.of_a_cue;
  // What was opened closes once it worked; a refusal leaves it as it is.
  const done: Act = (call) => act(async () => { const next = await call(); setOpen(''); return next; });
  const toggle = (what: 'library' | 'make') => setOpen((now) => (now === what ? '' : what));
  return (
    <li className="rpg-world-music-moment">
      <h4>{name}</h4>
      <p>{about}</p>
      {row.pieces.length ? (
        <ul>
          {row.pieces.map((piece) => (
            <li key={piece.id}>
              <span>{piece.title || 'Untitled'} <small>{minutes(piece.seconds)}</small></span>
              <audio controls preload="none" src={piece.url} aria-label={`Listen to ${piece.title || 'this piece'}`} />
              <button className="rpg-secondary-button" type="button" disabled={busy} aria-label={`Remove ${piece.title || 'this piece'}`}
                onClick={() => act(() => rpgMusicClient.remove(worldId, piece.id))}>Remove</button>
            </li>
          ))}
        </ul>
      ) : null}
      <Making act={act} busy={busy} state={state} worldId={worldId} cue={cue} row={row} />
      {full ? null : (
        <div className="rpg-world-music-actions">
          {state.can_choose ? <button className="rpg-secondary-button" type="button" aria-expanded={open === 'library'} onClick={() => toggle('library')}>Choose from your library</button> : null}
          {state.can_make && !row.making.length && cue !== 'song' ? (
            <button className="rpg-secondary-button" type="button" aria-expanded={open === 'make'} onClick={() => toggle('make')}>Make one</button>
          ) : null}
        </div>
      )}
      {open === 'library' && !full ? <Library act={done} busy={busy} state={state} worldId={worldId} cue={cue} /> : null}
      {open === 'make' && !row.making.length && !full ? <MakeOne act={done} busy={busy} state={state} worldId={worldId} cue={cue} row={row} /> : null}
    </li>
  );
}

/** The music a world brings (docs/rpg/design/music.md, 3 and 4): its author chooses songs from the library for each moment
 *  of the game, or has them made. Running campaigns hear a new piece without a turn. */
export function RpgWorldMusic({ worldId }: { worldId: string }) {
  const queryClient = useQueryClient();
  const queryKey = ['feature', 'rpg', 'world-music', worldId];
  const query = useQuery({
    queryKey,
    queryFn: () => rpgMusicClient.world(worldId),
    refetchInterval: (current) => (current.state.data?.cues.some((row) => row.making.some((take) => BUSY.includes(take.state))) ? POLL_MS : false),
    retry: false,
  });
  const change = useMutation({
    mutationFn: (call: () => Promise<WorldMusic>) => call(),
    onSuccess: (state) => queryClient.setQueryData(queryKey, state),
    onError: () => void query.refetch(),
  });
  const state = query.data;
  if (!state) return query.isError ? <p className="rpg-world-catalog-error">{query.error.message}</p> : null;
  const rows = new Map(state.cues.map((row) => [row.cue, row]));
  const pieces = state.cues.flatMap((row) => row.pieces);
  const length = pieces.reduce((sum, piece) => sum + piece.seconds, 0);
  return (
    <section className="rpg-world-music" aria-label="Music">
      <h3>Music</h3>
      <p>{pieces.length
        ? `${pieces.length} ${pieces.length === 1 ? 'piece' : 'pieces'}, ${minutes(length)} in all, ${(state.bytes / 1024 / 1024).toFixed(1)} of ${Math.round(state.limits.bytes / 1024 / 1024)} MB. A shared world takes them along.`
        : 'This world is silent. Give its moments music, and the game plays the piece that fits where the story stands.'}</p>
      <SongCredits credits={state.credits} />
      {state.can_make ? null : <p>{state.reason}</p>}
      {change.isError ? <p className="rpg-world-catalog-error" role="alert">{change.error.message}</p> : null}
      <details>
        <summary>The moments of the game</summary>
        <ul className="rpg-world-music-moments">
          {MOMENTS.map((moment) => {
            const row = rows.get(moment[0]);
            return row ? <Moment key={moment[0]} act={change.mutate} busy={change.isPending} moment={moment} row={row} state={state} worldId={worldId} /> : null;
          })}
        </ul>
      </details>
    </section>
  );
}
