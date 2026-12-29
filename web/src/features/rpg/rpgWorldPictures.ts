/** What a world's pictures are read and said by: the Images page's tabs share these. */

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { unwrap } from '../../api/http';
import { api } from './api/gateway';
import type { components } from './api/generated';
import { rpgWorldImageClient } from './api/rpgWorldImageClient';
import { humanize } from './rpgValues';

type CampaignImages = components['schemas']['RpgCampaignImagesResponse'];
type MapPaint = components['schemas']['RpgMapPaintResponse'];
export type PictureMode = CampaignImages['mode'];
export type MapPaintTarget = MapPaint['targets'][number];
export type CampaignPictureTarget = CampaignImages['targets'][number];

/** Where a picture stands, in the page's words. */
export const PICTURE_STATUS_WORDS: Record<string, string> = {
  missing: 'Not made yet', stale: 'Out of date', failed: 'Failed', queued: 'In line', generating: 'Being painted…', ready: 'Ready',
  rejected: 'Not used',
};

/** While a picture is painted, a list asks again this often. */
const PAINTING_REFETCH_MS = 10_000;
const OWN_REFETCH_MS = 3_000;

export type PictureRow = { status: string; review_state: string };
/** A rejected picture stays 'ready' on the server, its job having finished; here it is one not used. */
export const pictureStatus = (row: PictureRow) => (row.status === 'ready' && row.review_state === 'rejected' ? 'rejected' : row.status);
/** Whether a picture has still to be painted, or painted again. */
export const isUnpainted = (row: { status: string }) => ['missing', 'stale', 'failed'].includes(row.status);
/** Whether a picture was sent to be painted and isn't there yet. */
export const isUnderWay = (row: { status: string }) => row.status === 'queued' || row.status === 'generating';

/** A picture's name: what it shows, as a title. */
export function pictureName(row: { metadata: Record<string, unknown>; entity_id: string }): string {
  const name = typeof row.metadata.entity_name === 'string' && row.metadata.entity_name ? row.metadata.entity_name : row.entity_id;
  return name.charAt(0).toUpperCase() + name.slice(1);
}

/** What kind of thing a picture shows, as people say it. */
export const pictureKind = (kind: string) => (kind === 'npc' ? 'Person' : humanize(kind));

export const picturesCount = (count: number, word = 'image') => `${count} ${word}${count === 1 ? '' : 's'}`;

export const worldImagesKey = (worldId: string) => ['feature', 'rpg', 'world-image-targets', worldId];
export const campaignPicturesKey = (worldId: string) => ['feature', 'rpg', 'world-campaign-images', worldId];
export const mapPaintKey = (worldId: string) => ['feature', 'rpg', 'world-map-paint', worldId];

/** The world's own images: its cover, places, people and things. */
export function useWorldImages(worldId: string) {
  return useQuery({
    queryKey: worldImagesKey(worldId),
    queryFn: () => rpgWorldImageClient.list(worldId),
    refetchInterval: (state) => (state.state.data?.targets.some(isUnderWay) ? OWN_REFETCH_MS : false),
  });
}

/** What the world's campaigns have met, and whether its pictures are drawn or painted. */
export function useCampaignPictures(worldId: string) {
  return useQuery({
    queryKey: campaignPicturesKey(worldId),
    queryFn: async (): Promise<CampaignImages> => unwrap(api.GET('/api/rpg/worlds/{world_id}/campaign-images', {
      params: { path: { world_id: worldId } },
    })),
    refetchInterval: (state) => (state.state.data?.targets.some(isUnderWay) ? PAINTING_REFETCH_MS : false),
  });
}

/** The surfaces and backdrops the world's maps may be painted with. */
export function useMapPaint(worldId: string) {
  return useQuery({
    queryKey: mapPaintKey(worldId),
    queryFn: async (): Promise<MapPaint> => unwrap(api.GET('/api/rpg/worlds/{world_id}/map-paint', {
      params: { path: { world_id: worldId } },
    })),
    refetchInterval: (state) => (state.state.data?.targets.some(isUnderWay) ? PAINTING_REFETCH_MS : false),
  });
}

/** Chooses whether the world's campaigns show drawn or painted pictures. */
export function useSetPictureMode(worldId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (mode: PictureMode) => unwrap(api.PUT('/api/rpg/worlds/{world_id}/pictures', {
      params: { path: { world_id: worldId } }, body: { mode },
    })),
    onSuccess: () => Promise.all([
      queryClient.invalidateQueries({ queryKey: campaignPicturesKey(worldId) }),
      queryClient.invalidateQueries({ queryKey: mapPaintKey(worldId) }),
    ]),
  });
}

/** Why pictures failed, in words: the reason most of them share. `errors` are their last attempts' errors. */
export function whyPicturesFailed(errors: Array<Record<string, unknown> | undefined>): string {
  const counts = new Map<string, number>();
  for (const error of errors) {
    const words = pictureErrorWords(error);
    if (words) counts.set(words, (counts.get(words) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
}

export function pictureErrorWords(error: Record<string, unknown> | undefined): string {
  const message = typeof error?.message === 'string' ? error.message : '';
  const text = `${typeof error?.code === 'string' ? error.code : ''} ${message}`.trim();
  if (!text) return '';
  if (text.includes('model_unavailable') || text.includes('model_unloaded')) return 'The image model wasn’t loaded.';
  if (text.includes('image_service_unreachable') || text.includes('image_service_not_configured')) return 'The image service wasn’t running.';
  if (text.includes('memory')) return 'There wasn’t enough free video memory.';
  return message || text;
}
