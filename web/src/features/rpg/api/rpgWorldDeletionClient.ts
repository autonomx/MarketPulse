import { jsonInit, refusalDetail, refusalMessage, rpgRequest, type Refusal } from './rpgRequest';
import type { components } from './generated';
export type RpgWorldDeletionBlocker = components['schemas']['RpgWorldDeletionBlocker'];

export type RpgWorldDeletionEligibility = components['schemas']['RpgWorldDeletionEligibility'];

type RpgWorldDeletionEligibilityResponse = components['schemas']['RpgWorldDeletionEligibilityResponse'];

export type RpgWorldDeletionResponse = components['schemas']['RpgWorldDeletionResponse'];

/** A world that can't go says why by a code. */
const refusal: Refusal = (status, body) => {
  const detail = refusalDetail(body);
  const coded = detail && typeof detail === 'object' && 'error' in detail;
  return new Error(refusalMessage(status, coded ? String(detail.error) : detail));
};

const send = <T>(path: string, init?: RequestInit): Promise<T> => rpgRequest(path, init, refusal);

export const rpgWorldDeletionClient = {
  eligibility(worldId: string): Promise<RpgWorldDeletionEligibilityResponse> {
    return send(`/api/rpg/worlds/${encodeURIComponent(worldId)}/deletion-eligibility`);
  },

  delete(worldId: string, confirmationTitle: string): Promise<RpgWorldDeletionResponse> {
    return send(`/api/rpg/worlds/${encodeURIComponent(worldId)}`, jsonInit('DELETE', {
      confirmation_title: confirmationTitle,
      acknowledge_permanent: true,
    }));
  },
};
