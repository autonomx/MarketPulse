import { useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { rpgWorldLibraryClient, type RpgWorldSummary } from './api/rpgWorldLibraryClient';
import { RpgSharedWorldAdoptDialog } from './RpgSharedWorldAdoptDialog';
import { sharedWorldInfo } from './rpgSharedWorld';

/** Getting a world ready to start a campaign from the launcher: adopting a world made elsewhere, and preparing
 * the openings its lore authors when none is published yet. */

export function needsAdoption(world: Pick<RpgWorldSummary, 'metadata'> | undefined): boolean {
  const shared = world ? sharedWorldInfo(world) : undefined;
  return Boolean(shared?.shared && !shared.adopted);
}

/** How many openings the world's lore authors (its opening_scenarios topic). */
export function authoredOpeningCount(topics: ReadonlyArray<{ topic_id: string; content: unknown }> | undefined): number {
  return (topics ?? [])
    .filter((topic) => topic.topic_id === 'opening_scenarios')
    .flatMap((topic) => {
      const content = topic.content && typeof topic.content === 'object' ? topic.content as Record<string, unknown> : {};
      return Array.isArray(content.entities) ? content.entities : [];
    })
    .length;
}

/** A world chosen in the launcher: one made elsewhere is reviewed and adopted first, then ``onReady`` opens it. */
export function useWorldAdoption(worlds: RpgWorldSummary[], onReady: (worldId: string) => void): {
  choose: (worldId: string) => void;
  review: (worldId: string) => void;
  dialog: ReactNode;
} {
  const [worldId, setWorldId] = useState('');
  const world = worlds.find((candidate) => candidate.id === worldId);
  const choose = (id: string) => {
    if (needsAdoption(worlds.find((candidate) => candidate.id === id))) setWorldId(id);
    else onReady(id);
  };
  // On the page itself: the launcher's own dialog would otherwise hold a fixed modal inside it.
  const dialog = world ? createPortal(
    <RpgSharedWorldAdoptDialog
      world={world}
      onAdopted={(id) => { setWorldId(''); onReady(id); }}
      onCancel={() => setWorldId('')}
    />,
    document.body,
  ) : null;
  return { choose, review: setWorldId, dialog };
}

interface RpgWorldOpeningPreparationProps {
  worldId: string;
  adoptionNeeded: boolean;
  openingCount: number;
  onReview: (worldId: string) => void;
}

/** The step a world without a published opening still needs: review and adopt it, or prepare its openings. */
export function RpgWorldOpeningPreparation({ worldId, adoptionNeeded, openingCount, onReview }: RpgWorldOpeningPreparationProps) {
  const queryClient = useQueryClient();
  const [feedback, setFeedback] = useState('');
  const prepare = useMutation({
    mutationFn: () => rpgWorldLibraryClient.prepareOpeningScenariosForLaunch(worldId),
    onSuccess: async (result) => {
      setFeedback(result.status === 'generating'
        ? 'World Forge is preparing this world for launch. Its openings appear here when it is ready.'
        : result.status === 'review_required'
          ? 'World Forge has finished and needs review in Worlds before this world can be published.'
          : '');
      await queryClient.invalidateQueries({ queryKey: ['feature', 'rpg', 'world-library'] });
    },
    onError: (cause) => setFeedback(cause instanceof Error ? cause.message : 'The openings could not be prepared.'),
  });
  if (!adoptionNeeded && !openingCount) return null;
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', marginTop: 12 }}>
      {adoptionNeeded ? (
        <button className="rpg-primary-button" type="button" onClick={() => onReview(worldId)}>Review &amp; adopt</button>
      ) : (
        <button className="rpg-primary-button" type="button" disabled={prepare.isPending} onClick={() => prepare.mutate()}>
          {prepare.isPending ? 'Preparing openings…' : `Prepare ${openingCount} opening${openingCount === 1 ? '' : 's'}`}
        </button>
      )}
      {feedback ? <span role="status" style={{ fontSize: 13, opacity: 0.8 }}>{feedback}</span> : null}
    </div>
  );
}
