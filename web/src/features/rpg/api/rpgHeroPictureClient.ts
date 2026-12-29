import { unwrap } from '../../../api/http';
import { uploadBinary } from '../../../api/transport';
import { api } from './gateway';
import type { components } from './generated';

export type RpgHeroPicture = components['schemas']['RpgHeroPictureResponse'];

const path = (sessionId: string) => ({ params: { path: { session_id: sessionId } } });

/** The picture a player chooses for their hero (looks.md, "A picture of the player's own"). No call is a turn. */
export const rpgHeroPictureClient = {
  picture: async (sessionId: string): Promise<RpgHeroPicture> =>
    await unwrap(api.GET('/api/rpg/sessions/{session_id}/hero-picture', path(sessionId))),
  /** Another drawing than the one drawn now, or the first one again. */
  draw: async (sessionId: string, first: boolean): Promise<RpgHeroPicture> =>
    await unwrap(api.POST('/api/rpg/sessions/{session_id}/hero-picture/drawing', { ...path(sessionId), body: { first } })),
  /** Has the hero painted as they are drawn now. While one is on its way, that one is answered. */
  paint: async (sessionId: string): Promise<RpgHeroPicture> =>
    await unwrap(api.POST('/api/rpg/sessions/{session_id}/hero-picture/painting', path(sessionId))),
  /** The drawing, the picture there is, or "" for what the world shows. */
  show: async (sessionId: string, show: RpgHeroPicture['shown']): Promise<RpgHeroPicture> =>
    await unwrap(api.PUT('/api/rpg/sessions/{session_id}/hero-picture', { ...path(sessionId), body: { show, asset_id: '' } })),
  /** A picture of the player's own: uploaded, then shown. */
  upload: async (sessionId: string, file: File): Promise<RpgHeroPicture> => {
    const uploaded = await uploadBinary<{ asset: { id: string } }>('/api/image-generation/references', file, {
      contentType: file.type, query: { filename: file.name || 'hero' },
    });
    return await unwrap(api.PUT('/api/rpg/sessions/{session_id}/hero-picture', {
      ...path(sessionId), body: { show: 'picture', asset_id: uploaded.asset.id },
    }));
  },
};
