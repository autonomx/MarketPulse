import { Text } from '@mantine/core';
import { useState } from 'react';
import type { MusicSong } from './api/musicClient';
import { PictureIcon } from './icons';
import { useCover } from './useCover';

/** Has the image generator paint a picture for the song. */
export function CoverMaker({ song }: { song: MusicSong }) {
  const [idea, setIdea] = useState('');
  const cover = useCover(song);
  return (
    <form className="music-cover-form" aria-label="Cover picture" onSubmit={(event) => { event.preventDefault(); if (!cover.busy && !cover.making) cover.make(idea); }}>
      <label>Cover picture<input value={idea} maxLength={300} placeholder="Painted from the song’s title and style. Add an idea if you like" onChange={(event) => setIdea(event.currentTarget.value)} /></label>
      <div className="music-take-actions">
        {cover.making ? (
          <span className="music-cover-state" role="status"><span className="music-ring" aria-hidden="true" />Painting the cover…<button type="button" className="music-quiet-button" disabled={cover.busy} onClick={cover.stop}>Stop</button></span>
        ) : <button type="submit" className="music-outline" disabled={cover.busy}><PictureIcon />{cover.label}</button>}
        {song.cover_url ? <button type="button" className="music-quiet-button" disabled={cover.busy} onClick={cover.remove}>Remove the cover</button> : null}
      </div>
      {cover.problem ? <Text size="xs" role="alert">{cover.problem}</Text> : null}
    </form>
  );
}
