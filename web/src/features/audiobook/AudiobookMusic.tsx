import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { LibraryCredits, SongPicker, useMusicLibraryIsHere } from '../music';
import { audiobookApi, type BookMusic, type ChapterSong } from './audiobookApi';
import type { ProjectDetail } from './audiobookTypes';

const nothing: BookMusic = { everywhere: null, chapters: {} };

function Song({ label, song, disabled, onChange }: { label: string; song: ChapterSong | null; disabled: boolean; onChange: (song: ChapterSong | null) => void }) {
  return (
    <div className="audiobook-song">
      <SongPicker label={label} title={song ? song.title || 'A song' : ''} disabled={disabled}
        onPick={(picked) => onChange(picked && { version_id: picked.versionId, title: picked.title, level: song?.level ?? 'medium' })} />
      {song ? <label>How loud
        <select aria-label={`How loud: ${label}`} value={song.level} disabled={disabled} onChange={(event) => onChange({ ...song, level: event.currentTarget.value as ChapterSong['level'] })}>
          <option value="low">Quiet</option><option value="medium">Medium</option><option value="high">Loud</option>
        </select>
      </label> : null}
    </div>
  );
}

/** Songs of the music library under the book's chapters; they are laid when the book is exported. */
export function AudiobookMusic({ project }: { project: ProjectDetail }) {
  const queryClient = useQueryClient();
  const library = useMusicLibraryIsHere();
  // Chapters that are to have a song of their own and don't have one yet.
  const [choosing, setChoosing] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const save = useMutation({
    mutationFn: (music: BookMusic) => audiobookApi.saveMusic(project.id, music),
    onSuccess: (kept) => {
      queryClient.setQueryData<ProjectDetail>(['audiobook', 'project', project.id], (now) => now && { ...now, music: kept });
      return queryClient.invalidateQueries({ queryKey: ['audiobook', 'project', project.id] });
    },
  });
  const music = project.music ?? nothing;
  const used = Boolean(music.everywhere || Object.values(music.chapters).some(Boolean));
  if (!library && !used) return null;
  const change = (id: string, song: ChapterSong | null | undefined) => {
    const chapters = { ...music.chapters };
    if (song === undefined) delete chapters[id]; else chapters[id] = song;
    setChoosing(choosing.filter((other) => other !== id));
    save.mutate({ ...music, chapters });
  };
  return (
    <section className="audiobook-music" aria-label="Background music">
      <h3>Background music</h3>
      <p>A song from your music library plays quietly under the voices, and is lowered while somebody speaks. It is added when you export; the rendered chapters stay as they are.</p>
      <LibraryCredits />
      <Song label="The whole book" song={music.everywhere} disabled={save.isPending} onChange={(everywhere) => save.mutate({ ...music, everywhere })} />
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Hide the chapters' : 'Choose for single chapters'}</button>
      {open ? <ul>
        {project.chapters.map((chapter) => {
          const own = music.chapters[chapter.id];
          const state = own || choosing.includes(chapter.id) ? 'own' : own === null ? 'none' : 'book';
          return (
            <li key={chapter.id}>
              <label>{chapter.title}
                <select aria-label={`Music for ${chapter.title}`} value={state} disabled={save.isPending} onChange={(event) => {
                  const wanted = event.currentTarget.value;
                  if (wanted === 'own') setChoosing([...choosing, chapter.id]);
                  else change(chapter.id, wanted === 'none' ? null : undefined);
                }}>
                  <option value="book">Like the whole book</option><option value="own">Its own song</option><option value="none">No music</option>
                </select>
              </label>
              {state === 'own' ? <Song label={chapter.title} song={own ?? null} disabled={save.isPending} onChange={(song) => change(chapter.id, song ?? undefined)} /> : null}
            </li>
          );
        })}
      </ul> : null}
      {save.error ? <p role="alert">{save.error.message}</p> : null}
    </section>
  );
}
