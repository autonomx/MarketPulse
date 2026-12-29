import { useEffect, useRef, useState } from 'react';
import { pictureUrl } from '../figures/pictures';
import { sceneThumb } from './scenePictures';
import { sceneKey, type SceneView } from './sceneView';
import './DrawnScene.css';

/** The same place, small and still: a campaign's card. The painting of it lies over the drawing, where there is one. */
export function SceneThumb({ view, picture: painted = '' }: { view: SceneView; picture?: string }) {
  const [lost, setLost] = useState('');
  const key = sceneKey(view);
  const latest = useRef(view);
  useEffect(() => { latest.current = view; });
  const [picture, setPicture] = useState<{ key: string; url: string } | null>(null);
  useEffect(() => {
    let isGone = false;
    sceneThumb(latest.current).then((url) => { if (!isGone) setPicture({ key, url }); }, () => undefined);
    return () => { isGone = true; };
  }, [key]);
  const isPainted = Boolean(painted) && lost !== painted;
  return (
    <span aria-hidden="true" className="rpg-scene-thumb">
      {!isPainted && picture?.key === key && <img alt="" draggable={false} src={picture.url} />}
      {isPainted && <img alt="" draggable={false} src={pictureUrl(painted)} onError={() => setLost(painted)} />}
    </span>
  );
}
