import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { rpgWorldAuthoringClient } from './api/rpgWorldAuthoringClient';

/** The kits a polity may take (politics.md, section 1), and the forms of government. */
export const POLITY_KITS = ['civic', 'clan', 'corporate', 'feudal', 'frontier', 'imperial', 'republic', 'sect', 'syndicate', 'theocratic', 'warlord'];
const FORMS: Array<[string, string]> = [['ruler', 'Rule by one'], ['council', 'A council'], ['ruler_and_council', 'A ruler with a council']];

/** The topic that holds the world's factions: "factions" in a classic fantasy world, "groups" in a World Forge one. */
function factionTopic(worldId: string) {
  return rpgWorldAuthoringClient.topic(worldId, 'factions').catch(() => rpgWorldAuthoringClient.topic(worldId, 'groups'));
}

type Block = Record<string, unknown>;

function queryKey(worldId: string) {
  return ['rpg-world-polities', worldId] as const;
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function listText(value: unknown): string {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string').join(', ') : '';
}

function PolityForm({ block, name, onSave, saving }: { block: Block | null; name: string; onSave: (block: Block) => void; saving: boolean }) {
  const [kit, setKit] = useState(text(block?.kit) || 'frontier');
  const [form, setForm] = useState(text(block?.form) || 'ruler');
  const [ground, setGround] = useState(listText(block?.ground));
  const [seat, setSeat] = useState(text(block?.seat));
  const [liege, setLiege] = useState(text(block?.liege));
  const [rest, setRest] = useState(JSON.stringify({ offices: block?.offices ?? {}, blocs: block?.blocs ?? {} }, null, 2));
  const [error, setError] = useState('');

  const save = () => {
    let parsed: Block;
    try {
      parsed = JSON.parse(rest) as Block;
    } catch {
      setError('Offices and blocs must be JSON.');
      return;
    }
    setError('');
    const saved: Block = {
      ...(block ?? {}), ...parsed, kit, form,
      ground: ground.split(',').map((item) => item.trim()).filter(Boolean),
      ...(seat.trim() ? { seat: seat.trim() } : {}), ...(liege.trim() ? { liege: liege.trim() } : {}),
    };
    if (!seat.trim()) delete saved.seat; // an emptied field clears what was there
    if (!liege.trim()) delete saved.liege;
    onSave(saved);
  };

  return (
    <form aria-label={`Polity: ${name}`} className="rpg-card rpg-world-polity" onSubmit={(event) => { event.preventDefault(); save(); }}>
      <h3>{name}</h3>
      <label>Kit <select value={kit} onChange={(event) => setKit(event.target.value)}>{POLITY_KITS.map((id) => <option key={id} value={id}>{id}</option>)}</select></label>
      <label>Form <select value={form} onChange={(event) => setForm(event.target.value)}>{FORMS.map(([id, words]) => <option key={id} value={id}>{words}</option>)}</select></label>
      <label>Ground (region or place ids) <input value={ground} onChange={(event) => setGround(event.target.value)} /></label>
      <label>Seat <input value={seat} onChange={(event) => setSeat(event.target.value)} /></label>
      <label>Liege (a faction id) <input value={liege} onChange={(event) => setLiege(event.target.value)} /></label>
      <label>Offices and blocs <textarea rows={8} value={rest} onChange={(event) => setRest(event.target.value)} /></label>
      {error ? <p role="alert">{error}</p> : null}
      <button disabled={saving} type="submit">{saving ? 'Saving…' : block ? 'Save polity' : 'Make it a polity'}</button>
    </form>
  );
}

/**
 * Who governs the world (politics.md, section 23): each faction's polity block, edited with a form and saved on its
 * entry in the topic that holds the factions. The release's checks say what a block breaks; a faction without one holds no power.
 */
export function RpgWorldPolitiesPanel({ worldId }: { worldId: string }) {
  const queryClient = useQueryClient();
  const topic = useQuery({ queryKey: queryKey(worldId), queryFn: () => factionTopic(worldId), retry: false });
  const [feedback, setFeedback] = useState('');
  const save = useMutation({
    mutationFn: ({ id, polity }: { id: string; polity: Block }) => {
      const current = topic.data?.topic;
      return rpgWorldAuthoringClient.updateEntity(worldId, current?.topic_id ?? 'factions', id, {
        expected_draft_revision: current?.draft_revision, expected_content_hash: current?.content_hash, changes: { polity },
      });
    },
    onSuccess: async () => {
      setFeedback('Saved. Publish a release to check it.');
      await queryClient.invalidateQueries({ queryKey: queryKey(worldId) });
    },
    onError: (cause) => setFeedback(cause instanceof Error ? cause.message : 'The polity could not be saved.'),
  });

  if (topic.isLoading) return <p>Loading the factions…</p>;
  if (topic.isError || !topic.data) return <p>This world has no factions to govern with yet.</p>;
  const entities = (Array.isArray(topic.data.topic.content.entities) ? topic.data.topic.content.entities : [])
    .filter((row): row is Block => Boolean(row) && typeof row === 'object' && typeof (row as Block).id === 'string');
  return (
    <section aria-label="Polities" className="rpg-world-polities">
      <p>A faction with a polity governs: its kit, its form, the ground it is sovereign over, its offices and its blocs.</p>
      {entities.map((row) => (
        <PolityForm
          block={row.polity && typeof row.polity === 'object' ? (row.polity as Block) : null}
          key={`${text(row.id)}:${topic.data.topic.content_hash}`}
          name={text(row.name) || text(row.id)}
          onSave={(polity) => save.mutate({ id: text(row.id), polity })}
          saving={save.isPending}
        />
      ))}
      {feedback ? <p role="status">{feedback}</p> : null}
    </section>
  );
}
