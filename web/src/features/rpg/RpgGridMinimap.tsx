import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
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
  type RpgMapLogicalBounds,
  type RpgMapViewportState,
} from './rpgMapViewport';

/** A press that moves this far is a drag, not a press. */
const DRAG_THRESHOLD_PX = 4;

/** An SVG viewBox ("x y width height") as the bounds the view pans and zooms within. */
export function viewBoxBounds(viewBox: string): RpgMapLogicalBounds {
  const [x = 0, y = 0, width = 0, height = 0] = viewBox.trim().split(/[\s,]+/).map(Number);
  return { x, y, width, height };
}

interface RpgGridMinimapProps {
  /** The board's viewBox: what 100% shows. A new one (another room) opens on the whole of it. */
  viewBox: string;
  /** Where the zoom buttons zoom to, in the board's units: the hero, so zooming in never loses them. */
  focus: { x: number; y: number } | null;
  /** What the pointer is over (a person, a thing in the room, an exit), named under the map. */
  caption: string;
  /** Draws the board, its contents under the given transform. */
  children: (transform: string) => ReactNode;
  /** More classes for the frame (a drawn map's fills the card). */
  className?: string;
}

/**
 * The world rail's minimap, zoomable: the wheel or the buttons zoom, a drag pans, and the arrow keys, + and − work
 * once it has focus. Zoomed in, the room's names and people's initials can be read; at 100% it is the whole room.
 * Looking changes nothing in the campaign.
 */
export function RpgGridMinimap({ viewBox, focus, caption, children, className = '' }: RpgGridMinimapProps) {
  const bounds = viewBoxBounds(viewBox);
  const { x, y, width, height } = bounds;
  const [viewport, setViewport] = useState<RpgMapViewportState>(fitRpgMapViewport);
  const [dragging, setDragging] = useState(false);
  const frameRef = useRef<HTMLDivElement>(null);
  const pressRef = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null);

  useEffect(() => setViewport(fitRpgMapViewport()), [viewBox]);

  // The board's own box: the pointer's position is read against the drawing, not the frame's controls.
  const boardRect = () => (frameRef.current?.querySelector('svg') ?? frameRef.current)!.getBoundingClientRect();

  // The wheel zooms the map, not the rail behind it. React listens to the wheel passively, so the frame listens itself.
  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return undefined;
    const area = { x, y, width, height };
    const onWheel = (event: globalThis.WheelEvent) => {
      event.preventDefault();
      const board = frame.querySelector('svg') ?? frame;
      const anchor = rpgMapClientPointToLogical(event.clientX, event.clientY, board.getBoundingClientRect(), area);
      setViewport((current) => zoomRpgMapViewportAt(current, area, current.zoom * Math.exp(-event.deltaY * 0.0015), anchor.x, anchor.y));
    };
    frame.addEventListener('wheel', onWheel, { passive: false });
    return () => frame.removeEventListener('wheel', onWheel);
  }, [x, y, width, height]);

  const zoomBy = (factor: number) => setViewport((current) => zoomRpgMapViewportAt(
    current, bounds, current.zoom * factor, focus?.x, focus?.y,
  ));

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if ((event.button !== 0 && event.pointerType === 'mouse') || (event.target as Element).closest('button')) return;
    pressRef.current = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const press = pressRef.current;
    if (!press || press.id !== event.pointerId) return;
    if (!press.moved) {
      if (Math.hypot(event.clientX - press.x, event.clientY - press.y) < DRAG_THRESHOLD_PX) return;
      press.moved = true;
      event.currentTarget.setPointerCapture?.(event.pointerId);
      setDragging(true);
    }
    const delta = rpgMapScreenDeltaToLogical(event.clientX - press.x, event.clientY - press.y, boardRect(), bounds);
    press.x = event.clientX;
    press.y = event.clientY;
    setViewport((current) => panRpgMapViewport(current, bounds, delta.x, delta.y));
  };
  const onPointerEnd = () => {
    pressRef.current = null;
    setDragging(false);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if ((event.target as Element).closest('button')) return;
    const next = rpgMapKeyboardViewport(viewport, bounds, event.key, event.shiftKey);
    if (!next) return;
    event.preventDefault();
    setViewport(next);
  };

  const zoomed = viewport.zoom > RPG_MAP_MIN_ZOOM;
  return (
    <div
      aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown + - Home 0"
      aria-label="Minimap. Scroll or use the buttons to zoom, drag or use the arrow keys to move around."
      className={`rpg-grid-minimap${zoomed ? ' rpg-grid-minimap-zoomed' : ''}${dragging ? ' rpg-grid-minimap-dragging' : ''}${className ? ` ${className}` : ''}`}
      onKeyDown={onKeyDown}
      onPointerCancel={onPointerEnd}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      ref={frameRef}
      role="group"
      tabIndex={0}
    >
      {children(rpgMapViewportTransform(viewport))}
      <div className="rpg-grid-minimap-controls" role="group" aria-label="Map zoom">
        <button aria-label="Zoom in" disabled={viewport.zoom >= RPG_MAP_MAX_ZOOM} onClick={() => zoomBy(RPG_MAP_ZOOM_STEP)} title="Zoom in" type="button">+</button>
        <button aria-label="Zoom out" disabled={!zoomed} onClick={() => zoomBy(1 / RPG_MAP_ZOOM_STEP)} title="Zoom out" type="button">−</button>
        {zoomed ? <button aria-label="Show the whole map" onClick={() => setViewport(fitRpgMapViewport())} title="Show the whole map" type="button">↺</button> : null}
      </div>
      {caption ? <p className="rpg-grid-minimap-caption" role="status">{caption}</p> : null}
    </div>
  );
}
