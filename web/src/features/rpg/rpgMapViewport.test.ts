import { describe, expect, it } from 'vitest';
import {
  RPG_MAP_MAX_ZOOM,
  fitRpgMapViewport,
  panRpgMapViewport,
  rpgMapClientPointToLogical,
  rpgMapKeyboardViewport,
  rpgMapScreenDeltaToLogical,
  rpgMapViewportTransform,
  zoomRpgMapViewportAt,
} from './rpgMapViewport';

const bounds = { x: 0, y: 0, width: 1000, height: 600 };

describe('rpgMapViewport', () => {
  it('fits and resets to one deterministic viewport', () => {
    expect(fitRpgMapViewport()).toEqual({ panX: 0, panY: 0, zoom: 1 });
    expect(rpgMapViewportTransform(fitRpgMapViewport())).toBe('matrix(1 0 0 1 0 0)');
  });

  it('zooms around an anchor while clamping to the supported budget', () => {
    const zoomed = zoomRpgMapViewportAt(fitRpgMapViewport(), bounds, 2, 500, 300);

    expect(zoomed).toEqual({ zoom: 2, panX: -500, panY: -300 });
    expect(zoomRpgMapViewportAt(zoomed, bounds, 99).zoom).toBe(RPG_MAP_MAX_ZOOM);
  });

  it('lets the map be dragged a little past its edges, at any zoom, but never out of view', () => {
    const zoomed = zoomRpgMapViewportAt(fitRpgMapViewport(), bounds, 2, 500, 300);

    expect(panRpgMapViewport(zoomed, bounds, 5000, 5000)).toEqual({ zoom: 2, panX: 400, panY: 240 });
    expect(panRpgMapViewport(zoomed, bounds, -5000, -5000)).toEqual({ zoom: 2, panX: -1400, panY: -840 });
    expect(panRpgMapViewport(fitRpgMapViewport(), bounds, 100, -50)).toEqual({ zoom: 1, panX: 100, panY: -50 });
  });

  it('centres the whole map again when zoomed back out to the widest view', () => {
    const dragged = panRpgMapViewport(zoomRpgMapViewportAt(fitRpgMapViewport(), bounds, 2, 500, 300), bounds, 900, 500);
    expect(zoomRpgMapViewportAt(dragged, bounds, 1)).toEqual(fitRpgMapViewport());
  });

  it('maps client points and pointer deltas into logical coordinates', () => {
    const rect = { left: 10, top: 20, width: 500, height: 300 };

    expect(rpgMapClientPointToLogical(260, 170, rect, bounds)).toEqual({ x: 500, y: 300 });
    expect(rpgMapScreenDeltaToLogical(50, -30, rect, bounds)).toEqual({ x: 100, y: -60 });
  });

  it('maps points past the side bands when the frame is wider than the map', () => {
    // A 1000x600 map in a 1000x300 frame is drawn 500 px wide, centred: bands of 250 px on each side.
    const rect = { left: 0, top: 0, width: 1000, height: 300 };

    expect(rpgMapClientPointToLogical(500, 150, rect, bounds)).toEqual({ x: 500, y: 300 });
    expect(rpgMapClientPointToLogical(250, 0, rect, bounds)).toEqual({ x: 0, y: 0 });
    expect(rpgMapClientPointToLogical(100, 300, rect, bounds)).toEqual({ x: 0, y: 600 });
    expect(rpgMapScreenDeltaToLogical(50, -30, rect, bounds)).toEqual({ x: 100, y: -60 });
  });

  it('supports keyboard pan, zoom, and reset controls', () => {
    const zoomed = rpgMapKeyboardViewport(fitRpgMapViewport(), bounds, '+');
    expect(zoomed?.zoom).toBeGreaterThan(1);

    const panned = rpgMapKeyboardViewport(zoomed!, bounds, 'ArrowRight');
    expect(panned?.panX).toBeLessThan(zoomed!.panX);

    expect(rpgMapKeyboardViewport(panned!, bounds, 'Home')).toEqual(fitRpgMapViewport());
    expect(rpgMapKeyboardViewport(panned!, bounds, 'Escape')).toBeNull();
  });
});
