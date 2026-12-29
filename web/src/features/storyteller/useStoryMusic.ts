import { useEffect, useMemo, useRef } from 'react';
import { createMusicPlayer, type MusicPlayer } from '../../shared/musicPlayer';
import type { StoryProject } from './api/storyClient';
import { SONG_LOUDNESS, songUnder, storyMusic } from './storyMusic';

/**
 * The song under the page being read aloud: it goes on from page to page, fades into the next page's own, and is
 * lowered as soon as a line is heard. A pause silences it where it is; the end of the reading fades it out.
 */
export function useStoryMusic(project: StoryProject | null, speaking: { pageId: string; line: number | null } | null, paused: boolean): void {
  const player = useRef<MusicPlayer | null>(null);
  const kept = project?.read_settings;
  const music = useMemo(() => storyMusic(kept), [kept]);
  const song = speaking ? songUnder(music, speaking.pageId) : null;
  const id = song?.version_id ?? '';
  const url = song?.audio_url ?? '';
  // After the last song its loudness stays, so that it fades out.
  const loudness = song ? SONG_LOUDNESS[song.level] : undefined;
  const last = useRef(0);
  const voice = (speaking?.line ?? null) !== null;

  useEffect(() => {
    // Reading without a song makes no player at all.
    if (!id && !player.current) return;
    player.current ??= createMusicPlayer({ audio: () => new Audio() });
    last.current = loudness ?? last.current;
    player.current.update({ pieces: id ? [{ id, cue: id, url }] : [], cues: id ? [id] : [], loudness: last.current, voice, away: paused });
  }, [id, loudness, paused, url, voice]);

  useEffect(() => () => {
    player.current?.close();
    player.current = null;
  }, []);
}
