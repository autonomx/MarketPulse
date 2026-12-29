import { firstString, recordValue } from '../rpgUiRecords';

/** What a scene is drawn from: the closed words a campaign's card gives (`rules/places/scenery.py`), and a seed. */
export interface SceneView {
  ground: string;
  light: string;
  sky: string;
  season: string;
  /** The world's art style: `cyber`, or anything else for the older drawings. */
  style: string;
  /** Small differences (which windows are lit, where the trees stand), so two villages aren't one picture. */
  seed: string;
  /** The pieces the world's scenery picks (`rules/places/scenery_pieces.py`), by part; none is every ground's own. */
  scenery?: Readonly<Record<string, string>>;
}

export interface SceneSource {
  id: string;
  place_id: string;
  style: string;
  scene: { ground: string; light: string; sky: string; season: string };
  scenery?: Readonly<Record<string, string>>;
}

/** The scene while there is no campaign to draw. */
export const INN_AT_NIGHT: SceneView = { ground: 'street', light: 'night', sky: 'clear', season: 'none', style: '', seed: 'road' };

/** The place behind the story, from the campaign's own read; none until the read says. */
export function sceneViewIn(session: Record<string, unknown> | undefined): SceneView | undefined {
  const row = recordValue(session?.scene);
  const scene = recordValue(row?.scene);
  const [ground, light, sky, season] = [scene?.ground, scene?.light, scene?.sky, scene?.season].map((word) => firstString(word));
  if (!ground || !light) return undefined;
  return {
    ground, light, sky: sky ?? 'none', season: season ?? 'none',
    style: firstString(row?.style) ?? '', seed: firstString(row?.place_id) ?? '',
  };
}

/** The moment's music (docs/rpg/design/music.md, 2), the best cue first. */
export function musicCuesIn(session: Record<string, unknown> | undefined): string[] {
  const cues = recordValue(session?.scene)?.music;
  return Array.isArray(cues) ? cues.filter((cue): cue is string => typeof cue === 'string') : [];
}

export function sceneViewOf(card: SceneSource): SceneView {
  return { ...card.scene, style: card.style, seed: card.place_id || card.id, scenery: card.scenery };
}

/** Which painting a scene has (`session/title/pictures.py` has the same): the weather falls in front of it. The scenery
 *  isn't in it either: a painting is kept when the drawing beneath it changes. */
export function pictureKeyOf(view: SceneView): string {
  return [view.seed, view.ground, view.light, view.season, view.style === 'cyber' ? 'cyber' : ''].join('|');
}

/** Views with one key are one picture. */
export function sceneKey(view: SceneView): string {
  const pieces = Object.entries(view.scenery ?? {}).map((piece) => piece.join(':')).sort();
  return [view.ground, view.light, view.sky, view.season, view.style === 'cyber' ? 'cyber' : '', view.seed, ...pieces].join('|');
}
