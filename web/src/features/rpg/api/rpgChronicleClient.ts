import { unwrap } from '../../../api/http';
import { api } from './gateway';
import type { components } from './generated';

/** The journal's *Chronicle* (docs/rpg/design/living-world.md, section 5): what the hero knows of what happened. */
export type RpgChronicleResponse = components['schemas']['RpgChronicleResponse'];
export type RpgChronicleSeason = components['schemas']['RpgChronicleSeason'];

export const rpgChronicleClient = {
  async chronicle(sessionId: string): Promise<RpgChronicleResponse> {
    return await unwrap(api.GET('/api/rpg/sessions/{session_id}/chronicle', {
      params: { path: { session_id: sessionId } },
    })) as RpgChronicleResponse;
  },
};
