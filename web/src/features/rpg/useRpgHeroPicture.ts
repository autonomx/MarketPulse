import { useQuery } from '@tanstack/react-query';
import { rpgHeroPictureClient, type RpgHeroPicture } from './api/rpgHeroPictureClient';

const ASKED_EVERY_MS = 3_000;

export const heroPictureKey = (sessionId: string) => ['feature', 'rpg', 'hero-picture', sessionId];
export const isBeingPainted = (picture: RpgHeroPicture | undefined) => picture?.state === 'queued' || picture?.state === 'painting';

/** What the player chose for their hero, asked again while a painting is on its way. Never in the way of play: without
 * an answer the hero is shown as the world has them. */
export function useRpgHeroPicture(sessionId: string): RpgHeroPicture | undefined {
  return useQuery({
    queryKey: heroPictureKey(sessionId),
    queryFn: () => rpgHeroPictureClient.picture(sessionId),
    enabled: sessionId.length > 0,
    staleTime: 60_000,
    refetchInterval: (query) => (isBeingPainted(query.state.data) ? ASKED_EVERY_MS : false),
    retry: false,
  }).data;
}
