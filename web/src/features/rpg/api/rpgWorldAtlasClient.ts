/** A world's map atlas from its lore (docs/rpg/design/maps.md, phase 3): read, propose, adopt, discard, preview. */

import { unwrap, unwrapAs } from '../../../api/http';
import type { ApiError } from '../../../api/errors';
import { api } from './gateway';
import type { components } from './generated';
import type { RpgMapDefinitionResponse } from './rpgMapClient';

/** The stored atlas document: the world's art style, its sea, its regions and what each place is. */
export interface RpgWorldAtlasDocument {
  art_style?: string;
  places?: Array<Record<string, unknown>>;
  regions?: Array<{ id: string; position?: string; terrain?: string }>;
  sea?: string;
  source?: string;
}

export interface RpgWorldAtlasProposal {
  /** Null when the last attempt failed; ``error`` then says why. */
  atlas: RpgWorldAtlasDocument | null;
  error?: string;
  /** What the check corrected or dropped from the model's answer. */
  findings: string[];
  /** World Forge has asked the model for the atlas and the answer has not come back yet. */
  pending?: boolean;
  route?: { model?: string; provider?: string };
}

export type RpgWorldAtlasState = components['schemas']['RpgWorldMapAtlasResponse'] & {
  adopted: RpgWorldAtlasDocument | null;
  corrections?: number;
  derived: RpgWorldAtlasDocument;
  proposal: RpgWorldAtlasProposal | null;
};

/** What the world's places are drawn with on the title screen and behind the story. */
export type RpgWorldScenery = components['schemas']['RpgWorldScenery'];

export type RpgWorldAtlasPreviewSource = 'adopted' | 'proposal';

export type RpgWorldInteriorDesignResponse = components['schemas']['RpgWorldInteriorDesignResponse'];

function atlasMessage(error: ApiError): string {
  if (error.status === 503) return 'No model is set up for World Forge, so the maps follow the plan read from the lore.';
  if (error.detail.includes('world_not_published')) return 'Publish the world before drawing its maps.';
  if (error.detail.includes('world_has_no_places')) return 'The world has no places to draw yet.';
  if (error.detail.includes('map_atlas_proposal_missing')) return 'There is no proposal to adopt.';
  if (error.status === 404) return 'This world or map was not found.';
  return `The maps could not be updated (${error.status}).`;
}

function sceneryMessage(error: ApiError): string {
  // The server says these in words of its own: no such world, one that isn't published, no model.
  return [404, 409, 503].includes(error.status) && error.detail ? error.detail : `The scenery could not be chosen (${error.status}).`;
}

const path = (worldId: string) => ({ params: { path: { world_id: worldId } } });

export const rpgWorldAtlasClient = {
  state: async (worldId: string): Promise<RpgWorldAtlasState> => await unwrapAs(
    api.GET('/api/rpg/worlds/{world_id}/map-atlas', path(worldId)), atlasMessage) as RpgWorldAtlasState,
  /** Asks the World Forge's model for the world's atlas; slow (one model call). */
  propose: async (worldId: string): Promise<RpgWorldAtlasState> => await unwrapAs(
    api.POST('/api/rpg/worlds/{world_id}/map-atlas/proposal', path(worldId)), atlasMessage) as RpgWorldAtlasState,
  adopt: async (worldId: string): Promise<RpgWorldAtlasState> => await unwrapAs(
    api.POST('/api/rpg/worlds/{world_id}/map-atlas/adopt', path(worldId)), atlasMessage) as RpgWorldAtlasState,
  discard: async (worldId: string): Promise<RpgWorldAtlasState> => await unwrapAs(
    api.POST('/api/rpg/worlds/{world_id}/map-atlas/discard', path(worldId)), atlasMessage) as RpgWorldAtlasState,
  scenery: async (worldId: string): Promise<RpgWorldScenery> =>
    await unwrapAs(api.GET('/api/rpg/worlds/{world_id}/scenery', path(worldId)), sceneryMessage),
  /** Has the model pick the scenery again; the answer comes back while it chooses. */
  chooseScenery: async (worldId: string): Promise<RpgWorldScenery> =>
    await unwrapAs(api.POST('/api/rpg/worlds/{world_id}/scenery', path(worldId)), sceneryMessage),
  /** A drawn map as the proposal (or the adopted atlas, else the derived plan) would draw it, every place shown. */
  preview: async (worldId: string, mapId: string, which: RpgWorldAtlasPreviewSource): Promise<RpgMapDefinitionResponse> =>
    await unwrapAs(api.GET('/api/rpg/worlds/{world_id}/map-atlas/maps/{map_id}', {
      params: { path: { map_id: mapId, world_id: worldId }, query: { which } },
    }), atlasMessage) as RpgMapDefinitionResponse,
  /**
   * The author has a building's inside designed again, with a note for the designer (Q-16): every campaign of the
   * world that has not redesigned it itself draws the new design once it is ready. Errors keep the server's code.
   */
  redesignInterior: async (worldId: string, mapId: string, which: RpgWorldAtlasPreviewSource, instructions: string):
    Promise<RpgWorldInteriorDesignResponse> => await unwrap(api.POST(
      '/api/rpg/worlds/{world_id}/map-atlas/maps/{map_id}/interior-design/redesign',
      { params: { path: { map_id: mapId, world_id: worldId }, query: { which } }, body: { instructions } })),
  /** The design the author's last redesign of the place replaced comes back. */
  undoInteriorRedesign: async (worldId: string, mapId: string, which: RpgWorldAtlasPreviewSource):
    Promise<RpgWorldInteriorDesignResponse> => await unwrap(api.POST(
      '/api/rpg/worlds/{world_id}/map-atlas/maps/{map_id}/interior-design/undo',
      { params: { path: { map_id: mapId, world_id: worldId }, query: { which } } })),
};
