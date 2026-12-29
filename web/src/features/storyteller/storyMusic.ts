/**
 * The songs under a story read aloud: one for the whole story, and for a page (a scene) its own song or none. They are
 * kept with the story's read settings, so a story without them is stored as before.
 */
import type { StoryProject } from './api/storyClient';

export type StorySongLevel = 'low' | 'medium' | 'high';
export type StorySong = { version_id: string; title: string; audio_url: string; level: StorySongLevel };
/** ``pages`` holds the pages that don't go with the whole story: their own song, or null for none. */
export type StoryMusic = { everywhere: StorySong | null; pages: Record<string, StorySong | null> };

/** How loud a song is before the voice begins; under the voice a quarter of it is left. */
export const SONG_LOUDNESS: Record<StorySongLevel, number> = { low: 0.3, medium: 0.5, high: 0.8 };

function song(value: unknown): StorySong | null {
  const kept = value as Partial<StorySong> | null | undefined;
  // The settings are free text to the server: only a recording of this Omnix is ever played.
  if (typeof kept?.version_id !== 'string' || typeof kept.audio_url !== 'string' || !kept.audio_url.startsWith('/api/assets/')) return null;
  const level = kept.level === 'low' || kept.level === 'high' ? kept.level : 'medium';
  return { version_id: kept.version_id, title: typeof kept.title === 'string' ? kept.title : '', audio_url: kept.audio_url, level };
}

export function storyMusic(readSettings: StoryProject['read_settings'] | null | undefined): StoryMusic {
  const kept = (readSettings?.music ?? {}) as { everywhere?: unknown; pages?: unknown };
  const pages = typeof kept.pages === 'object' && kept.pages ? Object.entries(kept.pages as Record<string, unknown>) : [];
  return { everywhere: song(kept.everywhere), pages: Object.fromEntries(pages.map(([id, value]) => [id, song(value)])) };
}

export const hasSongs = (music: StoryMusic) => Boolean(music.everywhere) || Object.values(music.pages).some(Boolean);

/** What plays under a page. */
export function songUnder(music: StoryMusic, pageId: string): StorySong | null {
  return pageId in music.pages ? music.pages[pageId] : music.everywhere;
}
