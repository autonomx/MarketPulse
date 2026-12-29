/**
 * A creature's portrait in the bestiary (docs/rpg/design/looks.md, Q-286; enemies.md 13, Q-201): drawn by the web's
 * parts kit from a look record. A designed creature's look is chosen by the design model from the closed lists once,
 * when it is first met; every other creature's look is derived from what the world says of it.
 */

import { useQuery } from '@tanstack/react-query';
import { unwrap } from '../../api/http';
import { api } from './api/gateway';
import type { components } from './api/generated';
import { CreatureFigure, creatureLookOf } from './figures/CreatureFigure';
import { usePicture } from './figures/pictures';
import type { RpgBestiaryEntry } from './rpgBestiary';

export type RpgBestiaryPortrait = components['schemas']['RpgBestiaryPortrait'];
type RpgBestiaryPortraitsResponse = components['schemas']['RpgBestiaryPortraitsResponse'];

/** While a portrait is drawn, the page asks again this often. */
const PENDING_REFETCH_MS = 15_000;

export async function getBestiaryPortraits(sessionId: string): Promise<Record<string, RpgBestiaryPortrait>> {
  const response: RpgBestiaryPortraitsResponse = await unwrap(api.GET('/api/rpg/sessions/{session_id}/bestiary/portraits', {
    params: { path: { session_id: sessionId } },
  }));
  return response.portraits ?? {};
}

/** The portraits of the creatures met, asked for again when the creatures met change, and while one is drawn. */
export function useBestiaryPortraits(sessionId: string | undefined, metKey: string) {
  return useQuery({
    queryKey: ['rpg-bestiary-portraits', sessionId, metKey],
    queryFn: () => getBestiaryPortraits(sessionId as string),
    enabled: Boolean(sessionId) && metKey.length > 0,
    refetchInterval: (query) => {
      const portraits = (query.state.data as Record<string, RpgBestiaryPortrait> | undefined) ?? {};
      return Object.values(portraits).some((row) => row.status === 'pending') ? PENDING_REFETCH_MS : false;
    },
  });
}

/** A creature's figure: its painted picture in a painted world once one is ready; else its designed look once the
 * model has chosen one, else the look the view derives from what the world says of it. While a design is chosen the
 * derived figure shows, marked as waiting. Nothing when it has none of them. */
export function CreaturePortrait({ entry, portrait }: { entry: RpgBestiaryEntry; portrait: RpgBestiaryPortrait | undefined }) {
  const picture = usePicture(`creature:${entry.id}`);
  if (picture) return <img alt={entry.name} className="rpg-bestiary-portrait" loading="lazy" src={picture} />;
  const designed = portrait?.status === 'ready' ? creatureLookOf(portrait.look) : null;
  const look = designed ?? entry.look;
  if (!look) return null;
  const pending = portrait?.status === 'pending';
  return (
    <CreatureFigure className={`rpg-bestiary-portrait${pending ? ' rpg-bestiary-portrait-pending' : ''}`}
      label={pending ? `${entry.name} (its portrait is being designed)` : entry.name}
      look={look} seed={entry.id} terrain={entry.terrains[0]} />
  );
}
