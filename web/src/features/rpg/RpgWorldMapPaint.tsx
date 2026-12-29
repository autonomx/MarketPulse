/**
 * The World Forge's painted maps (docs/rpg/design/maps.md, "Painted maps"; Q-300 to Q-303). The code draws every map;
 * in a painted world, two kinds of picture may go under the drawing, each painted only when the owner asks here:
 * a surface per kind of ground (sea, forest, a town's street, a room's planks), tiled into the drawn shapes; and a
 * backdrop per world and region map, painted from the drawn map itself (rendered here and sent as the painter's
 * guide), under the drawn roads, places and names. Until a picture is ready, and in a drawn world, maps are drawn.
 */

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { unwrap } from '../../api/http';
import { uploadBinary } from '../../api/transport';
import { api } from './api/gateway';
import { rpgWorldAtlasClient } from './api/rpgWorldAtlasClient';
import { guideImage } from './mapArt/mapGuide';
import { DrawnInPlay } from './RpgWorldDrawnInPlay';
import { RpgWorldPicturesBar } from './RpgWorldPicturesBar';
import { RpgPictureButton, RpgWorldPictureTile } from './RpgWorldPictureTile';
import { isUnpainted, mapPaintKey, pictureName, picturesCount, pictureStatus, useMapPaint, type MapPaintTarget } from './rpgWorldPictures';
import type { RpgImageModel } from './useRpgImageModel';
import './RpgWorldMapPaint.css';

const LEVEL_WORDS: Record<string, string> = { terrain: 'World and regions', settlement: 'Towns', interior: 'Rooms and sites' };

const isBackdrop = (row: MapPaintTarget) => row.target_type === 'backdrop';
const paintSize = (row: MapPaintTarget): [number, number] => {
  const size = row.metadata.paint_size;
  return Array.isArray(size) && size.length === 2 ? [Number(size[0]), Number(size[1])] : [1024, 768];
};

/** The drawn map uploaded as the painter's guide: its image reference's asset id. */
export async function uploadGuide(worldId: string, row: MapPaintTarget): Promise<string> {
  const preview = await rpgWorldAtlasClient.preview(worldId, row.entity_id, 'adopted');
  if (!preview.definition) throw new Error(`The map of ${pictureName(row)} could not be drawn.`);
  const [width, height] = paintSize(row);
  const image = await guideImage(preview.definition, width, height);
  const uploaded = await uploadBinary<{ asset: { id: string } }>('/api/image-generation/references', image, {
    contentType: 'image/png', query: { filename: `map-guide-${row.entity_id.replace(/[^a-zA-Z0-9_-]/g, '-')}.png` },
  });
  return uploaded.asset.id;
}

interface RpgWorldMapPaintProps {
  worldId: string;
  /** The image model to paint with. */
  model: RpgImageModel;
}

export function RpgWorldMapPaint({ worldId, model }: RpgWorldMapPaintProps) {
  const queryClient = useQueryClient();
  const [feedback, setFeedback] = useState('');
  const query = useMapPaint(worldId);
  const paint = useMutation({
    // A backdrop is painted from its drawn map, so each one named goes with it.
    mutationFn: async (rows: MapPaintTarget[]) => {
      const guides: Record<string, string> = {};
      for (const row of rows.filter(isBackdrop)) guides[row.target_id] = await uploadGuide(worldId, row);
      return unwrap(api.POST('/api/rpg/worlds/{world_id}/map-paint/generate', {
        params: { path: { world_id: worldId } },
        body: {
          target_ids: rows.map((row) => row.target_id),
          ...(Object.keys(guides).length ? { guides } : {}),
          ...(model.provider ? { provider_id: model.provider } : {}),
        },
      }));
    },
    onMutate: () => setFeedback(''),
    onSuccess: async (result) => {
      setFeedback(`${picturesCount(result.jobs.length)} in line to be painted.`);
      await queryClient.invalidateQueries({ queryKey: mapPaintKey(worldId) });
    },
    onError: (cause) => setFeedback(cause instanceof Error ? cause.message : 'Painting could not start.'),
  });

  const rows = query.data?.targets ?? [];
  const surfaces = rows.filter((row) => !isBackdrop(row));
  const backdrops = rows.filter(isBackdrop);
  const isBlocked = !model.isReady || paint.isPending;
  const tiles = (shown: MapPaintTarget[]) => shown.map((row) => {
    const isSending = paint.isPending && paint.variables.some((one) => one.target_id === row.target_id);
    return (
      <li key={row.target_id}>
        <RpgWorldPictureTile assetId={row.active_asset_id} error={row.error} name={pictureName(row)} status={pictureStatus(row)}>
          <RpgPictureButton busyWords={isSending ? 'Sending…' : ''} hasPicture={Boolean(row.active_asset_id)} name={pictureName(row)}
            isDisabled={isBlocked || (isBackdrop(row) && !model.followsDrawings)} onPress={() => paint.mutate([row])} status={pictureStatus(row)} />
        </RpgWorldPictureTile>
      </li>
    );
  });
  const waitingSurfaces = surfaces.filter(isUnpainted);
  const waitingBackdrops = backdrops.filter(isUnpainted);
  return (
    <section aria-label="Painted maps" className="rpg-world-map-paint">
      <RpgWorldPicturesBar feedback={feedback} model={model} rows={rows} actions={(
        <>
          <button className="rpg-primary-button" disabled={!waitingSurfaces.length || isBlocked} onClick={() => paint.mutate(waitingSurfaces)} type="button">
            Generate {picturesCount(waitingSurfaces.length, 'ground texture')}
          </button>
          {backdrops.length ? (
            <button className="rpg-secondary-button" disabled={!waitingBackdrops.length || isBlocked || !model.followsDrawings} onClick={() => paint.mutate(waitingBackdrops)} type="button">
              Generate {picturesCount(waitingBackdrops.length, 'whole map')}
            </button>
          ) : null}
        </>
      )} />
      {query.data?.mode === 'drawn' ? <DrawnInPlay what="these painted maps" worldId={worldId} /> : null}
      {query.isPending ? <p>Reading the world’s maps…</p> : null}
      {query.isError ? <p className="rpg-world-catalog-error">Unable to read the world’s painted maps.</p> : null}
      {backdrops.length ? (
        <>
          <div>
            <h3>Whole maps</h3>
            <p>
              {model.followsDrawings
                ? 'The world and each region, painted from the drawn map. Roads, places and names are still drawn on top.'
                : 'These are painted from the drawn map, which this image model can’t do. Choose FLUX.2 klein at the top of the page for them.'}
            </p>
          </div>
          <ul aria-label="Whole maps" className="rpg-picture-grid">{tiles(backdrops)}</ul>
        </>
      ) : null}
      {surfaces.length ? (
        <div>
          <h3>Ground textures</h3>
          <p>What each kind of ground looks like. One picture fills every place of its kind on the drawn maps.</p>
        </div>
      ) : null}
      {Object.entries(LEVEL_WORDS).map(([level, words]) => {
        const shown = surfaces.filter((row) => row.metadata.level === level);
        return shown.length ? (
          <div className="rpg-world-map-paint-level" key={level}>
            <h4>{words}</h4>
            <ul aria-label={`Ground textures: ${words}`} className="rpg-picture-grid rpg-picture-grid-small">{tiles(shown)}</ul>
          </div>
        ) : null;
      })}
    </section>
  );
}
