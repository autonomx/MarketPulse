/** The game's music (docs/rpg/design/music.md): a campaign's pieces, the songs made of its hero's deeds, and World Forge's *Music*. The Music Studio's library
 *  is read through the RPG's own route. None of these plays a turn. */
import { unwrap, unwrapAs } from '../../../api/http';
import type { ApiError } from '../../../api/errors';
import { api } from './gateway';
import type { components } from './generated';

export type RpgCampaignMusic = components['schemas']['RpgCampaignMusic'];
export type RpgMusicPiece = components['schemas']['RpgMusicPiece'];
export type RpgMusicTake = components['schemas']['RpgMusicTake'];
export type RpgMusicCue = components['schemas']['RpgMusicCue'];
export type RpgWorldMusic = components['schemas']['RpgWorldMusic'];
export type RpgLibrarySong = components['schemas']['RpgLibrarySong'];
export type RpgSong = components['schemas']['RpgSong'];
export type RpgSongs = components['schemas']['RpgSongs'];
export type RpgCueName = components['schemas']['RpgMusicChoice']['cue'];

/** The server says why in words of its own, beside a code. */
function musicMessage(error: ApiError): string {
  try {
    const message = (JSON.parse(error.detail) as { message?: unknown }).message;
    if (typeof message === 'string' && message) return message;
  } catch {
    // not one of the music routes' answers
  }
  return `The music could not be changed (${error.status}).`;
}

/** Where a campaign's pieces are kept in the page's cache. */
export const campaignMusicKey = (campaignId: string) => ['feature', 'rpg', 'campaign-music', campaignId];

const path = (worldId: string) => ({ params: { path: { world_id: worldId } } });

const ofCampaign = (campaignId: string) => ({ params: { path: { campaign_id: campaignId } } });
const ofSong = (campaignId: string, songId: string) => ({ params: { path: { campaign_id: campaignId, song_id: songId } } });

export const rpgMusicClient = {
  /** What a campaign plays; none for a world without music. */
  campaign: async (campaignId: string): Promise<RpgCampaignMusic> =>
    await unwrap(api.GET('/api/rpg/title/{campaign_id}/music', { params: { path: { campaign_id: campaignId } } })),
  world: async (worldId: string): Promise<RpgWorldMusic> =>
    await unwrapAs(api.GET('/api/rpg/worlds/{world_id}/music', path(worldId)), musicMessage),
  library: async (search: string): Promise<RpgLibrarySong[]> =>
    (await unwrapAs(api.GET('/api/rpg/music/library', { params: { query: { search } } }), musicMessage)).songs,
  addSong: async (worldId: string, cue: RpgCueName, versionId: string): Promise<RpgWorldMusic> =>
    await unwrapAs(api.POST('/api/rpg/worlds/{world_id}/music/pieces', { ...path(worldId), body: { cue, version_id: versionId, take: 0 } }), musicMessage),
  useTake: async (worldId: string, cue: RpgCueName, take: number): Promise<RpgWorldMusic> =>
    await unwrapAs(api.POST('/api/rpg/worlds/{world_id}/music/pieces', { ...path(worldId), body: { cue, version_id: '', take } }), musicMessage),
  remove: async (worldId: string, pieceId: string): Promise<RpgWorldMusic> =>
    await unwrapAs(api.DELETE('/api/rpg/worlds/{world_id}/music/pieces/{piece_id}', {
      params: { path: { world_id: worldId, piece_id: pieceId } },
    }), musicMessage),
  /** Has two takes made; the same ``formKey`` again asks for nothing more. */
  make: async (worldId: string, cue: RpgCueName, words: string, formKey: string): Promise<RpgWorldMusic> =>
    await unwrapAs(api.POST('/api/rpg/worlds/{world_id}/music/make', { ...path(worldId), body: { cue, words, form_key: formKey } }), musicMessage),
  makeNow: async (worldId: string, cue: RpgCueName): Promise<RpgWorldMusic> =>
    await unwrapAs(api.POST('/api/rpg/worlds/{world_id}/music/make/{cue}/now', { params: { path: { world_id: worldId, cue } } }), musicMessage),
  putAway: async (worldId: string, cue: RpgCueName): Promise<RpgWorldMusic> =>
    await unwrapAs(api.DELETE('/api/rpg/worlds/{world_id}/music/make/{cue}', { params: { path: { world_id: worldId, cue } } }), musicMessage),
  songs: async (campaignId: string): Promise<RpgSongs> =>
    await unwrapAs(api.GET('/api/rpg/sessions/{campaign_id}/songs', ofCampaign(campaignId)), musicMessage),
  makeSong: async (campaignId: string, deed: string, formKey: string): Promise<RpgSongs> =>
    await unwrapAs(api.POST('/api/rpg/sessions/{campaign_id}/songs', { ...ofCampaign(campaignId), body: { deed, form_key: formKey } }), musicMessage),
  songAgain: async (campaignId: string, songId: string): Promise<RpgSongs> =>
    await unwrapAs(api.POST('/api/rpg/sessions/{campaign_id}/songs/{song_id}/again', ofSong(campaignId, songId)), musicMessage),
  songNow: async (campaignId: string, songId: string): Promise<RpgSongs> =>
    await unwrapAs(api.POST('/api/rpg/sessions/{campaign_id}/songs/{song_id}/now', ofSong(campaignId, songId)), musicMessage),
  removeSong: async (campaignId: string, songId: string): Promise<RpgSongs> =>
    await unwrapAs(api.DELETE('/api/rpg/sessions/{campaign_id}/songs/{song_id}', ofSong(campaignId, songId)), musicMessage),
};
