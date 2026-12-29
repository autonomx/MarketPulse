/**
 * "Met in your campaigns" on the World Forge's Images page (docs/rpg/design/looks.md, "Painted mode"; Q-287 to
 * Q-291). In a painted world, what its campaigns' heroes have met (people, creatures, item kinds) waits here to be
 * painted; painting runs only when the owner presses the button, never during play. Until a picture is ready, play
 * shows the drawing.
 */

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { unwrap } from '../../api/http';
import { api } from './api/gateway';
import { DrawnInPlay } from './RpgWorldDrawnInPlay';
import { RpgWorldPicturesBar } from './RpgWorldPicturesBar';
import { RpgPictureButton, RpgWorldPictureTile } from './RpgWorldPictureTile';
import { campaignPicturesKey, isUnpainted, pictureName, picturesCount, pictureStatus, useCampaignPictures, type CampaignPictureTarget } from './rpgWorldPictures';
import type { RpgImageModel } from './useRpgImageModel';
import './RpgWorldCampaignPictures.css';

const THING_WORDS: Record<string, string> = { creature: 'Creature', person: 'Person', item: 'Item' };

const noteOf = (row: CampaignPictureTarget) => [THING_WORDS[row.target_type] ?? row.target_type, row.metadata.campaign_title]
  .filter((word) => typeof word === 'string' && word).join(' · ');

interface RpgWorldCampaignPicturesProps {
  worldId: string;
  /** The image model to paint with. */
  model: RpgImageModel;
}

export function RpgWorldCampaignPictures({ worldId, model }: RpgWorldCampaignPicturesProps) {
  const queryClient = useQueryClient();
  const [feedback, setFeedback] = useState('');
  const query = useCampaignPictures(worldId);
  const paint = useMutation({
    mutationFn: (targetIds: string[]) => unwrap(api.POST('/api/rpg/worlds/{world_id}/campaign-images/generate', {
      params: { path: { world_id: worldId } }, body: { target_ids: targetIds, ...(model.provider ? { provider_id: model.provider } : {}) },
    })),
    onMutate: () => setFeedback(''),
    onSuccess: async (result) => {
      setFeedback(`${picturesCount(result.jobs.length)} in line to be painted.`);
      await queryClient.invalidateQueries({ queryKey: campaignPicturesKey(worldId) });
    },
    onError: (cause) => setFeedback(cause instanceof Error ? cause.message : 'Painting could not start.'),
  });

  const targets = query.data?.targets ?? [];
  const waiting = targets.filter(isUnpainted);
  const isBlocked = !model.isReady || paint.isPending;
  return (
    <section aria-label="Met in your campaigns" className="rpg-world-campaign-pictures">
      {query.isPending ? <p>Reading what your campaigns have met…</p> : null}
      {query.isError ? <p className="rpg-world-catalog-error">Unable to read what your campaigns have met.</p> : null}
      {query.data && !targets.length ? (
        <p>Nothing here yet. The people, creatures and items your heroes meet in this world’s campaigns gather here, ready to be painted.</p>
      ) : null}
      {targets.length ? (
        <>
          <RpgWorldPicturesBar feedback={feedback} model={model} rows={targets} actions={(
            <button className="rpg-primary-button" disabled={!waiting.length || isBlocked} onClick={() => paint.mutate(waiting.map((row) => row.target_id))} type="button">
              {paint.isPending ? 'Sending…' : `Generate ${picturesCount(waiting.length)}`}
            </button>
          )} />
          {query.data?.mode === 'drawn' ? <DrawnInPlay what="these pictures" worldId={worldId} /> : null}
          <ul aria-label="Met in your campaigns" className="rpg-picture-grid rpg-picture-grid-small">
            {targets.map((row) => (
              <li key={row.target_id}>
                <RpgWorldPictureTile assetId={row.active_asset_id} error={row.error} name={pictureName(row)} note={noteOf(row)} status={pictureStatus(row)}>
                  <RpgPictureButton hasPicture={Boolean(row.active_asset_id)} isDisabled={isBlocked} name={pictureName(row)}
                    onPress={() => paint.mutate([row.target_id])} status={pictureStatus(row)} />
                </RpgWorldPictureTile>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </section>
  );
}
