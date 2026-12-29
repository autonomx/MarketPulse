import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { RpgMapDefinition, RpgMapOverlay } from './api/rpgMapClient';
import { interiorViewBounds } from './mapArt/interiorScene';
import { MapArtLayer, mapArtPackOf, useKnownOnMap } from './mapArt/MapArtLayer';
import { isTerrainArtLevel } from './mapArt/terrainScene';
import { RpgMapEnvironmentLayer } from './RpgMapEnvironment';
import { RpgMapObjectLayer, RpgMapObjectTooltip } from './RpgMapObjectInteractions';
import { markerPersonId, RpgMapMarkerTooltip, type RpgMapPersonInfo } from './RpgMapPeople';
import {
  DEFAULT_RPG_MAP_LAYERS,
  RpgMapFogLayer,
  RpgMapLabelLayer,
  RpgMapLayerControls,
  RpgMapLineLayer,
  RpgMapNatureLayer,
  RpgMapPoliticsLayer,
  RpgMapMarkerLayer,
  RpgMapRouteLayer,
  type RpgMapLayerVisibility,
} from './RpgMapOverlayLayers';
import { rpgMapAssetUrl } from './rpgMapAssets';
import { mapDoor } from './rpgMapComings';
import { mapWalkGround } from './rpgMapWalk';
import {
  RPG_MAP_MAX_ZOOM,
  RPG_MAP_MIN_ZOOM,
  RPG_MAP_ZOOM_STEP,
  fitRpgMapViewport,
  panRpgMapViewport,
  rpgMapClientPointToLogical,
  rpgMapKeyboardViewport,
  rpgMapScreenDeltaToLogical,
  rpgMapViewportTransform,
  zoomRpgMapViewportAt,
  type RpgMapViewportState,
} from './rpgMapViewport';
import './RpgMapViewportSurface.css';

const viewportCache = new Map<string, RpgMapViewportState>();
const layerCache = new Map<string, RpgMapLayerVisibility>();

interface PointerPoint {
  x: number;
  y: number;
}

interface PinchStart {
  distance: number;
  midpoint: PointerPoint;
  viewport: RpgMapViewportState;
}

interface RpgMapViewportSurfaceProps {
  activeObjectId: string | null;
  definition: RpgMapDefinition;
  onActiveObjectChange: (objectId: string | null) => void;
  /** A double click on a place: open its own map, the next level in. */
  onOpenObject?: (objectId: string) => void;
  onSelectObject: (objectId: string) => void;
  overlay: RpgMapOverlay;
  /** What the player knows of the people on the map, by id, for their markers' tooltips. */
  people?: ReadonlyMap<string, RpgMapPersonInfo>;
  selectedObjectId: string | null;
}

export function RpgMapViewportSurface({
  activeObjectId,
  definition,
  onActiveObjectChange,
  onOpenObject,
  onSelectObject,
  overlay,
  people,
  selectedObjectId,
}: RpgMapViewportSurfaceProps) {
  // A drawn interior is viewed as its building, not the empty ground the grid has around it: 100% and the reset
  // view frame the rooms. The view's bounds are the picture's viewBox and every pointer, pan and zoom sum.
  const drawn = mapArtPackOf(definition);
  const viewBounds = useMemo(
    () => (drawn ? interiorViewBounds(definition) : null) ?? definition.bounds,
    [definition, drawn],
  );
  const { x, y, width, height } = viewBounds;
  // A view is kept per map and framing: a redesign that resizes the building opens on the whole new one, never on
  // a pan the old one's framing gave.
  const viewKey = `${definition.map_id}|${x},${y},${width},${height}`;
  const [viewport, setViewport] = useState<RpgMapViewportState>(() => viewportCache.get(viewKey) ?? fitRpgMapViewport());
  const [layers, setLayers] = useState<RpgMapLayerVisibility>(() => layerCache.get(definition.map_id) ?? { ...DEFAULT_RPG_MAP_LAYERS });
  const [dragging, setDragging] = useState(false);
  const [activeMarkerId, setActiveMarkerId] = useState<string | null>(null);
  const activeMarker = overlay.markers.find((marker) => marker.id === activeMarkerId) ?? null;
  const pointersRef = useRef(new Map<number, PointerPoint>());
  const lastPointRef = useRef<PointerPoint | null>(null);
  const pinchRef = useRef<PinchStart | null>(null);
  // A press becomes a drag once it moves a few pixels; the click that ends a drag selects nothing.
  const pressRef = useRef<PointerPoint | null>(null);
  const draggedRef = useRef(false);
  const frameRef = useRef<HTMLDivElement>(null);
  const known = useKnownOnMap(overlay);
  const ground = useMemo(() => mapWalkGround(definition, known.routes), [definition, known.routes]);
  // A world or region map that cannot say what the hero knows shows what it last knew, never the undiscovered.
  const shownWhenUnsure = isTerrainArtLevel(definition) ? known.visible : new Set(definition.objects.map((item) => item.id));
  const discoveredIds = overlay.availability === 'ready' ? new Set(overlay.discovered_object_ids) : shownWhenUnsure;
  const visibleIds = overlay.availability === 'ready' ? new Set(overlay.visible_object_ids) : shownWhenUnsure;
  const objectStates = new Map((overlay.object_states ?? []).map((state) => [state.object_id, state]));
  const activeObject = definition.objects.find((item) => item.id === activeObjectId) ?? null;
  const activeDynamicState = activeObject ? objectStates.get(activeObject.id) : undefined;
  const [backgroundFailed, setBackgroundFailed] = useState(false);
  const backgroundUrl = backgroundFailed ? null : rpgMapAssetUrl(definition.background?.asset_id);

  useEffect(() => {
    setLayers(layerCache.get(definition.map_id) ?? { ...DEFAULT_RPG_MAP_LAYERS });
  }, [definition.map_id]);

  useEffect(() => {
    setViewport(viewportCache.get(viewKey) ?? fitRpgMapViewport());
  }, [viewKey]);

  useEffect(() => {
    viewportCache.set(viewKey, viewport);
  }, [viewKey, viewport]);

  useEffect(() => {
    layerCache.set(definition.map_id, layers);
    if (!layers.structures) onActiveObjectChange(null);
  }, [definition.map_id, layers, onActiveObjectChange]);

  const resetView = () => setViewport(fitRpgMapViewport());
  const zoomBy = (factor: number) => setViewport(
    zoomRpgMapViewportAt(viewport, viewBounds, viewport.zoom * factor),
  );

  // The wheel zooms the map and never scrolls the page behind it. React listens to the wheel passively, where
  // preventDefault does nothing, so the map listens itself.
  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return undefined;
    const bounds = { x, y, width, height };
    const onWheel = (event: globalThis.WheelEvent) => {
      event.preventDefault();
      const anchor = rpgMapClientPointToLogical(event.clientX, event.clientY, frame.getBoundingClientRect(), bounds);
      setViewport((current) => zoomRpgMapViewportAt(
        current,
        bounds,
        current.zoom * Math.exp(-event.deltaY * 0.0015),
        anchor.x,
        anchor.y,
      ));
    };
    frame.addEventListener('wheel', onWheel, { passive: false });
    return () => frame.removeEventListener('wheel', onWheel);
  }, [x, y, width, height]);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const next = rpgMapKeyboardViewport(viewport, viewBounds, event.key, event.shiftKey);
    if (!next) return;
    event.preventDefault();
    setViewport(next);
  };

  // A drag may start anywhere, on a place too; the frame takes the pointer only once it moves, so a plain click
  // still reaches the place under it.
  const startDrag = (event: PointerEvent<HTMLDivElement>) => {
    draggedRef.current = true;
    for (const pointerId of pointersRef.current.keys()) {
      if (!event.currentTarget.hasPointerCapture?.(pointerId)) event.currentTarget.setPointerCapture?.(pointerId);
    }
    setDragging(true);
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointersRef.current.size === 1) {
      draggedRef.current = false;
      pressRef.current = { x: event.clientX, y: event.clientY };
      lastPointRef.current = { x: event.clientX, y: event.clientY };
      pinchRef.current = null;
    } else if (pointersRef.current.size === 2) {
      startDrag(event);
      pinchRef.current = createPinchStart(pointersRef.current, viewport);
      lastPointRef.current = null;
    }
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!pointersRef.current.has(event.pointerId)) return;
    // Released outside the map before the drag began: the press is over.
    if (event.pointerType === 'mouse' && event.buttons === 0) {
      finishPointer(event);
      return;
    }
    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const rect = event.currentTarget.getBoundingClientRect();
    if (pointersRef.current.size >= 2) {
      const start = pinchRef.current ?? createPinchStart(pointersRef.current, viewport);
      const current = pinchMetrics(pointersRef.current);
      pinchRef.current = start;
      if (!start || !current || start.distance <= 0) return;
      const anchor = rpgMapClientPointToLogical(start.midpoint.x, start.midpoint.y, rect, viewBounds);
      const midpointDelta = rpgMapScreenDeltaToLogical(
        current.midpoint.x - start.midpoint.x,
        current.midpoint.y - start.midpoint.y,
        rect,
        viewBounds,
      );
      const zoomed = zoomRpgMapViewportAt(
        start.viewport,
        viewBounds,
        start.viewport.zoom * (current.distance / start.distance),
        anchor.x,
        anchor.y,
      );
      setViewport(panRpgMapViewport(zoomed, viewBounds, midpointDelta.x, midpointDelta.y));
      return;
    }
    const previous = lastPointRef.current;
    if (!previous) {
      lastPointRef.current = { x: event.clientX, y: event.clientY };
      return;
    }
    const press = pressRef.current;
    if (!draggedRef.current) {
      if (press && Math.hypot(event.clientX - press.x, event.clientY - press.y) < DRAG_THRESHOLD_PX) return;
      startDrag(event);
    }
    const delta = rpgMapScreenDeltaToLogical(
      event.clientX - previous.x,
      event.clientY - previous.y,
      rect,
      viewBounds,
    );
    setViewport(panRpgMapViewport(viewport, viewBounds, delta.x, delta.y));
    lastPointRef.current = { x: event.clientX, y: event.clientY };
  };

  const finishPointer = (event: PointerEvent<HTMLDivElement>) => {
    pointersRef.current.delete(event.pointerId);
    if (pointersRef.current.size === 1) {
      lastPointRef.current = [...pointersRef.current.values()][0] ?? null;
      pinchRef.current = null;
    } else if (pointersRef.current.size === 0) {
      lastPointRef.current = null;
      pinchRef.current = null;
      setDragging(false);
    }
  };

  return (
    <div className="rpg-map-viewport-shell">
      <div role="group" className="rpg-map-viewport-controls" aria-label="Map viewport controls">
        <button aria-label="Zoom out" disabled={viewport.zoom <= RPG_MAP_MIN_ZOOM} onClick={() => zoomBy(1 / RPG_MAP_ZOOM_STEP)} type="button">−</button>
        <span aria-live="polite">{Math.round(viewport.zoom * 100)}%</span>
        <button aria-label="Zoom in" disabled={viewport.zoom >= RPG_MAP_MAX_ZOOM} onClick={() => zoomBy(RPG_MAP_ZOOM_STEP)} type="button">+</button>
        <button onClick={resetView} type="button">Reset view</button>
      </div>
      <RpgMapLayerControls layers={layers} onChange={setLayers} />
      <div
        aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown + - Home 0"
        aria-label="Interactive map viewport. Drag to pan, use the mouse wheel or pinch to zoom, and use arrow keys to pan."
        className={`rpg-map-canvas-frame${dragging ? ' rpg-map-canvas-dragging' : ''}`}
        onClickCapture={(event) => {
          if (!draggedRef.current) return;
          draggedRef.current = false;
          event.stopPropagation();
        }}
        onKeyDown={onKeyDown}
        onPointerCancel={finishPointer}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={finishPointer}
        ref={frameRef}
        role="region"
        tabIndex={0}
      >
        <svg className={`rpg-map-canvas${drawn ? ` rpg-map-canvas-illustrated rpg-map-canvas-pack-${drawn}` : ''}`} role="img" aria-label={`${definition.map_id} interactive map`} viewBox={`${x} ${y} ${width} ${height}`} preserveAspectRatio="xMidYMid meet">
          <defs>
            <pattern id="rpg-map-parchment-grid" width="320" height="320" patternUnits="userSpaceOnUse">
              <rect width="320" height="320" className="rpg-map-parchment-tile" />
              <path d="M0 160H320M160 0V320" className="rpg-map-parchment-line" />
            </pattern>
            <filter id="rpg-map-object-shadow" x="-20%" y="-20%" width="140%" height="150%">
              <feDropShadow dx="0" dy="24" stdDeviation="18" floodOpacity="0.35" />
            </filter>
          </defs>
          <g data-map-viewport="true" transform={rpgMapViewportTransform(viewport)}>
            {drawn ? <MapArtLayer definition={definition} knownRouteIds={known.routes} pack={drawn} visibleObjectIds={known.visible} /> : <rect x={definition.bounds.x} y={definition.bounds.y} width={definition.bounds.width} height={definition.bounds.height} fill="url(#rpg-map-parchment-grid)" />}
            {!drawn && backgroundUrl && definition.background ? (
              <image
                aria-hidden="true"
                className="rpg-map-background-asset"
                data-map-asset-id={definition.background.asset_id}
                height={definition.background.destination_bounds.height}
                href={backgroundUrl}
                onError={() => setBackgroundFailed(true)}
                preserveAspectRatio="none"
                width={definition.background.destination_bounds.width}
                x={definition.background.destination_bounds.x}
                y={definition.background.destination_bounds.y}
              />
            ) : null}
            <RpgMapEnvironmentLayer definition={definition} environment={overlay.environment} />
            {layers.routes ? <RpgMapRouteLayer definition={definition} overlay={overlay} /> : null}
            {layers.routes && overlay.lines?.length ? <RpgMapLineLayer definition={definition} lines={overlay.lines} /> : null}
            {layers.routes && overlay.nature ? <RpgMapNatureLayer definition={definition} nature={overlay.nature} /> : null}
            {layers.markers && overlay.politics ? <RpgMapPoliticsLayer definition={definition} politics={overlay.politics} /> : null}
            {layers.structures ? (
              <RpgMapObjectLayer
                activeObjectId={activeObjectId}
                discoveredObjectIds={discoveredIds}
                objectStates={objectStates}
                objects={definition.objects}
                onActiveObjectChange={onActiveObjectChange}
                onOpenObject={onOpenObject}
                onSelectObject={onSelectObject}
                selectedObjectId={selectedObjectId}
                visibleObjectIds={visibleIds}
              />
            ) : null}
            {layers.markers ? <RpgMapMarkerLayer activeMarkerId={activeMarkerId} door={mapDoor(definition)} ground={ground} markers={overlay.markers} onActiveMarkerChange={setActiveMarkerId} people={overlay.people} /> : null}
            {layers.labels ? <RpgMapLabelLayer labels={definition.labels} terrain={definition.level === 'interior' ? definition.terrain : null} /> : null}
            {layers.fog ? <RpgMapFogLayer polygons={overlay.fog_polygons ?? []} /> : null}
          </g>
        </svg>
        {layers.structures ? (
          <RpgMapObjectTooltip bounds={viewBounds} dynamicState={activeDynamicState} item={activeObject} viewport={viewport} />
        ) : null}
        {layers.markers && activeMarker ? (
          <RpgMapMarkerTooltip bounds={viewBounds} marker={activeMarker} person={people?.get(markerPersonId(activeMarker))} viewport={viewport} />
        ) : null}
      </div>
    </div>
  );
}

function createPinchStart(pointers: Map<number, PointerPoint>, viewport: RpgMapViewportState): PinchStart | null {
  const metrics = pinchMetrics(pointers);
  return metrics ? { ...metrics, viewport } : null;
}

function pinchMetrics(pointers: Map<number, PointerPoint>): Omit<PinchStart, 'viewport'> | null {
  const [first, second] = [...pointers.values()];
  if (!first || !second) return null;
  return {
    distance: Math.hypot(second.x - first.x, second.y - first.y),
    midpoint: { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 },
  };
}

/** How far a press moves before it is a drag rather than a click. */
const DRAG_THRESHOLD_PX = 5;
