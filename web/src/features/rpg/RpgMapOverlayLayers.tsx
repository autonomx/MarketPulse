import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type {
  RpgMapDefinition,
  RpgMapFogPolygon,
  RpgMapLabelDefinition,
  RpgMapLine,
  RpgMapMarker,
  RpgMapNature,
  RpgMapOverlay,
  RpgMapPolitics,
  RpgMapRouteGeometry,
  RpgMapRouteOverlay,
  RpgMapTerrain,
} from './api/rpgMapClient';
import { fitMapLabels } from './rpgMapLabelFit';
import { useComingsAndGoings, type RpgPeopleHere } from './rpgMapComings';
import { markerPersonId, rpgMapMarkerTooltipId } from './RpgMapPeople';
import { RpgMapWalker } from './RpgMapWalker';
import type { WalkGround, WalkPoint } from './rpgMapWalk';
import { layoutMarkerLabels, type RpgMapMarkerLabelPlacement } from './rpgMapMarkerLabels';

export interface RpgMapLayerVisibility {
  fog: boolean;
  labels: boolean;
  markers: boolean;
  routes: boolean;
  structures: boolean;
}

export const DEFAULT_RPG_MAP_LAYERS: RpgMapLayerVisibility = Object.freeze({
  fog: true,
  labels: true,
  markers: true,
  routes: true,
  structures: true,
});

export function RpgMapLayerControls({
  layers,
  onChange,
}: {
  layers: RpgMapLayerVisibility;
  onChange: (layers: RpgMapLayerVisibility) => void;
}) {
  return (
    <fieldset className="rpg-map-layer-controls">
      <legend>Map layers</legend>
      {(Object.keys(DEFAULT_RPG_MAP_LAYERS) as (keyof RpgMapLayerVisibility)[]).map((layer) => (
        <label key={layer}>
          <input
            checked={layers[layer]}
            onChange={() => onChange({ ...layers, [layer]: !layers[layer] })}
            type="checkbox"
          />
          {humanize(layer)}
        </label>
      ))}
    </fieldset>
  );
}

export function RpgMapFogLayer({ polygons }: { polygons: RpgMapFogPolygon[] }) {
  return (
    <g data-map-layer="fog">
      {[...polygons].sort((left, right) => left.id.localeCompare(right.id)).map((polygon) => (
        <polygon
          aria-hidden="true"
          className="rpg-map-fog-polygon"
          data-map-fog-id={polygon.id}
          key={polygon.id}
          points={polygon.points.map(([x, y]) => `${x},${y}`).join(' ')}
        />
      ))}
    </g>
  );
}

export function RpgMapRouteLayer({ definition, overlay }: { definition: RpgMapDefinition; overlay: RpgMapOverlay }) {
  const routeStates = new Map(overlay.routes.map((route) => [route.route_id, route]));
  return (
    <g data-map-layer="routes">
      {definition.route_geometry.map((geometry) => (
        <RoutePath geometry={geometry} key={geometry.route_id} state={routeStates.get(geometry.route_id)} />
      ))}
    </g>
  );
}

/**
 * The world's lines (travel-modes.md, section 11), drawn from stop to stop through the places this map shows: water
 * and air lines dashed, rail as rail. A stop this map does not show is passed by; a line with fewer than two stops
 * here is not drawn.
 */
export function RpgMapLineLayer({ definition, lines }: { definition: RpgMapDefinition; lines: RpgMapLine[] }) {
  const placed = new Map<string, [number, number]>();
  for (const item of definition.objects) {
    if (item.location_id && !placed.has(item.location_id)) placed.set(item.location_id, [item.x, item.y]);
  }
  return (
    <g data-map-layer="lines">
      {lines.map((line) => {
        const points = line.stops
          .map((stop) => placed.get(stop))
          .filter((point): point is [number, number] => Boolean(point));
        if (points.length < 2) return null;
        return (
          <polyline
            aria-label={`${line.name} (${humanize(line.role)})`}
            className={`rpg-map-line rpg-map-line-way-${safeClass(line.way)}`}
            data-map-line-id={line.id}
            fill="none"
            key={line.id}
            points={points.map(([x, y]) => `${x},${y}`).join(' ')}
            role="img"
          >
            <title>{line.name}</title>
          </polyline>
        );
      })}
    </g>
  );
}

/**
 * The floods and wildfires the hero knows of (living-nature.md, section 8): the ground they have, the roads they
 * close or have left slow, each with its reason and the way round, and ground a fire has burnt.
 */
export function RpgMapNatureLayer({ definition, nature }: { definition: RpgMapDefinition; nature: RpgMapNature }) {
  const placed = new Map<string, [number, number]>();
  for (const item of definition.objects) {
    if (item.location_id && !placed.has(item.location_id)) placed.set(item.location_id, [item.x, item.y]);
  }
  const burnt = Object.entries(nature.burnt ?? {});
  const taken = Object.entries(nature.places ?? {});
  return (
    <g data-map-layer="nature">
      {burnt.map(([place, text]) => {
        const at = placed.get(place);
        return at ? (
          <circle aria-label={text} className="rpg-map-nature is-burnt" cx={at[0]} cy={at[1]} key={place} r={110} role="img">
            <title>{text}</title>
          </circle>
        ) : null;
      })}
      {taken.map(([place, row]) => {
        const at = placed.get(place);
        return at ? (
          <circle
            aria-label={row.text}
            className={`rpg-map-nature is-${safeClass(row.kind)} is-${safeClass(row.stage)}`}
            cx={at[0]} cy={at[1]} key={place} r={120} role="img"
          >
            <title>{row.text}</title>
          </circle>
        ) : null;
      })}
      {(nature.roads ?? []).map((road) => {
        const from = placed.get(road.from);
        const to = placed.get(road.to);
        if (!from || !to) return null;
        return (
          <g aria-label={road.text} className={`rpg-map-nature-road is-${safeClass(road.kind)} is-${safeClass(road.stage)}`} key={road.id} role="img">
            <title>{road.text}</title>
            <line x1={from[0]} x2={to[0]} y1={from[1]} y2={to[1]} />
            {road.stage === 'height' ? (
              <text x={(from[0] + to[0]) / 2} y={(from[1] + to[1]) / 2}>✕</text>
            ) : null}
          </g>
        );
      })}
    </g>
  );
}

const POLITY_COLOURS = 8;

/**
 * Who governs what this map shows (politics.md, section 21): each place ringed in its sovereign's colour (a place
 * the map shows by its region takes the region's), an occupied place hatched in its occupier's, a siege marked, and
 * the forces the hero knows of flagged with their bands, and the embargoes in force listed in the map's corner.
 */
export function RpgMapPoliticsLayer({ definition, politics }: { definition: RpgMapDefinition; politics: RpgMapPolitics }) {
  const fronts = new Set(politics.fronts ?? []);
  const seen = new Set<string>();
  const places = definition.objects.flatMap((item) => {
    const place = item.location_id ?? '';
    if (!place || seen.has(place)) return [];
    seen.add(place);
    const sovereign = politics.sovereigns[place];
    const occupied = politics.occupied?.[place];
    return sovereign || occupied || fronts.has(place) ? [{ place, x: item.x, y: item.y, sovereign, occupied }] : [];
  });
  const at = new Map(places.map((row) => [row.place, row]));
  return (
    <g data-map-layer="politics">
      {places.map(({ place, x, y, sovereign, occupied }) => (
        <g key={place}>
          {sovereign ? (
            <circle
              aria-label={`Governed by ${sovereign.polity}`}
              className={`rpg-map-polity rpg-map-polity-${sovereign.colour % POLITY_COLOURS}`}
              cx={x} cy={y} r={70} role="img"
            >
              <title>{sovereign.polity}</title>
            </circle>
          ) : null}
          {occupied ? (
            <circle
              aria-label={`Occupied by ${occupied.by}`}
              className={`rpg-map-polity is-occupied rpg-map-polity-${occupied.colour % POLITY_COLOURS}`}
              cx={x} cy={y} r={88} role="img"
            >
              <title>Occupied by {occupied.by}</title>
            </circle>
          ) : null}
          {fronts.has(place) ? <text aria-label="Under siege" className="rpg-map-front" role="img" x={x} y={y - 96}>⚔</text> : null}
        </g>
      ))}
      {(politics.forces ?? []).map((force, index) => {
        const where = at.get(force.place) ?? definition.objects.find((item) => item.location_id === force.place);
        if (!where) return null;
        return (
          <text
            aria-label={`${force.side}: ${force.strength} bands`}
            className={`rpg-map-force rpg-map-polity-${force.colour % POLITY_COLOURS}`}
            key={`${force.place}-${index}`}
            role="img"
            x={where.x + 80 + index * 10} y={where.y - 60}
          >
            ⚑{force.strength}
          </text>
        );
      })}
      {(politics.embargoes ?? []).map((pair, index) => (
        <text
          className="rpg-map-embargo"
          key={pair}
          x={definition.bounds.x + 60}
          y={definition.bounds.y + 120 + index * 110}
        >
          Embargo: {pair}
        </text>
      ))}
    </g>
  );
}

/**
 * The map's names. In a building (``terrain``, an interior's grid), a name is shrunk to fit its room and the names
 * beside it, measured as the browser draws it: rooms' names never run into each other or over the walls.
 */
export function RpgMapLabelLayer({ labels, terrain = null }: { labels: RpgMapLabelDefinition[]; terrain?: RpgMapTerrain | null }) {
  const sorted = useMemo(
    () => [...labels].sort((left, right) => right.priority - left.priority || left.id.localeCompare(right.id)),
    [labels],
  );
  const textRefs = useRef(new Map<string, SVGTextElement>());
  const [scales, setScales] = useState<ReadonlyMap<string, number>>(() => new Map());
  const [fontsReady, setFontsReady] = useState(0);

  // A web font that arrives late changes the names' widths: measure again once the fonts are in.
  useEffect(() => {
    let live = true;
    void document.fonts?.ready.then(() => { if (live) setFontsReady((count) => count + 1); });
    return () => { live = false; };
  }, []);

  useLayoutEffect(() => {
    const measured = sorted.flatMap((label) => {
      const text = textRefs.current.get(label.id);
      const width = text?.getComputedTextLength?.() ?? 0;
      return width > 0 ? [{ id: label.id, x: label.x, y: label.y, width, height: text?.getBBox?.().height ?? 0 }] : [];
    });
    const next = fitMapLabels(measured, terrain);
    setScales((current) => (sameScales(current, next) ? current : next));
  }, [sorted, terrain, fontsReady]);

  return (
    <g data-map-layer="labels">
      {sorted.map((label) => {
        const scale = scales.get(label.id);
        return (
          <text className="rpg-map-label" data-map-label-id={label.id} key={label.id} x={label.x} y={label.y}
            ref={(node) => { if (node) textRefs.current.set(label.id, node); else textRefs.current.delete(label.id); }}
            transform={scale ? `translate(${label.x} ${label.y}) scale(${scale}) translate(${-label.x} ${-label.y})` : undefined}>
            {label.text}
          </text>
        );
      })}
    </g>
  );
}

function sameScales(left: ReadonlyMap<string, number>, right: ReadonlyMap<string, number>): boolean {
  if (left.size !== right.size) return false;
  for (const [id, scale] of right) if (Math.abs((left.get(id) ?? 0) - scale) > 0.001) return false;
  return true;
}

/** The marks of people and creatures: they walk to a new place. Any other mark (a quest, a danger's place) is put there. */
const WALKING_KINDS: ReadonlySet<string> = new Set(['player', 'npc', 'crowd']);
const FOE_MARKER = 'marker:foe:';

export function RpgMapMarkerLayer({ activeMarkerId = null, door = null, ground = null, markers, onActiveMarkerChange, people }: {
  activeMarkerId?: string | null;
  /** The room's way in and out, for those who come and go. */
  door?: WalkPoint | null;
  /** What the people walk on from place to place; none: they are put there. */
  ground?: WalkGround | null;
  markers: RpgMapMarker[];
  /** Hovering or focusing a named marker names it here, for its tooltip; none when markers are only drawn. */
  onActiveMarkerChange?: (markerId: string | null) => void;
  /** Who is in the room, drawn or not. */
  people?: RpgPeopleHere;
}) {
  const comings = useComingsAndGoings({ door, figures: markers, people, personOf: markerPersonId, place: ground?.id ?? '' });
  const leaving = door ? comings.leaving.map((marker): RpgMapMarker => ({ ...marker, x: door[0], y: door[1] })) : [];
  const labels = useMemo(() => layoutMarkerLabels(markers), [markers]);
  return (
    <g data-map-layer="markers">
      {[...markers, ...leaving].sort((left, right) => left.id.localeCompare(right.id)).map((marker) => (
        <MapMarker enterFrom={comings.entersFrom(marker)} onGone={comings.gone(marker)} active={activeMarkerId === marker.id} key={marker.id} label={labels.get(marker.id) ?? null} marker={marker}
          ground={WALKING_KINDS.has(marker.kind) || marker.id.startsWith(FOE_MARKER) ? ground : null}
          onActiveChange={onActiveMarkerChange} />
      ))}
    </g>
  );
}

function RoutePath({ geometry, state }: { geometry: RpgMapRouteGeometry; state?: RpgMapRouteOverlay }) {
  if (state && !state.known) return null;
  const status = state?.status ?? 'unknown';
  const safety = state?.safe === false ? 'dangerous' : 'safe';
  return (
    <polyline
      aria-label={`${geometry.route_id} ${status} route`}
      className={`rpg-map-route rpg-map-route-${status} rpg-map-route-${safety} rpg-map-route-style-${geometry.style}`}
      data-map-route-id={geometry.route_id}
      fill="none"
      points={geometry.points.map(([x, y]) => `${x},${y}`).join(' ')}
      role="img"
    />
  );
}

function MapMarker({ active, enterFrom, ground, label: placed, marker, onActiveChange, onGone }: {
  active: boolean;
  enterFrom: WalkPoint | null;
  ground: WalkGround | null;
  /** Where its name goes so no two names overlap (``layoutMarkerLabels``); none: no room, the tooltip names it. */
  label: RpgMapMarkerLabelPlacement | null;
  marker: RpgMapMarker;
  onActiveChange?: (markerId: string | null) => void;
  /** For somebody drawn on their way out: called once they are at the door. */
  onGone?: () => void;
}) {
  if (marker.kind === 'crowd') {
    // An unnamed figure of the place's crowd (population.md): drawn, never named or addressed.
    return (
      <RpgMapWalker aria-hidden="true" className="rpg-map-marker rpg-map-marker-crowd" data-map-marker-kind="crowd"
        ground={ground} transform={`translate(${marker.x} ${marker.y})`} x={marker.x} y={marker.y}>
        <circle r="40" />
      </RpgMapWalker>
    );
  }
  const label = marker.label || humanize(marker.kind);
  // A named marker answers a hover or focus with its tooltip, as a place does (a person: what the player knows of them).
  const hover = onGone ? { 'aria-hidden': true, onArrived: onGone, role: undefined } : onActiveChange ? {
    'aria-describedby': active ? rpgMapMarkerTooltipId(marker.id) : undefined,
    onBlur: () => onActiveChange(null),
    onFocus: () => onActiveChange(marker.id),
    onMouseEnter: () => onActiveChange(marker.id),
    onMouseLeave: () => onActiveChange(null),
    tabIndex: 0,
  } : {};
  return (
    <RpgMapWalker
      aria-label={`${label} ${marker.kind} marker`}
      className={`rpg-map-marker rpg-map-marker-${marker.kind}${onActiveChange ? ' rpg-map-marker-hoverable' : ''}${active ? ' rpg-map-marker-active' : ''}`}
      data-map-marker-id={marker.id}
      data-map-marker-kind={marker.kind}
      enterFrom={enterFrom}
      ground={ground}
      role="img"
      transform={`translate(${marker.x} ${marker.y})`}
      x={marker.x}
      y={marker.y}
      {...hover}
    >
      {onActiveChange ? <circle className="rpg-map-marker-hit" r="130" /> : null}
      {marker.kind === 'player' ? (
        <>
          <circle r="92" />
          <path d="M0-120 72 18 0 86-72 18Z" />
        </>
      ) : marker.kind === 'danger' ? (
        <path d="M0-105 100 82-100 82Z" />
      ) : marker.kind === 'quest' ? (
        <path d="M0-105 86 0 0 105-86 0Z" />
      ) : marker.kind === 'event' ? (
        <path d="M0-100 28-32 100 0 28 32 0 100-28 32-100 0-28-32Z" />
      ) : marker.kind === 'shut' ? (
        // A place the hero may not walk into now (crime-and-law.md, 6): a padlock, its label saying why.
        <>
          <path className="rpg-map-marker-shut-shackle" d="M-42-20V-58A42 42 0 0 1 42-58V-20" fill="none" />
          <rect height="96" rx="14" width="120" x="-60" y="-24" />
        </>
      ) : marker.kind === 'damaged' ? (
        // A building the hero knows is not whole (building-and-places.md, 3.1): a broken gable, its label saying how.
        <>
          <path d="M-84 84V-14L-22-78 4-40 30-66 84-14V84Z" />
          <path className="rpg-map-marker-damaged-crack" d="M4-40-14 0 16 28-6 84" fill="none" />
        </>
      ) : (
        <circle r="74" />
      )}
      {placed ? <text y={placed.dy}>{placed.text}</text> : null}
    </RpgMapWalker>
  );
}

function humanize(value: string): string {
  return value.replaceAll('_', ' ');
}

function safeClass(value: string): string {
  return value.replace(/[^a-z0-9_-]/g, '-');
}
