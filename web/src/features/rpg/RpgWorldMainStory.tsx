import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './api/gateway';
import type { components } from './api/generated';

type MainStoryPage = components['schemas']['RpgWorldMainStoryResponse'];
interface Choice { id: string; name?: string; title?: string; kind?: string }

function choices(page: MainStoryPage | undefined, key: 'forces' | 'quests' | 'facts'): Choice[] {
  const rows = (page?.choices as Record<string, unknown> | undefined)?.[key];
  return Array.isArray(rows) ? rows.filter((row): row is Choice => typeof (row as Choice)?.id === 'string') : [];
}

function refusal(cause: unknown): string {
  const detail = (cause as { detail?: { error?: unknown } } | undefined)?.detail;
  const error = typeof detail?.error === 'string' ? detail.error : '';
  return error.replace(/^main_story_refused:/, '') || 'The main story could not be saved.';
}

interface Draft {
  title: string;
  premise: string;
  question: string;
  force: string;
  aims: string;
  hiddenAims: string;
  opening: string[];
  epicFacts: string[];
  tone: string;
}

const OPENING_MOST = 10; // the server's limit, as for the epic facts
const EPIC_MOST = 10;

const EMPTY: Draft = { title: '', premise: '', question: '', force: '', aims: '', hiddenAims: '', opening: [], epicFacts: [], tone: '' };

function draftOf(saved: Record<string, unknown> | null | undefined): Draft {
  if (!saved) return EMPTY;
  const force = (saved.force ?? {}) as Record<string, unknown>;
  const list = (value: unknown) => (Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []);
  return {
    title: String(saved.title ?? ''), premise: String(saved.premise ?? ''), question: String(saved.question ?? ''),
    force: String(force.id ?? ''), aims: String(force.aims ?? ''), hiddenAims: String(force.hidden_aims ?? ''),
    opening: list(saved.opening), epicFacts: list(saved.epic_facts), tone: String(saved.tone ?? ''),
  };
}

/**
 * A world's main story (docs/rpg/design/main-story.md, "What the world's author writes"): the title, premise and
 * question, the force behind it, the opening quests that play as its prologue, and the epic facts its finale may set.
 * Saved into the world, it begins the main story of campaigns started after it; the game master writes its acts.
 */
export function RpgWorldMainStory({ worldId }: { worldId: string }) {
  const queryClient = useQueryClient();
  const key = ['rpg-world-main-story', worldId];
  const state = useQuery({
    queryKey: key,
    queryFn: async () => {
      const { data, error } = await api.GET('/api/rpg/worlds/{world_id}/main-story', { params: { path: { world_id: worldId } } });
      if (error) throw new Error('The main story could not be read.');
      return data as MainStoryPage;
    },
  });
  const page = state.data;
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [feedback, setFeedback] = useState('');
  useEffect(() => setDraft(draftOf(page?.main_story as Record<string, unknown> | null | undefined)), [page?.main_story]);
  const forces = choices(page, 'forces');
  const quests = choices(page, 'quests');
  const facts = choices(page, 'facts');

  const save = useMutation({
    mutationFn: async () => {
      const { error } = await api.PUT('/api/rpg/worlds/{world_id}/main-story', {
        params: { path: { world_id: worldId } },
        body: {
          title: draft.title.trim(), premise: draft.premise.trim(), question: draft.question.trim(),
          force: { id: draft.force, aims: draft.aims.trim(), hidden_aims: draft.hiddenAims.trim() },
          opening: draft.opening, epic_facts: draft.epicFacts, tone: draft.tone.trim(),
        },
      });
      if (error) throw new Error(refusal(error));
    },
    onSuccess: () => setFeedback('Saved. Campaigns started from now on begin with this story.'),
    onError: (cause) => setFeedback(cause instanceof Error ? cause.message : 'The main story could not be saved.'),
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });
  // World Forge drafts one from the world's lore (Q-98): it fills the form, unsaved, for the author to accept or edit.
  const propose = useMutation({
    mutationFn: async () => {
      const { data, error } = await api.POST('/api/rpg/worlds/{world_id}/main-story/proposal', { params: { path: { world_id: worldId } } });
      if (error) throw new Error('World Forge could not draft a main story now.');
      return data as MainStoryPage;
    },
    onSuccess: (drafted) => {
      if (drafted.proposal) {
        setDraft(draftOf(drafted.proposal as Record<string, unknown>));
        setFeedback('A draft from the world\'s lore. Edit it as you like, then save it, or leave it.');
      } else {
        setFeedback(`No draft fit the world${drafted.refused ? `: ${drafted.refused}` : ''}.`);
      }
    },
    onError: (cause) => setFeedback(cause instanceof Error ? cause.message : 'World Forge could not draft a main story now.'),
  });
  const remove = useMutation({
    mutationFn: async () => {
      const { error } = await api.DELETE('/api/rpg/worlds/{world_id}/main-story', { params: { path: { world_id: worldId } } });
      if (error) throw new Error('The main story could not be removed.');
    },
    onSuccess: () => setFeedback('Removed. New campaigns have no main story unless the player writes one.'),
    onError: (cause) => setFeedback(cause instanceof Error ? cause.message : 'The main story could not be removed.'),
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });

  if (state.isError) return <p className="rpg-authoring-feedback" role="alert">The main story could not be read.</p>;
  if (!page?.published) return null;
  const set = (change: Partial<Draft>) => setDraft((current) => ({ ...current, ...change }));
  const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((item) => item !== id) : [...list, id]);
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFeedback('');
    save.mutate();
  };
  const busy = save.isPending || remove.isPending || propose.isPending;

  return (
    <section className="rpg-world-main-story" aria-label="Main story">
      <h4>Main story</h4>
      <p className="rpg-authoring-feedback">
        The story every campaign of this world begins with. You write where it starts and what it asks; the game master
        writes its acts as the hero plays. A player may write their own premise instead when they start a campaign.
      </p>
      {page.problem ? <p className="rpg-authoring-feedback" role="alert">It no longer fits the world: {page.problem}</p> : null}
      <form onSubmit={submit}>
        <label><span>Title</span><input value={draft.title} maxLength={120} onChange={(event) => set({ title: event.currentTarget.value })} /></label>
        <label><span>Premise</span><textarea value={draft.premise} maxLength={600} rows={3} onChange={(event) => set({ premise: event.currentTarget.value })} /></label>
        <label><span>Question</span><input value={draft.question} maxLength={300} onChange={(event) => set({ question: event.currentTarget.value })} /></label>
        <label>
          <span>The force behind it</span>
          <select value={draft.force} onChange={(event) => set({ force: event.currentTarget.value })}>
            <option value="">Choose one of the world's factions, people or pressures</option>
            {forces.map((force) => <option key={force.id} value={force.id}>{force.name ?? force.id} ({force.kind})</option>)}
          </select>
        </label>
        <label><span>What it wants</span><input value={draft.aims} maxLength={300} onChange={(event) => set({ aims: event.currentTarget.value })} /></label>
        <label>
          <span>What it hides (its hidden aims)</span>
          <input value={draft.hiddenAims} maxLength={300} onChange={(event) => set({ hiddenAims: event.currentTarget.value })} />
        </label>
        {quests.length ? (
          <fieldset>
            <legend>Opening quests (its prologue, at most {OPENING_MOST})</legend>
            {quests.map((quest) => (
              <label key={quest.id} className="rpg-world-main-story-check">
                <input type="checkbox" checked={draft.opening.includes(quest.id)}
                  disabled={!draft.opening.includes(quest.id) && draft.opening.length >= OPENING_MOST} onChange={() => set({ opening: toggle(draft.opening, quest.id) })} />
                <span>{quest.title ?? quest.id}</span>
              </label>
            ))}
          </fieldset>
        ) : null}
        {facts.length ? (
          <fieldset>
            <legend>Facts only its finale may set (at most {EPIC_MOST})</legend>
            {facts.map((fact) => (
              <label key={fact.id} className="rpg-world-main-story-check">
                <input type="checkbox" checked={draft.epicFacts.includes(fact.id)}
                  disabled={!draft.epicFacts.includes(fact.id) && draft.epicFacts.length >= EPIC_MOST} onChange={() => set({ epicFacts: toggle(draft.epicFacts, fact.id) })} />
                <span>{fact.id}</span>
              </label>
            ))}
          </fieldset>
        ) : null}
        <label><span>Tone (optional)</span><input value={draft.tone} maxLength={200} onChange={(event) => set({ tone: event.currentTarget.value })} /></label>
        <div className="rpg-world-main-story-actions">
          <button type="submit" disabled={busy || !draft.title.trim() || !draft.premise.trim() || !draft.question.trim() || !draft.force}>
            Save the main story
          </button>
          <button type="button" disabled={busy} onClick={() => { setFeedback(''); propose.mutate(); }}>
            {propose.isPending ? 'Drafting from the lore…' : 'Draft it from the lore'}
          </button>
          {page.main_story ? <button type="button" disabled={busy} onClick={() => { setFeedback(''); remove.mutate(); }}>Remove it</button> : null}
        </div>
      </form>
      {feedback ? <p className="rpg-authoring-feedback" role="status">{feedback}</p> : null}
    </section>
  );
}
