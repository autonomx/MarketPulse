import { ApiError } from '../../../api/errors';
import { unwrap } from '../../../api/http';
import { api } from './gateway';
import type { components } from './generated';
import type { RpgMapOverlay } from './rpgMapClient';

export type RpgMapActionRequest = components['schemas']['RpgMapActionRequestBody'];

export type RpgMapActionResponse = components['schemas']['RpgMapActionResponse'] & { overlay: RpgMapOverlay };

/** A way to a place picked on the map (travel-modes.md, section 11): its card's label and the means it sends. */
export type RpgTravelMeansChoice = components['schemas']['RpgTravelMeansChoice'];

/** How the hero may go to ``locationId``: on foot, by each own ride, by each line that stops there. */
export async function getTravelMeans(sessionId: string, locationId: string): Promise<RpgTravelMeansChoice[]> {
  const response = await unwrap(api.GET('/api/rpg/sessions/{session_id}/travel-means/{location_id}', {
    params: { path: { session_id: sessionId, location_id: locationId } },
  }));
  return response.means;
}

/** What the travel action sends for a chosen means: only what the choice names. */
export function meansFields(choice: RpgTravelMeansChoice | undefined): Partial<RpgMapActionRequest> {
  if (!choice) return {};
  const fields: Partial<RpgMapActionRequest> = {};
  if (choice.means) fields.means = choice.means;
  if (choice.ride_id) fields.ride_id = choice.ride_id;
  if (choice.ride_act) fields.ride_act = choice.ride_act;
  if (choice.line_id) fields.line_id = choice.line_id;
  if (choice.trip_act) fields.trip_act = choice.trip_act;
  return fields;
}

/** What a journey refused first (needs.md) carries: why, and what to buy here for it, with the turn it was offered at. */
export interface RpgSuppliesQuestion {
  detail: string;
  shortfall?: { ration?: number; waterskin?: number; copper?: number };
  offeredTurn?: number;
}

/** The question a map journey was refused with (409 ``travel_supplies_confirm``), or null for any other failure. */
export function suppliesQuestion(error: unknown): RpgSuppliesQuestion | null {
  if (!(error instanceof ApiError) || error.status !== 409) return null;
  try {
    const parsed = JSON.parse(error.body) as { detail?: Record<string, unknown> };
    const detail = parsed.detail;
    if (!detail || detail.error !== 'travel_supplies_confirm') return null;
    const shortfall = detail.shortfall && typeof detail.shortfall === 'object'
      ? detail.shortfall as RpgSuppliesQuestion['shortfall'] : undefined;
    return {
      detail: typeof detail.detail === 'string' ? detail.detail : 'Your supplies will not see you through.',
      ...(shortfall ? { shortfall } : {}),
      ...(typeof detail.offered_turn === 'number' ? { offeredTurn: detail.offered_turn } : {}),
    };
  } catch {
    return null;
  }
}

/** Stocking up for the road to ``locationId`` at the provisions stall here: one turn, played as the card it is. */
export async function stockUpForJourney(sessionId: string, locationId: string, offeredTurn?: number): Promise<void> {
  await unwrap(api.POST('/api/rpg/sessions/{session_id}/turn', {
    params: { path: { session_id: sessionId } },
    body: {
      command: 'Buy what the road needs',
      card: { family: 'buy', for_journey: locationId, ...(offeredTurn !== undefined ? { offered_turn: offeredTurn } : {}) },
    },
  }));
}

export async function applyRpgMapAction(
  sessionId: string,
  mapId: string,
  request: RpgMapActionRequest,
): Promise<RpgMapActionResponse> {
  return await unwrap(api.POST('/api/rpg/sessions/{session_id}/maps/{map_id}/map-actions', {
    params: { path: { session_id: sessionId, map_id: mapId } },
    body: request,
  })) as RpgMapActionResponse;
}
