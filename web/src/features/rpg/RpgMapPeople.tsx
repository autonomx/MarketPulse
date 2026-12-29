import { useMemo, type CSSProperties } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from './api/gateway';
import type { components } from './api/generated';
import type { RpgMapBounds, RpgMapMarker } from './api/rpgMapClient';
import { mapTooltipClass, projectMapObjectToPercent } from './RpgMapObjectInteractions';
import type { RpgMapViewportState } from './rpgMapViewport';

type LoreDossier = components['schemas']['RpgLoreDossier'];
type LoreResponse = components['schemas']['RpgCampaignLoreResponse'];

/** What the player knows of a person on the map: their lore dossier's observable fields, never a secret. */
export interface RpgMapPersonInfo {
  role: string;
  summary: string;
}

const PERSON_MARKER = 'marker:npc:';

/** The person a map marker stands for (the overlay names them ``marker:npc:<npc id>``); '' for any other marker. */
export function markerPersonId(marker: Pick<RpgMapMarker, 'id' | 'kind'>): string {
  return marker.kind === 'npc' && marker.id.startsWith(PERSON_MARKER) ? marker.id.slice(PERSON_MARKER.length) : '';
}

/** A tooltip is a glance: the dossier's text up to about this many characters; the Lore panel has the rest. */
export const PERSON_SUMMARY_MAX = 180;

export function personInfoFromDossier(dossier: LoreDossier): RpgMapPersonInfo {
  // Who they are stays in the card's closed "What they're like" (real-people.md, 5): never in a glance.
  const summary = [dossier.description || dossier.appearance]
    .map((part) => String(part ?? '').trim())
    .filter(Boolean)
    .join(' ');
  return { role: String(dossier.role ?? '').trim(), summary: glance(summary) };
}

/** ``text`` whole when short, else cut at the last word before ``PERSON_SUMMARY_MAX`` with an ellipsis. */
function glance(text: string): string {
  if (text.length <= PERSON_SUMMARY_MAX) return text;
  const cut = text.slice(0, PERSON_SUMMARY_MAX);
  const end = cut.lastIndexOf(' ');
  return `${(end > PERSON_SUMMARY_MAX / 2 ? cut.slice(0, end) : cut).replace(/[\s,;:.]+$/, '')}…`;
}

/**
 * The people of the campaign's lore the player knows, by id: the Lore panel's character dossiers (the lore route
 * leaves out anyone the player has not learned of and every secret field).
 */
export function useMapPeople(sessionId: string): ReadonlyMap<string, RpgMapPersonInfo> {
  const query = useQuery({
    queryKey: ['feature', 'rpg', 'map-people', sessionId],
    queryFn: async () => {
      const { data, response } = await api.GET('/api/rpg/sessions/{session_id}/lore', {
        params: { path: { session_id: sessionId } },
      });
      if (!response.ok) throw new Error(`Lore request failed (${response.status})`);
      return data as LoreResponse;
    },
    enabled: Boolean(sessionId),
    retry: false,
    staleTime: 30_000,
  });
  return useMemo(
    () => new Map((query.data?.dossiers?.characters ?? []).map((dossier) => [dossier.id, personInfoFromDossier(dossier)])),
    [query.data],
  );
}

const MARKER_KINDS: Record<string, string> = {
  damaged: 'Not whole',
  danger: 'Danger',
  event: 'Something happening',
  npc: 'Person',
  player: 'You',
  quest: 'Quest',
  resource: 'Resource',
  shut: 'Closed to you',
};

/** A marker's tooltip, as a place's: who or what it is, and what the player knows of them. */
export function RpgMapMarkerTooltip({ bounds, marker, person, viewport }: {
  bounds: RpgMapBounds;
  marker: RpgMapMarker | null;
  person?: RpgMapPersonInfo;
  viewport: RpgMapViewportState;
}) {
  if (!marker) return null;
  const position = projectMapObjectToPercent(bounds, marker, viewport);
  const kind = MARKER_KINDS[marker.kind] ?? marker.kind.replaceAll('_', ' ');
  const detail = person?.summary
    || (marker.kind === 'npc' ? 'You have not learned much about them yet.' : marker.kind === 'player' ? 'Where you stand.' : '');
  return (
    <div
      className={mapTooltipClass(position.top)}
      id={rpgMapMarkerTooltipId(marker.id)}
      role="tooltip"
      style={{ '--rpg-map-tooltip-left': `${position.left}%`, '--rpg-map-tooltip-top': `${position.top}%` } as CSSProperties}
    >
      <strong>{marker.label || kind}</strong>
      {detail ? <span>{detail}</span> : null}
      <small>{person?.role || kind}</small>
    </div>
  );
}

export function rpgMapMarkerTooltipId(markerId: string): string {
  return `rpg-map-marker-tooltip-${markerId.replace(/[^a-zA-Z0-9_-]/g, '-')}`;
}
