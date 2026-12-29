import { useMemo, useRef, useState, type ReactNode } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  getRpgMapChain,
  getRpgMapDefinition,
  getRpgMapOverlay,
  type RpgMapDefinition,
  type RpgMapOverlay,
} from './api/rpgMapClient';
import { MapArtLayer, mapArtPackOf, useKnownOnMap, type MapArtPackId } from './mapArt/MapArtLayer';
import { RpgGridMinimap } from './RpgGridMinimap';
import { RpgMapEnvironmentLayer } from './RpgMapEnvironment';
import { rpgMapDefinitionQueryKey } from './RpgMapHierarchyNav';
import { useDefinitionFollowsOverlay } from './RpgMapSurface';
import { RpgMapWalker } from './RpgMapWalker';
import { mapDoor, useComingsAndGoings } from './rpgMapComings';
import { markerPersonId } from './RpgMapPeople';
import { JOURNEY_PACE, mapWalkGround, type WalkPoint } from './rpgMapWalk';
import './RpgMapThumbnail.css';

interface RpgMapThumbnailProps {
  /** What shows when the campaign has no drawn map here (a campaign without drawn maps, or one still loading). */
  fallback: ReactNode;
  /** Where the hero is, by name: the map's name. */
  place: string;
  /** Changes whenever the campaign does (a turn, a move): the map is asked for again. */
  revision: string | number;
  sessionId: string;
  /** How many levels above where the hero stands to draw: 0, their own map; 1, the map around it (a room's district). */
  levelsUp?: number;
  /** The hero on their way (``useRpgMapJourney``): this map, with them walking from there to where they are now. */
  journey?: RpgMapThumbnailJourney | null;
}

interface RpgMapThumbnailJourney { from: WalkPoint; mapId: string; onArrived: () => void }

export const rpgCardMapOverlayQueryKey = (sessionId: string, mapId: string, revision: string | number) => ['feature', 'rpg', 'map-overlay', sessionId, mapId, 'card', revision];

/** The maps from the world down to where the hero stands (``/map-chain``), as the rail's card asks for them. */
export function useRpgCardMapChain(sessionId: string, revision: string | number) {
  // The last chain stays while the next is asked for: a move never flashes the empty card.
  const chainQuery = useQuery({
    queryKey: ['feature', 'rpg', 'map-chain', sessionId, 'card', revision],
    queryFn: () => getRpgMapChain(sessionId),
    enabled: Boolean(sessionId),
    placeholderData: keepPreviousData,
    retry: false,
  });
  const chain = chainQuery.data?.chain;
  return { chain: Array.isArray(chain) ? chain : [], query: chainQuery };
}

/**
 * The map of where the hero stands, small: the deepest map the interactive map opens at (world › region › town ›
 * room, docs/rpg/design/maps.md), or the one ``levelsUp`` above it, drawn in the world's style, with the hero's
 * marker. It zooms and pans as the room's grid does (``RpgGridMinimap``). Looking at it changes nothing.
 */
export function RpgMapThumbnail(props: RpgMapThumbnailProps) {
  // One card per campaign and level: the last map kept below is never another campaign's, nor another level's.
  return <CampaignThumbnail key={`${props.sessionId}|${props.levelsUp ?? 0}|${props.journey?.mapId ?? ''}`} {...props} />;
}

function CampaignThumbnail({ fallback, journey, levelsUp = 0, place, revision, sessionId }: RpgMapThumbnailProps) {
  const { chain, query: chainQuery } = useRpgCardMapChain(sessionId, revision);
  const mapId = journey?.mapId ?? chain.at(-1 - levelsUp) ?? '';
  const definitionQuery = useQuery({
    queryKey: rpgMapDefinitionQueryKey(sessionId, mapId),
    queryFn: () => getRpgMapDefinition(mapId, undefined, sessionId),
    enabled: Boolean(sessionId && mapId),
    retry: false,
  });
  const overlayQuery = useQuery({
    queryKey: rpgCardMapOverlayQueryKey(sessionId, mapId, revision),
    queryFn: () => getRpgMapOverlay(sessionId, mapId),
    enabled: Boolean(sessionId && mapId),
    placeholderData: keepPreviousData,
    retry: false,
  });
  useDefinitionFollowsOverlay(definitionQuery, overlayQuery.data?.overlay?.definition_revision);
  // A map and its overlay are drawn together only when they are the same map: while the next is asked for, the
  // last pair stays (never one map's art with another's marker).
  const shown = useRef<{ definition: RpgMapDefinition; overlay: RpgMapOverlay; pack: MapArtPackId } | null>(null);
  const definition = definitionQuery.data?.definition ?? null;
  const overlay = overlayQuery.data?.overlay ?? null;
  const pack = definition ? mapArtPackOf(definition) : null;
  const matched = overlay?.map_id === definition?.map_id && overlay?.definition_revision === definition?.definition_revision;
  if (definition && overlay && pack && matched) shown.current = { definition, overlay, pack };
  else if (chainQuery.isError || (chainQuery.isSuccess && !mapId)) shown.current = null;  // no drawn map here now
  // The hero's map could not be read: never the last map under this place's name.
  else if ((definitionQuery.isError || overlayQuery.isError) && shown.current?.definition.map_id !== mapId) shown.current = null;
  const pair = shown.current;
  if (!pair) return <>{fallback}</>;
  const label = journey ? (place ? `The way to ${place}` : 'The way you went') : levelsUp ? (place ? `Map of the area around ${place}` : 'Map of the area around you')
    : place ? `Map of ${place}` : 'Map of where you are';
  return <DrawnThumbnail definition={pair.definition} label={label} journey={journey} overlay={pair.overlay} pack={pair.pack} />;
}

interface DrawnThumbnailProps {
  definition: RpgMapDefinition;
  journey?: RpgMapThumbnailJourney | null;
  label: string;
  overlay: RpgMapOverlay;
  pack: MapArtPackId;
}

function DrawnThumbnail({ definition, journey, label, overlay, pack }: DrawnThumbnailProps) {
  const known = useKnownOnMap(overlay);
  const ground = useMemo(() => mapWalkGround(definition, known.routes), [definition, known.routes]);
  const [hovered, setHovered] = useState('');
  const { x, y, width, height } = definition.bounds;
  const hero = overlay.markers.find((marker) => marker.kind === 'player');
  // The people here, where the room's projection stands them this turn (map_people.py).
  const door = mapDoor(definition);
  const comings = useComingsAndGoings({ door, figures: overlay.markers, people: overlay.people, personOf: markerPersonId, place: definition.map_id });
  const people = [...overlay.markers.filter((marker) => marker.kind === 'npc'),
    ...(door ? comings.leaving.map((marker) => ({ ...marker, x: door[0], y: door[1] })) : [])];
  const crowd = overlay.markers.filter((marker) => marker.kind === 'crowd');  // unnamed figures (population.md)
  // The places drawn on the map, named under it when the pointer is over them (a district's sites, a region's towns).
  const places = definition.objects.filter((item) => known.visible.has(item.id) && item.label.trim()
    && item.kind !== 'decorative' && (item.hitbox ?? item.footprint)?.points.length);
  const radius = Math.max(width, height) / 36;
  const viewBox = `${x} ${y} ${width} ${height}`;
  return (
    <RpgGridMinimap caption={hovered} className="rpg-map-thumbnail-frame" focus={hero ? { x: hero.x, y: hero.y } : null}
      viewBox={viewBox}>
      {(transform) => (
        <svg
          aria-label={label}
          className={`rpg-map-thumbnail rpg-map-canvas-illustrated rpg-map-canvas-pack-${pack}`}
          data-map-id={definition.map_id}
          onPointerLeave={() => setHovered('')}
          // Whole, so the zoom's pointer sums hold (rpgMapViewport: the map fitted into its frame).
          preserveAspectRatio="xMidYMid meet"
          role="img"
          viewBox={viewBox}
        >
          <g transform={transform}>
            <MapArtLayer definition={definition} knownRouteIds={known.routes} pack={pack} visibleObjectIds={known.visible} />
            <RpgMapEnvironmentLayer definition={definition} environment={overlay.environment} />
            {places.length ? (
              <g className="rpg-map-thumbnail-places" data-testid="rpg-map-thumbnail-places">
                {places.map((item) => (
                  <polygon className="rpg-map-thumbnail-place" data-object-id={item.id} key={item.id}
                    onPointerEnter={() => setHovered(item.label)}
                    points={(item.hitbox ?? item.footprint)!.points.map(([px, py]) => `${px},${py}`).join(' ')}>
                    <title>{item.label}</title>
                  </polygon>
                ))}
              </g>
            ) : null}
            {crowd.length ? (
              <g aria-hidden="true" className="rpg-map-thumbnail-crowd" data-testid="rpg-map-thumbnail-crowd">
                {crowd.map((figure) => (
                  <RpgMapWalker ground={ground} key={figure.id} x={figure.x} y={figure.y}>
                    <circle className="rpg-map-thumbnail-crowd-figure" cx={figure.x} cy={figure.y} r={radius * 0.5} />
                  </RpgMapWalker>
                ))}
              </g>
            ) : null}
            {people.length ? (
              <g className="rpg-map-thumbnail-people" data-testid="rpg-map-thumbnail-people">
                {people.map((person) => (
                  <RpgMapWalker enterFrom={comings.entersFrom(person)} ground={ground} key={person.id} onArrived={comings.gone(person)}
                    x={person.x} y={person.y}>
                    <circle className="rpg-map-thumbnail-person" cx={person.x} cy={person.y}
                      onPointerEnter={() => setHovered(person.label)} r={radius * 0.8}>
                      <title>{person.label}</title>
                    </circle>
                  </RpgMapWalker>
                ))}
              </g>
            ) : null}
            {hero ? (
              <RpgMapWalker className="rpg-map-thumbnail-hero" data-testid="rpg-map-thumbnail-hero" enterFrom={journey?.from}
                ground={ground} onArrived={journey?.onArrived} pace={journey ? JOURNEY_PACE : undefined}
                onPointerEnter={() => setHovered('You')} x={hero.x} y={hero.y}>
                <circle cx={hero.x} cy={hero.y} r={radius * 1.8} className="rpg-map-thumbnail-hero-halo" />
                <circle cx={hero.x} cy={hero.y} r={radius} className="rpg-map-thumbnail-hero-dot" />
              </RpgMapWalker>
            ) : null}
          </g>
        </svg>
      )}
    </RpgGridMinimap>
  );
}
