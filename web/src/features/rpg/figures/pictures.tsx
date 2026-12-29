/**
 * Painted pictures in play (docs/rpg/design/looks.md, "Painted mode"; Q-284, Q-287 to Q-291). In a painted world the
 * server serves each ready image by thing (`creature:{id}`, `person:{id}`, `item:{kind}:{material}`); a figure shows
 * its image where one is ready and its drawing otherwise. A drawn world, or a campaign with no world, has none.
 * The hero is shown as their player chose, in either ("A picture of the player's own", Q-1127).
 */

import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { unwrap } from '../../../api/http';
import { api } from '../api/gateway';
import { useRpgHeroPicture } from '../useRpgHeroPicture';
import { personLookOf, type PersonLook } from './PersonFigure';

const NO_PICTURES: Record<string, string> = {};
const PicturesContext = createContext<Record<string, string>>(NO_PICTURES);

const HERO = 'player';
const HERO_KEY = `person:${HERO}`;
/** The face the player chose for their hero's drawing, and the world's own painting of them. */
interface HeroAsChosen { face: Record<string, string>; worldPainting: string }
const HeroContext = createContext<HeroAsChosen>({ face: {}, worldPainting: '' });

/** The asset's address, as the World Forge's images are served. */
export const pictureUrl = (assetId: string) => `/api/assets/${encodeURIComponent(assetId)}/file`;

async function getSessionPictures(sessionId: string): Promise<Record<string, string>> {
  const response = await unwrap(api.GET('/api/rpg/sessions/{session_id}/images', { params: { path: { session_id: sessionId } } }));
  return response.mode === 'painted' ? response.images : NO_PICTURES;
}

/** The campaign's painted pictures, for every figure inside. Asked once a campaign is open, and again after a while
 * (an owner may paint in the World Forge meanwhile); never in the way of play. */
export function RpgPicturesProvider({ children, sessionId }: { children: ReactNode; sessionId: string }) {
  const pictures = useQuery({
    queryKey: ['rpg-session-pictures', sessionId],
    queryFn: () => getSessionPictures(sessionId),
    enabled: sessionId.length > 0,
    staleTime: 60_000,
  });
  const chosen = useRpgHeroPicture(sessionId);
  const ofWorld = pictures.data ?? NO_PICTURES;
  const images = useMemo(() => {
    if (!chosen?.shown) return ofWorld;
    const { [HERO_KEY]: worldPainting, ...others } = ofWorld;
    const shown = chosen.shown === 'picture' ? chosen.picture || worldPainting : '';
    return shown ? { ...others, [HERO_KEY]: shown } : others;
  }, [chosen, ofWorld]);
  const hero = useMemo(() => ({ face: chosen?.face ?? {}, worldPainting: ofWorld[HERO_KEY] ?? '' }), [chosen, ofWorld]);
  return (
    <PicturesContext.Provider value={images}>
      <HeroContext.Provider value={hero}>{children}</HeroContext.Provider>
    </PicturesContext.Provider>
  );
}

/** Given pictures, for a view that is no campaign's: the World Forge's preview of its painted maps. */
export function RpgPicturesValue({ children, images }: { children: ReactNode; images: Record<string, string> }) {
  return <PicturesContext.Provider value={images}>{children}</PicturesContext.Provider>;
}

/** Every painted picture ready, by thing (asset ids): for a drawing that looks up several at once. */
export function usePictures(): Record<string, string> {
  return useContext(PicturesContext);
}

/** The world's own painting of the hero (its asset id), shown now or not; "" without one. */
export const useWorldPaintingOfHero = (): string => useContext(HeroContext).worldPainting;

/** How someone is drawn: as they look, and the hero with the face their player chose. */
export function useDrawnLook(seed: string, look: PersonLook | undefined): PersonLook | undefined {
  const { face } = useContext(HeroContext);
  if (!look || seed !== HERO || !Object.keys(face).length) return look;
  return personLookOf({ ...look, hair_colour: look.hairColour, ...face }) ?? look;
}

/** The painted picture's address for a thing, when its world is painted and one is ready. */
export function usePicture(key: string): string | undefined {
  const assetId = useContext(PicturesContext)[key];
  return assetId ? pictureUrl(assetId) : undefined;
}
