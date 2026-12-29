/**
 * The World Forge's Images page (docs/rpg/design/looks.md, "Painted mode"): the image model and the choice of pictures
 * on top, then a tab for each kind of picture, all with the same bar and tiles.
 */

import { useState } from 'react';
import { RpgWorldCampaignPictures } from './RpgWorldCampaignPictures';
import { RpgWorldImageSetup } from './RpgWorldImageSetup';
import { RpgWorldMapPaint } from './RpgWorldMapPaint';
import { RpgWorldOwnImages } from './RpgWorldOwnImages';
import { isUnderWay, useCampaignPictures, useMapPaint, useWorldImages } from './rpgWorldPictures';
import { useRpgImageModel } from './useRpgImageModel';
import './RpgWorldImagesPanel.css';

type ImagesTab = 'world' | 'campaigns' | 'maps';

export function RpgWorldImagesPanel({ worldId }: { worldId: string }) {
  const [tab, setTab] = useState<ImagesTab>('world');
  const own = useWorldImages(worldId).data?.targets ?? [];
  const met = useCampaignPictures(worldId).data?.targets ?? [];
  const maps = useMapPaint(worldId).data?.targets ?? [];
  const isPainting = [...own, ...met, ...maps].some(isUnderWay);
  const model = useRpgImageModel(isPainting);
  const tabs: Array<{ id: ImagesTab; label: string }> = [
    { id: 'world', label: `World images (${own.length})` },
    { id: 'campaigns', label: `Met in campaigns (${met.length})` },
    { id: 'maps', label: `Painted maps (${maps.length})` },
  ];

  return (
    <section aria-label="World images" className="rpg-authoring-page rpg-world-images-panel">
      <div className="rpg-authoring-page-heading">
        <div><p className="eyebrow">Presentation assets</p><h2>Images</h2><p>Load the image model, then generate. Each image is used as soon as it is ready; you can swap or drop any of them.</p></div>
      </div>
      <RpgWorldImageSetup isPainting={isPainting} model={model} worldId={worldId} />
      <div aria-label="Kinds of picture" className="rpg-tabs" role="tablist">
        {tabs.map(({ id, label }) => (
          <button aria-controls="rpg-world-images-tab" aria-selected={tab === id} className={tab === id ? 'active' : ''}
            id={`rpg-world-images-tab-${id}`} key={id} onClick={() => setTab(id)} role="tab" type="button">{label}</button>
        ))}
      </div>
      <div aria-labelledby={`rpg-world-images-tab-${tab}`} className="rpg-world-images-tab" id="rpg-world-images-tab" role="tabpanel">
        {tab === 'world' ? <RpgWorldOwnImages model={model} worldId={worldId} /> : null}
        {tab === 'campaigns' ? <RpgWorldCampaignPictures model={model} worldId={worldId} /> : null}
        {tab === 'maps' ? <RpgWorldMapPaint model={model} worldId={worldId} /> : null}
      </div>
    </section>
  );
}
