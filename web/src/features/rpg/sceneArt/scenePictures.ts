import { drawScene } from './drawScene';
import { LAYERS } from './layers';
import { canRasterize, markupUrl, rasterize } from './rasterize';
import { sceneKey, type SceneView } from './sceneView';

/**
 * A drawing is thousands of small shapes, too many to move sixty times a second. So each layer is drawn once, kept as
 * a picture and only the pictures move. Both kinds are kept for the views seen last.
 */
const SCENES_KEPT = 6;
const THUMBS_KEPT = 40;
const THUMB_WIDTH = 480;

const scenes = new Map<string, Promise<readonly string[]>>();
const thumbs = new Map<string, Promise<readonly string[]>>();

/** The view's layers from the back, as addresses of pictures. */
export function scenePictures(view: SceneView): Promise<readonly string[]> {
  return kept(scenes, SCENES_KEPT, sceneKey(view), async () => {
    const drawing = drawScene(view);
    const urls: string[] = [];
    for (const name of LAYERS) {
      await pause();
      urls.push(await pictureOf([drawing[name]()], Math.min(2560, Math.max(1920, window.innerWidth))));
    }
    return urls;
  });
}

/** The whole view as one small picture. */
export async function sceneThumb(view: SceneView): Promise<string> {
  const [url] = await kept(thumbs, THUMBS_KEPT, sceneKey(view), async () => {
    const drawing = drawScene(view);
    const drawn: string[] = [];
    for (const name of LAYERS) {
      await pause();
      drawn.push(drawing[name]());
    }
    return [canRasterize() ? await pictureOf(drawn, THUMB_WIDTH) : markupUrl(drawn[0])];
  });
  return url;
}

/** What the painter follows: the drawn place without what stands nearest, which stays drawn in front of the painting. */
export function guideDrawings(view: SceneView): string[] {
  const drawing = drawScene(view);
  return LAYERS.filter((name) => name !== 'near').map((name) => drawing[name]());
}

async function pictureOf(drawings: readonly string[], width: number): Promise<string> {
  if (!canRasterize()) return markupUrl(drawings[0]);
  try {
    return URL.createObjectURL(await rasterize(drawings, { width }));
  } catch {
    return markupUrl(drawings[0]);  // heavier to move, but the same drawing
  }
}

/** Lets the page answer clicks between two layers. */
const pause = () => new Promise<void>((resolve) => { setTimeout(resolve, 0); });

function kept(store: Map<string, Promise<readonly string[]>>, limit: number, key: string, make: () => Promise<readonly string[]>) {
  const known = store.get(key);
  const pictures = known ?? make();
  store.delete(key);
  store.set(key, pictures);
  if (!known) pictures.catch(() => { if (store.get(key) === pictures) store.delete(key); });
  for (const [oldest, old] of store) {
    if (store.size <= limit) break;
    store.delete(oldest);
    void old.then((urls) => urls.forEach((url) => { if (url.startsWith('blob:')) URL.revokeObjectURL(url); }), () => undefined);
  }
  return pictures;
}
