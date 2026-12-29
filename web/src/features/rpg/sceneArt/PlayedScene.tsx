import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { rpgTitleClient } from '../api/rpgTitleClient';
import { DrawnScene } from './DrawnScene';
import { pictureKeyOf, type SceneView } from './sceneView';

/** The place behind the story: its painting where the title screen had one made (Q-1097), else the drawing with the
 *  pieces its world picked. Play only shows them; what doesn't answer is left out. */
export function PlayedScene({ campaignId, view }: { campaignId: string; view: SceneView }) {
  const key = pictureKeyOf(view);
  // While a new place is looked up, the one before stays as it was: none is drawn plain or unpainted first.
  const { data, isPlaceholderData } = useQuery({
    queryKey: ['feature', 'rpg', 'played-scene', campaignId, key],
    queryFn: async () => {
      const [picture, scenery] = await Promise.all([
        rpgTitleClient.picture(campaignId, key).then((answer) => answer.picture, () => ''),
        rpgTitleClient.scenery(campaignId, view.ground, view.seed).catch(() => undefined),
      ]);
      return { view, picture, scenery };
    },
    placeholderData: keepPreviousData,
  });
  const at = isPlaceholderData && data ? data.view : view;
  const shown = useMemo(() => ({ ...at, scenery: data?.scenery }), [at, data]);
  return data ? <DrawnScene view={shown} picture={data.picture} /> : null;
}
