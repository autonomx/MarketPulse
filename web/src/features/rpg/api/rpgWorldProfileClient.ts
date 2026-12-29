import { jsonInit, rpgRequest } from './rpgRequest';
import type { components } from './generated';
export type RpgWorldProfilePresentation = components['schemas']['RpgWorldProfilePresentation'];

export type RpgWorldProfileTargetRange = components['schemas']['RpgWorldProfileTargetRange'];

export type RpgWorldProfileDomain = components['schemas']['RpgWorldProfileDomain'];

export type RpgWorldGenreProfile = components['schemas']['RpgWorldGenreProfile'];

export type RpgWorldProfileReview = components['schemas']['RpgWorldProfileReview'];

type RpgWorldProfileResponse = components['schemas']['RpgWorldProfileResponse'];

function profilePath(worldId: string): string {
  return `/api/rpg/worlds/${encodeURIComponent(worldId)}/genre-profile`;
}

export const rpgWorldProfileClient = {
  read(worldId: string): Promise<RpgWorldProfileResponse> {
    return rpgRequest(profilePath(worldId));
  },

  update(
    worldId: string,
    expectedProfileRevision: number,
    profile: RpgWorldGenreProfile,
  ): Promise<RpgWorldProfileResponse> {
    return rpgRequest(profilePath(worldId), jsonInit('PATCH', {
      expected_profile_revision: expectedProfileRevision,
      profile,
    }));
  },

  approve(
    worldId: string,
    expectedProfileRevision: number,
  ): Promise<RpgWorldProfileResponse> {
    return rpgRequest(`${profilePath(worldId)}/approve`, jsonInit('POST', {
      expected_profile_revision: expectedProfileRevision,
    }));
  },

  retry(worldId: string): Promise<RpgWorldProfileResponse> {
    return rpgRequest(`${profilePath(worldId)}/retry`, { method: 'POST' });
  },
};
