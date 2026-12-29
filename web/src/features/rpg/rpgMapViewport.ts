export interface RpgMapLogicalBounds {
  height: number;
  width: number;
  x: number;
  y: number;
}

export interface RpgMapViewportState {
  panX: number;
  panY: number;
  zoom: number;
}

export const RPG_MAP_MIN_ZOOM = 1;
export const RPG_MAP_MAX_ZOOM = 4;
export const RPG_MAP_ZOOM_STEP = 1.25;
/** How far past its edges the map may be dragged, as a share of the view: enough to move it, never to lose it. */
export const RPG_MAP_DRAG_SLACK = 0.4;

export const FIT_RPG_MAP_VIEWPORT: RpgMapViewportState = Object.freeze({
  panX: 0,
  panY: 0,
  zoom: 1,
});

export function fitRpgMapViewport(): RpgMapViewportState {
  return { ...FIT_RPG_MAP_VIEWPORT };
}

export function clampRpgMapViewport(
  viewport: RpgMapViewportState,
  bounds: RpgMapLogicalBounds,
): RpgMapViewportState {
  const zoom = clamp(viewport.zoom, RPG_MAP_MIN_ZOOM, RPG_MAP_MAX_ZOOM);
  const slackX = bounds.width * RPG_MAP_DRAG_SLACK;
  const slackY = bounds.height * RPG_MAP_DRAG_SLACK;
  const minPanX = bounds.x + bounds.width - zoom * (bounds.x + bounds.width) - slackX;
  const maxPanX = bounds.x - zoom * bounds.x + slackX;
  const minPanY = bounds.y + bounds.height - zoom * (bounds.y + bounds.height) - slackY;
  const maxPanY = bounds.y - zoom * bounds.y + slackY;
  return {
    zoom,
    panX: clamp(viewport.panX, Math.min(minPanX, maxPanX), Math.max(minPanX, maxPanX)),
    panY: clamp(viewport.panY, Math.min(minPanY, maxPanY), Math.max(minPanY, maxPanY)),
  };
}

export function panRpgMapViewport(
  viewport: RpgMapViewportState,
  bounds: RpgMapLogicalBounds,
  deltaX: number,
  deltaY: number,
): RpgMapViewportState {
  return clampRpgMapViewport(
    { ...viewport, panX: viewport.panX + deltaX, panY: viewport.panY + deltaY },
    bounds,
  );
}

export function zoomRpgMapViewportAt(
  viewport: RpgMapViewportState,
  bounds: RpgMapLogicalBounds,
  requestedZoom: number,
  anchorX: number = bounds.x + bounds.width / 2,
  anchorY: number = bounds.y + bounds.height / 2,
): RpgMapViewportState {
  const nextZoom = clamp(requestedZoom, RPG_MAP_MIN_ZOOM, RPG_MAP_MAX_ZOOM);
  // Back at the widest view the map is whole and centred again, wherever it was dragged.
  if (nextZoom === RPG_MAP_MIN_ZOOM && viewport.zoom !== RPG_MAP_MIN_ZOOM) return fitRpgMapViewport();
  if (nextZoom === viewport.zoom) return clampRpgMapViewport(viewport, bounds);
  const ratio = nextZoom / viewport.zoom;
  return clampRpgMapViewport(
    {
      zoom: nextZoom,
      panX: anchorX - (anchorX - viewport.panX) * ratio,
      panY: anchorY - (anchorY - viewport.panY) * ratio,
    },
    bounds,
  );
}

export function rpgMapClientPointToLogical(
  clientX: number,
  clientY: number,
  rect: Pick<DOMRect, 'height' | 'left' | 'top' | 'width'>,
  bounds: RpgMapLogicalBounds,
): { x: number; y: number } {
  const scale = meetScale(rect, bounds);
  if (scale <= 0) return { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
  // The map is centred in the frame with a band on the sides or above and below (preserveAspectRatio meet).
  const offsetX = (rect.width - bounds.width * scale) / 2;
  const offsetY = (rect.height - bounds.height * scale) / 2;
  return {
    x: bounds.x + clamp((clientX - rect.left - offsetX) / scale, 0, bounds.width),
    y: bounds.y + clamp((clientY - rect.top - offsetY) / scale, 0, bounds.height),
  };
}

export function rpgMapScreenDeltaToLogical(
  deltaX: number,
  deltaY: number,
  rect: Pick<DOMRect, 'height' | 'width'>,
  bounds: RpgMapLogicalBounds,
): { x: number; y: number } {
  const scale = meetScale(rect, bounds);
  return scale > 0 ? { x: deltaX / scale, y: deltaY / scale } : { x: 0, y: 0 };
}

/** Screen pixels per map unit when the whole map is fitted into the frame, as the map's SVG draws it. */
function meetScale(rect: Pick<DOMRect, 'height' | 'width'>, bounds: RpgMapLogicalBounds): number {
  if (rect.width <= 0 || rect.height <= 0 || bounds.width <= 0 || bounds.height <= 0) return 0;
  return Math.min(rect.width / bounds.width, rect.height / bounds.height);
}

export function rpgMapViewportTransform(viewport: RpgMapViewportState): string {
  return `matrix(${viewport.zoom} 0 0 ${viewport.zoom} ${viewport.panX} ${viewport.panY})`;
}

export function rpgMapKeyboardViewport(
  viewport: RpgMapViewportState,
  bounds: RpgMapLogicalBounds,
  key: string,
  shiftKey = false,
): RpgMapViewportState | null {
  const panStep = Math.max(bounds.width, bounds.height) * (shiftKey ? 0.12 : 0.045) / viewport.zoom;
  if (key === 'ArrowLeft') return panRpgMapViewport(viewport, bounds, panStep, 0);
  if (key === 'ArrowRight') return panRpgMapViewport(viewport, bounds, -panStep, 0);
  if (key === 'ArrowUp') return panRpgMapViewport(viewport, bounds, 0, panStep);
  if (key === 'ArrowDown') return panRpgMapViewport(viewport, bounds, 0, -panStep);
  if (key === '+' || key === '=') return zoomRpgMapViewportAt(viewport, bounds, viewport.zoom * RPG_MAP_ZOOM_STEP);
  if (key === '-' || key === '_') return zoomRpgMapViewportAt(viewport, bounds, viewport.zoom / RPG_MAP_ZOOM_STEP);
  if (key === '0' || key === 'Home') return fitRpgMapViewport();
  return null;
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, Number.isFinite(value) ? value : minimum));
}
