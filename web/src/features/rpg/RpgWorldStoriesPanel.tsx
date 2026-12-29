import { useState } from 'react';
import { errorStatus } from '../../api/errors';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { rpgWorldStoriesClient, type RpgWorldStoriesState } from './api/rpgDirectorClient';
import { BriefForm, DraftCard, draftsRefetch } from './RpgDirectorDrafts';
import { RpgWorldMainStory } from './RpgWorldMainStory';

/**
 * A world's own stories (docs/rpg/design/director-quests.md, Q-35..Q-39): the author writes a brief, may build it on
 * one of the world's secrets and name who gives it, reads the draft whole, edits its text, and saves it into the
 * world. A saved story reaches campaigns created after it, held until its giver is with the hero; it travels with
 * the world's bundle. A story that no longer fits the world's latest version says why.
 */
export function RpgWorldStoriesPanel({ worldId }: { worldId: string }) {
  const queryClient = useQueryClient();
  const key = ['rpg-world-stories', worldId];
  const state = useQuery({
    queryKey: key,
    queryFn: () => rpgWorldStoriesClient.state(worldId),
    refetchInterval: (query) => draftsRefetch((query.state.data as RpgWorldStoriesState | undefined)?.drafts ?? []),
  });
  const act = useMutation({
    mutationFn: (call: () => Promise<unknown>) => call(),
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });
  const [giver, setGiver] = useState('');
  const [secret, setSecret] = useState('');
  const [formKey, setFormKey] = useState(0);  // a new form after each draft is sent
  const page = state.data;
  const secrets = page?.secrets ?? [];
  const chosenSecret = secrets.find((row) => `${row.npc_id}|${row.secret}` === secret);
  const error = act.error ?? state.error;
  if (errorStatus(state.error) === 403) {  // the stories show every person's secret: authors only
    return (
      <section className="rpg-director rpg-world-stories" aria-label="The world's own stories">
        <h3>Stories</h3>
        <p className="rpg-authoring-feedback">Only the world's authors can read and write its stories.</p>
      </section>
    );
  }
  return (
    <section className="rpg-director rpg-world-stories" aria-label="The world's own stories">
      <h3>Stories</h3>
      <RpgWorldMainStory worldId={worldId} />
      <h4>Quests</h4>
      <p className="rpg-authoring-feedback">Quests you write for this world. Each reaches campaigns started after you save it, and travels with the world when it is shared.</p>
      {error ? <p className="rpg-authoring-feedback" role="alert">{String((error as Error).message)}</p> : null}
      {page?.published ? (
        <BriefForm
          busy={act.isPending}
          key={formKey}
          onWrite={(brief, size) => act.mutate(() => rpgWorldStoriesClient.write(worldId, brief, {
            size, ...(giver ? { giver } : {}), ...(chosenSecret ? { secret: { npc_id: chosenSecret.npc_id, secret: chosenSecret.secret } } : {}),
          }), { onSuccess: () => { setFormKey((value) => value + 1); setGiver(''); setSecret(''); } })}
        >
          <label>
            <span>Who gives it</span>
            <select value={giver} onChange={(event) => setGiver(event.currentTarget.value)}>
              <option value="">Let the game master choose</option>
              {(page.people ?? []).map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
            </select>
          </label>
          {secrets.length ? (
            <label>
              <span>About one of the world’s secrets</span>
              <select value={secret} onChange={(event) => setSecret(event.currentTarget.value)}>
                <option value="">None</option>
                {secrets.map((row) => (
                  <option key={`${row.npc_id}|${row.secret}`} value={`${row.npc_id}|${row.secret}`}>{row.name}: {row.secret.slice(0, 80)}</option>
                ))}
              </select>
            </label>
          ) : null}
        </BriefForm>
      ) : null}
      {(page?.drafts ?? []).map((draft) => (
        <DraftCard
          key={draft.draft_id}
          draft={draft}
          actions={{
            busy: act.isPending,
            acceptLabel: 'Save it into the world',
            onAccept: () => act.mutate(() => rpgWorldStoriesClient.save(worldId, draft.draft_id)),
            onEdits: (edits) => act.mutateAsync(() => rpgWorldStoriesClient.edit(worldId, draft.draft_id, edits)),
            onRegenerate: (note) => act.mutate(() => rpgWorldStoriesClient.regenerate(worldId, draft.draft_id, note)),
            onUndo: () => act.mutate(() => rpgWorldStoriesClient.undo(worldId, draft.draft_id)),
            onDiscard: () => {
              if (window.confirm('Discard this draft? It cannot be brought back.')) {
                act.mutate(() => rpgWorldStoriesClient.discard(worldId, draft.draft_id));
              }
            },
            onInsist: (point) => act.mutate(() => rpgWorldStoriesClient.regenerate(worldId, draft.draft_id, draft.note,
              { ...draft.options, insist: [...(draft.options.insist ?? []), point] })),
          }}
        />
      ))}
      {page?.stories?.length ? (
        <ul className="rpg-world-stories-saved" aria-label="Saved stories">
          {page.stories.map((story) => (
            <li key={story.key}>
              <strong>{story.title || story.key}</strong>
              <small> {story.size.chapters > 1 ? `${story.size.chapters} chapters` : 'One chapter'}</small>
              {story.problem ? <p className="rpg-authoring-feedback" role="alert">It no longer fits the world: {story.problem}</p> : null}
              <button className="rpg-secondary-button" disabled={act.isPending} type="button"
                onClick={() => {
                  if (window.confirm(`Remove "${story.title || story.key}" from the world? New campaigns will not have it.`)) {
                    act.mutate(() => rpgWorldStoriesClient.remove(worldId, story.key));
                  }
                }}>Remove</button>
            </li>
          ))}
        </ul>
      ) : page?.published ? <p className="rpg-authoring-feedback">No stories saved yet.</p> : null}
    </section>
  );
}
