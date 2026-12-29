import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { rpgWorldPlaySectionsClient, type RpgPlaySectionsDraft, type RpgPlaySectionsResponse } from './api/rpgWorldPlaySectionsClient';

type Block = Record<string, unknown>;
const PARTS: Array<[key: 'creeds' | 'cultures' | 'places', label: string, empty: unknown]> = [
  ['creeds', 'Creeds (a list: id, name, kind, tenets, taboos, rites, penances, days, places, sanctuary…)', []],
  ['cultures', 'Cultures (a list: id, name, hospitality, outsiders, naming, taboos, funeral, festivals, each with its contest’s game and prize…)', []],
  ['places', 'Places (by settlement or region id: the creeds’ shares in thousandths, and the culture)', {}],
];

function queryKey(worldId: string) {
  return ['rpg-world-belief', worldId] as const;
}

function beliefOf(response: RpgPlaySectionsResponse | undefined): Block {
  const held = (response?.document as Block | undefined)?.belief;
  return held && typeof held === 'object' ? (held as Block) : {};
}

function BeliefForm({ response, onSave, saving }: { response: RpgPlaySectionsResponse; onSave: (belief: Block) => void; saving: boolean }) {
  const belief = beliefOf(response);
  const [texts, setTexts] = useState(() => Object.fromEntries(
    PARTS.map(([key, , empty]) => [key, JSON.stringify(belief[key] ?? empty, null, 2)]),
  ) as Record<string, string>);
  const [error, setError] = useState('');

  const save = () => {
    const next: Block = {};
    for (const [key, label, empty] of PARTS) {
      try {
        const parsed = JSON.parse(texts[key] || 'null') as unknown;
        if (parsed !== null && JSON.stringify(parsed) !== JSON.stringify(empty)) next[key] = parsed;
      } catch {
        setError(`${label.split(' (')[0]} must be JSON.`);
        return;
      }
    }
    setError('');
    onSave(next);
  };

  return (
    <form aria-label="Belief" className="rpg-card rpg-world-belief" onSubmit={(event) => { event.preventDefault(); save(); }}>
      {PARTS.map(([key, label]) => (
        <label key={key}>{label}
          <textarea rows={10} value={texts[key]} onChange={(event) => setTexts({ ...texts, [key]: event.target.value })} />
        </label>
      ))}
      {error ? <p role="alert">{error}</p> : null}
      <button disabled={saving} type="submit">{saving ? 'Saving…' : 'Save belief'}</button>
    </form>
  );
}

/**
 * What the world's people believe (belief-and-culture.md, section 13): its creeds, its cultures, and each settlement's
 * or region's shares of the creeds and its culture, saved in the world's play sections draft beside the rest of it.
 * The draft's checks say what the block breaks; a world with none has no creeds and no cultures.
 */
export function RpgWorldBeliefPanel({ worldId }: { worldId: string }) {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: queryKey(worldId), queryFn: () => rpgWorldPlaySectionsClient.read(worldId), retry: false, refetchOnWindowFocus: false });
  const [feedback, setFeedback] = useState('');
  const save = useMutation({
    mutationFn: (belief: Block) => {
      const current = query.data as RpgPlaySectionsResponse;
      const document = { ...(current.document as Block), belief } as RpgPlaySectionsDraft;
      return rpgWorldPlaySectionsClient.save(worldId, current.content_hash, document);
    },
    onSuccess: (next) => {
      queryClient.setQueryData(queryKey(worldId), next);
      setFeedback('Saved with the world. Publish it for new campaigns to play it.');
    },
    onError: (cause) => setFeedback(cause instanceof Error ? cause.message : 'The belief could not be saved.'),
  });

  if (query.isLoading) return <p>Loading the world&apos;s belief…</p>;
  if (query.isError || !query.data) return <p>This world&apos;s play sections could not be read.</p>;
  const findings = [...query.data.findings, ...(query.data.notes ?? [])].filter((finding) => finding.includes('belief'));
  return (
    <section aria-label="Creeds and cultures" className="rpg-world-belief-page">
      <p>Creeds are what people believe and keep; cultures are how a place lives. A place holds up to six creeds&apos; shares.</p>
      <BeliefForm key={query.data.content_hash} onSave={(belief) => save.mutate(belief)} response={query.data} saving={save.isPending} />
      {findings.length ? <ul aria-label="Belief findings">{findings.map((finding) => <li key={finding}>{finding}</li>)}</ul> : null}
      {feedback ? <p role="status">{feedback}</p> : null}
    </section>
  );
}
