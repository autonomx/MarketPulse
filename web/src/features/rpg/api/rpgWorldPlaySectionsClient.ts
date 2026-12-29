import { jsonInit, rpgRequest, type Refusal } from './rpgRequest';
import { asList } from '../rpgValues';

import type { components } from './generated';

/** How a world plays, in the world editor (RQ-4.1): the author's draft, its readiness and what it may name. */
export type RpgPlaySectionsResponse = components['schemas']['RpgPlaySectionsResponse'];
export type RpgPlaySectionsDraft = components['schemas']['PlaySectionsDraft'];
export type RpgPlaySectionsReferences = components['schemas']['RpgPlaySectionsReferences'];
export type RpgPlaySectionsReadiness = components['schemas']['RpgPlaySectionsReadiness'];

/** An old story World Forge offers (finds-and-old-stories.md, section 10); kept nowhere until the draft is saved. */
export type RpgForgedOldStory = components['schemas']['RpgForgedOldStory'];
export type RpgOldStoryProposal = components['schemas']['RpgOldStoryProposalResponse'];

/** A refused request: its status, its error code and, for a draft of the wrong shape, each error. */
export class RpgPlaySectionsError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly findings: string[],
  ) {
    super(code || `Request failed with status ${status}`);
    this.name = 'RpgPlaySectionsError';
  }
}

function sectionsPath(worldId: string, suffix = ''): string {
  return `/api/rpg/worlds/${encodeURIComponent(worldId)}/play-sections${suffix}`;
}

const refusal: Refusal = (status, body) => {
  let detail: { error?: unknown; findings?: unknown } = {};
  try {
    const parsed = JSON.parse(body) as { detail?: unknown };
    detail = parsed.detail && typeof parsed.detail === 'object' ? parsed.detail : { error: parsed.detail };
  } catch {
    detail = { error: body };
  }
  return new RpgPlaySectionsError(status, typeof detail.error === 'string' ? detail.error : '', asList(detail.findings).map(String));
};

const send = <T>(path: string, init?: RequestInit): Promise<T> => rpgRequest(path, init, refusal);

export const rpgWorldPlaySectionsClient = {
  read(worldId: string): Promise<RpgPlaySectionsResponse> {
    return send(sectionsPath(worldId));
  },

  save(worldId: string, expectedContentHash: string, document: RpgPlaySectionsDraft): Promise<RpgPlaySectionsResponse> {
    return send(sectionsPath(worldId), jsonInit('PUT', { expected_content_hash: expectedContentHash, document }));
  },

  draftFromLore(worldId: string): Promise<{ ok: boolean; world_id: string; document: RpgPlaySectionsDraft }> {
    return send(sectionsPath(worldId, '/draft-from-lore'), { method: 'POST' });
  },

  draftOldStory(worldId: string): Promise<RpgOldStoryProposal> {
    return send(`/api/rpg/worlds/${encodeURIComponent(worldId)}/old-stories/proposal`, { method: 'POST' });
  },

  publish(worldId: string): Promise<RpgPlaySectionsResponse> {
    return send(sectionsPath(worldId, '/publish'), { method: 'POST' });
  },
};
