/**
 * The hero's way from one place to the next, for the world rail's map card (docs/rpg/design/maps.md, "A journey"):
 * when a turn takes them out of the place the card shows, the card shows the closest map both places stand on, the hero
 * walking the road there, and then the new place. The turn is over and saved before any of it is drawn; it only shows
 * where they went. Until the new place's maps are known the card keeps the old one, so it never shows the end first.
 */
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useState } from 'react';
import { motionReduced } from '../../design/motion/motionReduced';
import { getRpgMapDefinition, getRpgMapOverlay, type RpgMapChainResponse } from './api/rpgMapClient';
import { rpgTacticalGridClient } from './api/rpgTacticalGridClient';
import { rpgMapDefinitionQueryKey } from './RpgMapHierarchyNav';
import { useDefinitionFollowsOverlay } from './RpgMapSurface';
import { rpgCardMapOverlayQueryKey, useRpgCardMapChain } from './RpgMapThumbnail';
import { rpgTacticalGridQueryKey } from './RpgTacticalGrid';
import type { WalkPoint } from './rpgMapWalk';

/** The hero's local grid where they are; no `mapInstanceId` where the place has none and the card draws its map. */
export interface RpgCardPlace { mapInstanceId: string; playerActorId: string }

interface Journey {
  arrived: boolean;
  from: WalkPoint;
  left: RpgCardPlace;
  leftRevision: number;
  mapId: string;
  to: WalkPoint;
}

interface Known {
  chain: RpgMapChainResponse;
  journey: Journey | null;
  place: RpgCardPlace;
  revision: number;
  sessionId: string;
}

/** How long the hero is seen at the end of the road before the new place is shown. */
const AT_THE_END_MS = 500;
/** A way shorter than this part of the map is not worth showing. */
const SHORTEST_PART = 0.02;

export function useRpgMapJourney({ place, revision, sessionId, skip }: {
  place: RpgCardPlace;
  revision: number;
  sessionId: string;
  /** Nothing is shown on the way: the card shows something else, or the large map is open. */
  skip: boolean;
}) {
  const queryClient = useQueryClient();
  const { chain, query } = useRpgCardMapChain(sessionId, revision);
  const [known, setKnown] = useState<Known | null>(null);
  const fresh = query.isSuccess && !query.isPlaceholderData ? query.data : null;
  const still = skip || motionReduced();
  const before = known?.sessionId === sessionId ? known : null;
  if (fresh && (before?.chain !== fresh || before.place.mapInstanceId !== place.mapInstanceId)) {
    setKnown({ chain: fresh, journey: before && !still ? journeyBetween(before, fresh, place) : null, place, revision, sessionId });
  } else if (still && before?.journey) {
    setKnown({ ...before, journey: null });
  }
  const journey = still ? null : before?.journey ?? null;
  const end = useCallback(() => setKnown((now) => (now?.journey ? { ...now, journey: null } : now)), []);
  const onArrived = useCallback(() => setKnown((now) => (now?.journey && !now.journey.arrived
    ? { ...now, journey: { ...now.journey, arrived: true } } : now)), []);

  const mapId = journey?.mapId ?? '';
  const asked = { enabled: Boolean(sessionId && mapId), retry: false };
  const definitionQuery = useQuery({
    ...asked, queryKey: rpgMapDefinitionQueryKey(sessionId, mapId), queryFn: () => getRpgMapDefinition(mapId, undefined, sessionId),
  });
  const overlayQuery = useQuery({
    ...asked, queryKey: rpgCardMapOverlayQueryKey(sessionId, mapId, before?.revision ?? revision), queryFn: () => getRpgMapOverlay(sessionId, mapId),
  });
  useDefinitionFollowsOverlay(definitionQuery, overlayQuery.data?.overlay?.definition_revision);
  const definition = definitionQuery.data?.definition;
  const overlay = overlayQuery.data?.overlay;
  const ready = Boolean(journey && definition && overlay && definition.definition_revision === overlay.definition_revision);
  const worthIt = !ready || (overlay!.markers.some((marker) => marker.kind === 'player')
    && Math.hypot(journey!.to[0] - journey!.from[0], journey!.to[1] - journey!.from[1])
      >= Math.max(definition!.bounds.width, definition!.bounds.height) * SHORTEST_PART);
  const failed = definitionQuery.isError || overlayQuery.isError;
  const over = Boolean(journey) && (failed || !worthIt);
  const arrived = Boolean(journey?.arrived);
  useEffect(() => {
    if (over) end();
    if (over || !arrived) return undefined;
    const timer = setTimeout(end, AT_THE_END_MS);
    return () => clearTimeout(timer);
  }, [arrived, end, over]);

  // What the new place is drawn from is asked for while the hero is still on the road.
  const { mapInstanceId, playerActorId } = place;
  const nextMapId = chain.at(-1) ?? '';
  const nextRevision = before?.revision ?? revision;
  useEffect(() => {
    if (!mapId) return;
    if (!mapInstanceId) {
      void queryClient.prefetchQuery({ queryKey: rpgMapDefinitionQueryKey(sessionId, nextMapId), queryFn: () => getRpgMapDefinition(nextMapId, undefined, sessionId) });
      void queryClient.prefetchQuery({ queryKey: rpgCardMapOverlayQueryKey(sessionId, nextMapId, nextRevision), queryFn: () => getRpgMapOverlay(sessionId, nextMapId) });
      return;
    }
    void queryClient.prefetchQuery({
      queryKey: rpgTacticalGridQueryKey(mapInstanceId, playerActorId),
      queryFn: () => rpgTacticalGridClient.observe(mapInstanceId, playerActorId),
    });
  }, [mapId, mapInstanceId, nextMapId, nextRevision, playerActorId, queryClient, sessionId]);

  if (journey && !over) {
    return ready ? { chain, journey: { from: journey.from, mapId, onArrived }, leaving: false, place, revision: before!.revision }
      : { chain, journey: null, leaving: true, place: journey.left, revision: journey.leftRevision };
  }
  // The turn is played and where the hero is now is still being asked: the place they were in stays.
  if (!still && !fresh && before && query.isFetching) {
    return { chain, journey: null, leaving: before.place.mapInstanceId !== mapInstanceId, place: before.place, revision: before.revision };
  }
  return { chain, journey: null, leaving: false, place, revision };
}

/** What the card shows of a place: its grid, else its map. */
const shownOf = (place: RpgCardPlace, chain: RpgMapChainResponse): string => place.mapInstanceId || (chain.chain.at(-1) ?? '');

/** The deepest map the hero stood on before the turn and stands on after it, at another spot; null when they went nowhere. */
function journeyBetween(before: Known, chain: RpgMapChainResponse, place: RpgCardPlace): Journey | null {
  if (!(chain.turn > before.chain.turn) || shownOf(before.place, before.chain) === shownOf(place, chain)) return null;
  const stood = new Map((before.chain.points ?? []).map((point) => [point.map_id, point]));
  const shared = (chain.points ?? []).filter((point) => stood.has(point.map_id)).at(-1);
  const from = shared && stood.get(shared.map_id);
  if (!shared || !from || (from.x === shared.x && from.y === shared.y)) return null;
  return {
    arrived: false, from: [from.x, from.y], left: before.place, leftRevision: before.revision, mapId: shared.map_id, to: [shared.x, shared.y],
  };
}
