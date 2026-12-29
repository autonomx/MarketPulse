import { useState } from 'react';
import { LibraryCredits, SongPicker, useMusicLibraryIsHere } from '../music';
import type { StoryProject } from './api/storyClient';
import { type StoryMusic, type StorySong, type StorySongLevel, hasSongs, storyMusic } from './storyMusic';
import { pageText, visiblePages } from './storyProjectModel';

function Song({ label, song, onChange }: { label: string; song: StorySong | null; onChange: (song: StorySong | null) => void }) {
  return (
    <>
      <SongPicker label={label} title={song ? song.title || 'A song' : ''}
        onPick={(picked) => onChange(picked && { version_id: picked.versionId, title: picked.title, audio_url: picked.audioUrl, level: song?.level ?? 'medium' })} />
      {song ? (
        <select aria-label={`How loud: ${label}`} value={song.level} onChange={(event) => onChange({ ...song, level: event.currentTarget.value as StorySongLevel })}>
          <option value="low">Quiet</option><option value="medium">Medium</option><option value="high">Loud</option>
        </select>
      ) : null}
    </>
  );
}

/** The makers' links where a story with songs is read aloud. */
export function StorySongCredits({ project }: { project: StoryProject | null }) {
  return hasSongs(storyMusic(project?.read_settings)) ? <LibraryCredits /> : null;
}

/** Songs of the music library under the story while it is read aloud: one for all of it, and for a page its own. */
export function StoryMusicPanel({ project, onChange }: {
  project: StoryProject;
  onChange: (readSettings: Record<string, unknown>) => void;
}) {
  const library = useMusicLibraryIsHere();
  // Pages that are to have a song of their own and don't have one yet.
  const [choosing, setChoosing] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const music = storyMusic(project.read_settings);
  if (!library && !hasSongs(music)) return null;
  const save = (next: StoryMusic) => onChange({ ...(project.read_settings ?? {}), music: next });
  const change = (id: string, song: StorySong | null | undefined) => {
    const pages = { ...music.pages };
    if (song === undefined) delete pages[id]; else pages[id] = song;
    setChoosing(choosing.filter((other) => other !== id));
    save({ ...music, pages });
  };
  return (
    <section className="storyteller-cast-panel" aria-label="Background music">
      <div className="storyteller-cast-heading">
        <div><p className="eyebrow">Background music</p><h3>Songs under the reading</h3></div>
      </div>
      <p className="storyteller-voice-intro">A song from your music library plays while the story is read aloud, and is lowered under the voice.</p>
      <LibraryCredits />
      <div className="storyteller-voice-cast-table">
        <article className="storyteller-voice-row">
          <Song label="The whole story" song={music.everywhere} onChange={(everywhere) => save({ ...music, everywhere })} />
        </article>
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Hide the pages' : 'Choose for single pages'}</button>
        {open ? visiblePages(project).map((page, index) => {
          const name = `Page ${index + 1}`;
          const own = music.pages[page.id];
          const state = own || choosing.includes(page.id) ? 'own' : own === null ? 'none' : 'story';
          return (
            <article className="storyteller-voice-row" key={page.id}>
              <div className="storyteller-voice-row-head"><strong>{name}</strong></div>
              <p className="storyteller-voice-note">{pageText(page).slice(0, 80)}</p>
              <select aria-label={`Music for page ${index + 1}`} value={state} onChange={(event) => {
                const wanted = event.currentTarget.value;
                if (wanted === 'own') setChoosing([...choosing, page.id]);
                else change(page.id, wanted === 'none' ? null : undefined);
              }}>
                <option value="story">Like the whole story</option><option value="own">Its own song</option><option value="none">No music</option>
              </select>
              {state === 'own' ? <Song label={name} song={own ?? null} onChange={(song) => change(page.id, song ?? undefined)} /> : null}
            </article>
          );
        }) : null}
      </div>
    </section>
  );
}
