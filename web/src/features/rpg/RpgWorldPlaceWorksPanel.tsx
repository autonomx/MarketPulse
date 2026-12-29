import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  RpgPlaySectionsError, rpgWorldPlaySectionsClient, type RpgPlaySectionsDraft, type RpgPlaySectionsResponse,
} from './api/rpgWorldPlaySectionsClient';
import { PlaySectionRows } from './RpgPlaySectionForm';
import {
  OUTCOMES, PLACE_CONDITIONS, SIZE_WORDS, WORK_KINDS, readPlaceWorks, standingWorks, writePlaceWorks,
  type PlaceWorks, type Settlement,
} from './rpgPlaceWorksFields';
import { describeFinding, type NameOf, type PlayRow } from './rpgPlaySectionFields';
import './RpgWorldPlaySections.css';

const QUERY_KEY = 'rpg-world-play-sections';

function namesOf(view: RpgPlaySectionsResponse): NameOf {
  const names = new Map<string, string>();
  for (const rows of Object.values(view.references ?? {})) for (const row of rows) names.set(row.id, row.name);
  return (id) => (typeof id === 'string' && id ? names.get(id) ?? id : 'Choose…');
}

interface PartProps {
  works: PlaceWorks;
  change: (next: PlaceWorks) => void;
  context: { refs: RpgPlaySectionsResponse['references']; name: NameOf };
}

/** One building: how it stands when a campaign begins, what may never happen to it, and what a fact does to it. */
function BuildingFields({ place, works, change, context }: PartProps & { place: string }) {
  const row = works.places[place] ?? {};
  const edit = (next: PlayRow) => change({ ...works, places: { ...works.places, [place]: { ...row, ...next } } });
  const outcomes = works.place_outcomes.filter((outcome) => outcome.place === place);
  const condition = String(row.condition ?? 'sound');
  const label = context.name(place);
  return (
    <details className="rpg-play-row" open={Object.keys(row).length > 0 || outcomes.length > 0}>
      <summary><strong>{label}</strong></summary>
      <div className="rpg-play-fields" role="group" aria-label={label}>
        <label className="rpg-play-field"><span>When a campaign begins</span>
          <select value={condition} onChange={(event) => edit({ condition: event.currentTarget.value })}>
            {PLACE_CONDITIONS.map(([step, word]) => <option key={step} value={step}>{word}</option>)}
          </select>
        </label>
        {condition === 'sound' ? null : (
          <label className="rpg-play-field is-wide"><span>What is said of it (blank: the game’s words)</span>
            <textarea maxLength={300} rows={2} value={String(row.line ?? '')} onChange={(event) => edit({ line: event.currentTarget.value })} />
          </label>
        )}
        <label className="rpg-play-field"><span>Never worse than damaged by fire or war</span>
          <input checked={row.keeps === true} type="checkbox" onChange={(event) => edit({ keeps: event.currentTarget.checked })} />
        </label>
        <label className="rpg-play-field"><span>Let stand as it is: nobody can order its repair</span>
          <input checked={row.no_repair === true} type="checkbox" onChange={(event) => edit({ no_repair: event.currentTarget.checked })} />
        </label>
        <div className="rpg-play-field is-wide" role="group" aria-label={`What changes ${label} in play`}>
          <span>What changes it in play</span>
          <PlaySectionRows context={context} rows={outcomes} spec={OUTCOMES} onChange={(rows) => change({ ...works, place_outcomes: [
            ...works.place_outcomes.filter((outcome) => outcome.place !== place), ...rows.map((outcome) => ({ ...outcome, place }))] })} />
        </div>
      </div>
    </details>
  );
}

function SettlementFields({ settlement, works, change, context }: PartProps & { settlement: Settlement }) {
  const row = works.settlements[settlement.id] ?? {};
  const edit = (next: PlayRow) => change({ ...works, settlements: { ...works.settlements, [settlement.id]: { ...row, ...next } } });
  return (
    <fieldset className="rpg-play-settlement">
      <legend>{settlement.name} ({SIZE_WORDS[settlement.size] ?? settlement.size})</legend>
      <label className="rpg-play-field"><span>Plots the hero may build on (blank: {settlement.plots})</span>
        <input max={settlement.plots * 2} min={0} type="number" value={typeof row.plots === 'number' ? row.plots : ''}
          onChange={(event) => edit({ plots: event.currentTarget.value === '' ? null : Number(event.currentTarget.value) })} />
      </label>
      {settlement.works.length ? (
        <div className="rpg-play-field is-wide" role="group" aria-label={`Public works that stand in ${settlement.name}`}>
          <span>Public works that stand already</span>
          <PlaySectionRows context={context} rows={Array.isArray(row.public_works) ? row.public_works as PlayRow[] : []}
            spec={standingWorks(settlement, context.name)} onChange={(rows) => edit({ public_works: rows })} />
        </div>
      ) : <p>Too small for public works.</p>}
      {settlement.buildings.length
        ? settlement.buildings.map((place) => <BuildingFields change={change} context={context} key={place} place={place} works={works} />)
        : <p>No place here is a building by the world’s map. The map’s author says what each place is.</p>}
    </fieldset>
  );
}

/** Rows about something this world no longer has or the map no longer takes for a building: shown to be taken out. */
function LostRows({ works, change, context }: PartProps) {
  const settlements = new Set(context.refs.settlements.map((row) => row.id));
  const buildings = new Set(context.refs.settlements.flatMap((row) => row.buildings));
  const lost = [
    ...Object.keys(works.settlements).filter((id) => !settlements.has(id)).map((id) => ['settlement', id] as const),
    ...[...new Set([...Object.keys(works.places), ...works.place_outcomes.map((row) => String(row.place ?? ''))])]
      .filter((id) => !buildings.has(id)).map((id) => ['place', id] as const),
  ];
  if (!lost.length) return null;
  const without = (rows: Record<string, PlayRow>, id: string) => Object.fromEntries(Object.entries(rows).filter(([key]) => key !== id));
  return (
    <ul aria-label="Rows that fit nothing in this world">
      {lost.map(([kind, id]) => (
        <li key={`${kind}:${id}`}>{context.name(id)}{' '}
          <button className="rpg-secondary-button" type="button" onClick={() => change(kind === 'settlement'
            ? { ...works, settlements: without(works.settlements, id) }
            : { ...works, places: without(works.places, id), place_outcomes: works.place_outcomes.filter((row) => row.place !== id) })}>
            Take it out
          </button>
        </li>
      ))}
    </ul>
  );
}

function PlaceWorksForm({ view, saving, onSave }: { view: RpgPlaySectionsResponse; saving: boolean; onSave: (section: PlayRow) => void }) {
  const [works, setWorks] = useState(() => readPlaceWorks(view.document));
  const context = { refs: view.references, name: namesOf(view) };
  return (
    <form aria-label="Buildings and works" className="rpg-card" onSubmit={(event) => { event.preventDefault(); onSave(writePlaceWorks(works)); }}>
      <LostRows change={setWorks} context={context} works={works} />
      {view.references.settlements.map((settlement) => (
        <SettlementFields change={setWorks} context={context} key={settlement.id} settlement={settlement} works={works} />
      ))}
      <fieldset className="rpg-play-settlement">
        <legend>What this world calls its public works</legend>
        <div className="rpg-play-fields">
          {WORK_KINDS.map(([kind, label]) => (
            <label className="rpg-play-field" key={kind}><span>{label}</span>
              <input maxLength={40} placeholder={label.toLowerCase()} value={works.names[kind] ?? ''}
                onChange={(event) => setWorks({ ...works, names: { ...works.names, [kind]: event.currentTarget.value } })} />
            </label>
          ))}
        </div>
      </fieldset>
      <button className="rpg-primary-button" disabled={saving} type="submit">{saving ? 'Saving…' : 'Save buildings and works'}</button>
    </form>
  );
}

/**
 * A world's buildings and public works (building-and-places.md, section 12): how many plots a settlement has, which
 * works stand in it, how each building stands when a campaign begins and what a fact does to it. Saved in the world's
 * play sections draft beside the rest of it; a world that writes none plays by the size of its settlements.
 */
export function RpgWorldPlaceWorksPanel({ worldId }: { worldId: string }) {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: [QUERY_KEY, worldId], queryFn: () => rpgWorldPlaySectionsClient.read(worldId), retry: false, refetchOnWindowFocus: false });
  const [feedback, setFeedback] = useState('');
  const [refused, setRefused] = useState<string[]>([]);
  const save = useMutation({
    mutationFn: (section: PlayRow) => {
      const current = query.data as RpgPlaySectionsResponse;
      return rpgWorldPlaySectionsClient.save(worldId, current.content_hash, { ...current.document, place_works: section } as RpgPlaySectionsDraft);
    },
    onSuccess: (next) => {
      queryClient.setQueryData([QUERY_KEY, worldId], next);
      setRefused([]);
      setFeedback('Saved with the world. Publish it for new campaigns to play it.');
    },
    onError: (cause) => {
      setRefused(cause instanceof RpgPlaySectionsError ? cause.findings : []);
      setFeedback(cause instanceof RpgPlaySectionsError && cause.code.startsWith('world_play_sections_conflict')
        ? 'A newer draft was saved elsewhere. Open this page again before saving.'
        : cause instanceof Error ? cause.message : 'The buildings could not be saved.');
    },
  });

  if (query.isLoading) return <p>Loading the world&apos;s buildings…</p>;
  if (query.isError || !query.data) return <p>This world&apos;s play sections could not be read.</p>;
  const view = query.data;
  const name = namesOf(view);
  const findings = [...refused, ...view.findings, ...(view.notes ?? [])].filter((finding) => finding.split(':')[1] === 'place_works');
  return (
    <section aria-label="Buildings and works of the world" className="rpg-authoring-page rpg-play-sections">
      <p>A building can burn, be broken by war, be repaired and be let stand as a ruin. Leave a field empty for what the game does by the size of the settlement.</p>
      {findings.length ? (
        <ul aria-label="Findings about buildings and works" className="rpg-play-findings">
          {findings.map((finding) => <li key={finding}>{describeFinding(finding, name)}</li>)}
        </ul>
      ) : null}
      {feedback ? <p role="status">{feedback}</p> : null}
      <PlaceWorksForm key={view.content_hash} onSave={(section) => save.mutate(section)} saving={save.isPending} view={view} />
    </section>
  );
}
