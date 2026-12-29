import { useEffect, useMemo, useRef, useState } from 'react';
import { pictureUrl } from '../figures/pictures';
import { LAYERS } from './layers';
import { markupUrl } from './rasterize';
import { scenePictures } from './scenePictures';
import { ScenePeople, type ScenePerson } from './ScenePeople';
import { sceneKey, type SceneView } from './sceneView';
import { useDepth } from './useDepth';
import { fallingIn, fallingTile } from './weather';
import './DrawnScene.css';

const CROSSFADE_MS = 900;
const NOBODY: readonly ScenePerson[] = [];

interface Shown {
  key: string;
  view: SceneView;
  pictures: readonly string[];
  /** The painting's address, in place of all but the nearest drawing. */
  painting: string;
  people: readonly ScenePerson[];
}

interface DrawnSceneProps {
  view: SceneView;
  people?: readonly ScenePerson[];
  isEntering?: boolean;
  /** The asset of the painting the player asked for of this place, or none. */
  picture?: string;
}

/** The picture behind the title: a place in layers. Until a new place is drawn, the one before stays. */
export function DrawnScene({ view, people = NOBODY, isEntering = false, picture = '' }: DrawnSceneProps) {
  const scene = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState<readonly Shown[]>([]);
  const key = `${sceneKey(view)}|${picture}`;
  const latest = useRef({ view, people, picture });
  useEffect(() => { latest.current = { view, people, picture }; });
  useDepth(scene);

  useEffect(() => {
    let isGone = false;
    const { picture: asset, ...drawn } = latest.current;
    Promise.all([scenePictures(drawn.view), loadedPainting(asset)]).then(([pictures, painting]) => {
      if (!isGone) setShown((before) => [...before.filter((one) => one.key !== key).slice(-1), { key, ...drawn, pictures, painting }]);
    }, () => undefined);
    return () => { isGone = true; };
  }, [key]);

  useEffect(() => {
    if (shown.length < 2) return undefined;
    const done = window.setTimeout(() => setShown((all) => all.slice(-1)), CROSSFADE_MS);
    return () => window.clearTimeout(done);
  }, [shown]);

  return (
    <div aria-hidden="true" className={`rpg-scene${isEntering ? ' is-entering' : ''}`} data-scene={sceneKey(view)} ref={scene}>
      {shown.map((one) => (
        <div className="rpg-scene-view" key={one.key}>
          {one.painting
            ? <SceneLayer name="painted" src={one.painting} />
            : LAYERS.map((name, index) => (name === 'near' ? null : <SceneLayer key={name} name={name} src={one.pictures[index]} />))}
          <ScenePeople light={one.view.light} people={one.key === key ? people : one.people} />
          <SceneLayer name="near" src={one.pictures[LAYERS.indexOf('near')]} />
          <SceneWeather view={one.view} />
        </div>
      ))}
    </div>
  );
}

function SceneLayer({ name, src }: { name: string; src: string }) {
  return <div className={`rpg-scene-layer rpg-scene-${name}`}><img alt="" draggable={false} src={src} /></div>;
}

/** The painting's address once it can be shown; none while there is none, or when its file is gone: the drawing stays. */
async function loadedPainting(asset: string): Promise<string> {
  if (!asset) return '';
  const image = new Image();
  image.src = pictureUrl(asset);
  try {
    await image.decode();
    return image.src;
  } catch {
    return '';
  }
}

function SceneWeather({ view }: { view: SceneView }) {
  const falling = fallingIn(view);
  const kind = falling?.kind;
  const tile = useMemo(() => (kind ? `url("${markupUrl(fallingTile(kind))}")` : undefined), [kind]);
  if (!falling) return null;
  return <div className={`rpg-scene-falling is-${falling.kind}${falling.isHard ? ' is-hard' : ''}`}><i style={{ backgroundImage: tile }} /></div>;
}
