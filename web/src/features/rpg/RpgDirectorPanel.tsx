import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { rpgDirectorClient, type RpgDirectorCampaignState } from './api/rpgDirectorClient';
import { BriefForm, DraftCard, draftsRefetch } from './RpgDirectorDrafts';

/** A campaign's drafts and its open director quests' whole stories, checked again while one is moving. */
export function useDirector(sessionId: string | undefined) {
  return useQuery({
    queryKey: ['rpg-director', sessionId],
    queryFn: () => rpgDirectorClient.campaign(sessionId as string),
    enabled: Boolean(sessionId),
    refetchInterval: (query) => {
      const drafts = (query.state.data as RpgDirectorCampaignState | undefined)?.drafts ?? [];
      return draftsRefetch(drafts);
    },
  });
}

/**
 * A player's own quest (docs/rpg/design/director-quests.md): they write what it is about and how long it is, the game
 * master writes it whole, and they read it (or keep it sealed), write it again with a note, and accept it. Accepted,
 * it joins their quests on the next turn and begins when the one who gives it is with the hero.
 */
export function RpgDirectorPanel({ sessionId }: { sessionId: string }) {
  const queryClient = useQueryClient();
  const state = useDirector(sessionId);
  const [open, setOpen] = useState(false);
  const [sealed, setSealed] = useState(false);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['rpg-director', sessionId] });
  const act = useMutation({
    mutationFn: (call: () => Promise<unknown>) => call(),
    onSettled: refresh,
  });
  const drafts = (state.data?.drafts ?? []).filter((draft) => draft.status !== 'accepted');
  const inProgress = drafts.length > 0;  // one draft at a time, until it is accepted or discarded
  const error = act.error ?? state.error;
  const full = (state.data?.under_way ?? 0) >= (state.data?.limit ?? Infinity);
  return (
    <section className="rpg-director" aria-label="Your own quests">
      {!open && !inProgress && full ? (
        <p className="rpg-authoring-feedback">You have {state.data?.limit} stories under way; set one aside or finish one before writing another.</p>
      ) : null}
      {!open && !inProgress && !full ? (
        <button className="rpg-secondary-button" type="button" onClick={() => setOpen(true)}>Write a quest</button>
      ) : null}
      {open && !inProgress ? (
        <BriefForm
          busy={act.isPending}
          onWrite={(brief, size) => act.mutate(() => rpgDirectorClient.write(sessionId, brief, { size, sealed }), { onSuccess: () => { setOpen(false); setSealed(false); } })}
        >
          <label className="rpg-director-sealed">
            <input checked={sealed} type="checkbox" onChange={(event) => setSealed(event.currentTarget.checked)} />
            <span>Keep it sealed: see only its premise and first stage, and let the rest surprise you</span>
          </label>
          <button type="button" onClick={() => setOpen(false)}>Cancel</button>
        </BriefForm>
      ) : null}
      {error ? <p className="rpg-authoring-feedback" role="alert">{String((error as Error).message)}</p> : null}
      {drafts.map((draft) => (
        <DraftCard
          key={draft.draft_id}
          draft={draft}
          actions={{
            busy: act.isPending,
            acceptLabel: 'Accept: add it to my quests',
            onAccept: () => act.mutate(() => rpgDirectorClient.accept(sessionId, draft.draft_id)),
            onRegenerate: (note) => act.mutate(() => rpgDirectorClient.regenerate(sessionId, draft.draft_id, note)),
            onUndo: () => act.mutate(() => rpgDirectorClient.undo(sessionId, draft.draft_id)),
            onDiscard: () => {
              if (window.confirm('Discard this draft? It cannot be brought back.')) {
                act.mutate(() => rpgDirectorClient.discard(sessionId, draft.draft_id));
              }
            },
            onInsist: (point) => act.mutate(() => rpgDirectorClient.regenerate(sessionId, draft.draft_id, draft.note,
              { ...draft.options, insist: [...(draft.options.insist ?? []), point] })),
          }}
        />
      ))}
    </section>
  );
}
