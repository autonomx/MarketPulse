import { unwrap } from '../../../api/http';
import { api } from './gateway';
import type { components } from './generated';

export type RpgTitleCard = components['schemas']['RpgTitleCard'];
export type RpgTitleFigure = components['schemas']['RpgTitleFigure'];
export type RpgTitleResponse = components['schemas']['RpgTitleResponse'];
export type RpgReadyHero = components['schemas']['RpgReadyHero'];
export type RpgQuickStartPage = components['schemas']['RpgQuickStartPage'];
export type RpgQuickStartRequest = components['schemas']['RpgQuickStartRequest'];
export type RpgTitleCampaigns = components['schemas']['RpgTitleCampaignsResponse'];
export type RpgWorldChoice = components['schemas']['RpgWorldChoice'];
export type RpgOpeningChoice = components['schemas']['RpgOpeningChoice'];
export type RpgOpeningChoices = components['schemas']['RpgOpeningChoicesResponse'];
export type RpgScenePicture = components['schemas']['RpgScenePicture'];
export type RpgScene = components['schemas']['RpgScene'];

/** The opening's calls (opening-screen.md, 2.2, 2.3 and 2.5). None of them plays a turn; only the quick start makes a
 *  campaign, one for each `request_id` however often it is sent. */
export const rpgTitleClient = {
  title: async (campaignId = ''): Promise<RpgTitleResponse> =>
    await unwrap(api.GET('/api/rpg/title', { params: { query: campaignId ? { campaign_id: campaignId } : {} } })),
  recap: async (campaignId: string): Promise<string> =>
    (await unwrap(api.GET('/api/rpg/title/{campaign_id}/recap', { params: { path: { campaign_id: campaignId } } }))).recap,
  quickStart: async (body: RpgQuickStartRequest): Promise<RpgTitleCard> =>
    (await unwrap(api.POST('/api/rpg/quick-start', { body }))).card,
  /** The painting of one of a campaign's scenes: its state, and the picture shown meanwhile. */
  picture: async (campaignId: string, key: string): Promise<RpgScenePicture> =>
    await unwrap(api.GET('/api/rpg/title/{campaign_id}/picture', { params: { path: { campaign_id: campaignId }, query: { key } } })),
  /** Which pieces the world's scenery picks for a place. It asks no model; a new choice shows without a turn. */
  scenery: async (campaignId: string, ground: string, placeId: string): Promise<Readonly<Record<string, string>>> =>
    (await unwrap(api.GET('/api/rpg/title/{campaign_id}/scenery', {
      params: { path: { campaign_id: campaignId }, query: { ground, place_id: placeId } },
    }))).scenery,
  /** Has the scene painted after `guide`, the uploaded drawing of it. While one is on its way, that one is answered. */
  paint: async (campaignId: string, key: string, guide: string): Promise<RpgScenePicture> =>
    await unwrap(api.POST('/api/rpg/title/{campaign_id}/picture', {
      params: { path: { campaign_id: campaignId } }, body: { key, guide_asset_id: guide },
    })),
  /** The drawing again. `waiting_only` gives up only a job that hasn't begun, and keeps an older painting. */
  removePicture: async (campaignId: string, key: string, waitingOnly = false): Promise<RpgScenePicture> =>
    await unwrap(api.DELETE('/api/rpg/title/{campaign_id}/picture', {
      params: { path: { campaign_id: campaignId }, query: { key, waiting_only: waitingOnly } },
    })),
  /** The worlds a campaign can begin in, the starter first. */
  worlds: async (): Promise<RpgWorldChoice[]> => (await unwrap(api.GET('/api/rpg/title/worlds'))).worlds,
  openings: async (worldId: string): Promise<RpgOpeningChoices> =>
    await unwrap(api.GET('/api/rpg/title/worlds/{world_id}/openings', { params: { path: { world_id: worldId } } })),
  /** Puts an opening into the library when it isn't there yet; its scenario's id there. */
  ready: async (worldId: string, openingId: string): Promise<string> => (await unwrap(api.POST('/api/rpg/title/worlds/{world_id}/ready', {
    params: { path: { world_id: worldId } }, body: { scenario_id: openingId },
  }))).scenario_id,
  /** Twelve of the campaigns, newest first: the active ones or the deleted ones. `after` is an answer's `next`. */
  campaigns: async (query: { deleted?: boolean; search?: string; after?: string }): Promise<RpgTitleCampaigns> =>
    await unwrap(api.GET('/api/rpg/title/campaigns', { params: { query } })),
  /** Brings a deleted campaign back as it was. */
  restore: async (sessionId: string): Promise<RpgTitleCard> =>
    (await unwrap(api.POST('/api/rpg/sessions/{session_id}/restore', { params: { path: { session_id: sessionId } } }))).card,
};
