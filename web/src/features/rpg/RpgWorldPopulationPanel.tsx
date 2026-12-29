import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { rpgWorldPopulationClient, type RpgPopulationUnit } from './api/rpgWorldPopulationClient';

/** The author's settings for a world's made people (population.md): on unless switched off, and how many. */
export interface RpgPopulationSettings {
  enabled: boolean;
  density: 'sparse' | 'normal' | 'busy';
}

export function populationSettings(metadata: Record<string, unknown> | undefined): RpgPopulationSettings {
  const held = (metadata?.population ?? {}) as Partial<Record<string, unknown>>;
  const density = held.density === 'sparse' || held.density === 'busy' ? held.density : 'normal';
  return { enabled: held.enabled !== false, density };
}

interface RpgWorldPopulationPanelProps {
  worldId: string;
  settings: RpgPopulationSettings;
  saving?: boolean;
  onSettings: (settings: RpgPopulationSettings) => void;
}

const DENSITY_LABEL: Record<RpgPopulationSettings['density'], string> = {
  sparse: 'Sparse (half as many)', normal: 'Normal', busy: 'Busy (half as many again)',
};

/**
 * A world's towns, peopled when a hero first arrives (docs/rpg/design/population.md): the author switches it off or
 * sets how many people a town holds, sees the people each town was given, and can have a town's made anew.
 */
export function RpgWorldPopulationPanel({ worldId, settings, saving = false, onSettings }: RpgWorldPopulationPanelProps) {
  const queryClient = useQueryClient();
  const key = ['rpg-world-population', worldId];
  const state = useQuery({ queryKey: key, queryFn: () => rpgWorldPopulationClient.state(worldId) });
  const regenerate = useMutation({
    mutationFn: (unitId: string) => rpgWorldPopulationClient.regenerate(worldId, unitId),
    onSuccess: (next) => queryClient.setQueryData(key, next),
  });
  const units = state.data?.units ?? [];
  return (
    <section className="rpg-play-population" aria-label="Town population">
      <label className="rpg-play-story-switch">
        <input
          checked={settings.enabled}
          disabled={saving}
          type="checkbox"
          onChange={(event) => onSettings({ ...settings, enabled: event.currentTarget.checked })}
        />
        <span>
          <strong>Townspeople</strong>
          <small>When a hero first arrives in a town, the people who live and work there are made around the ones you wrote: staff, stallholders, families, regulars. They are made once on this computer and shared by the world’s campaigns. Changing this affects only towns not yet peopled.</small>
        </span>
      </label>
      <label className="rpg-play-population-density">
        <span>How many people</span>
        <select
          disabled={saving || !settings.enabled}
          value={settings.density}
          onChange={(event) => onSettings({ ...settings, density: event.currentTarget.value as RpgPopulationSettings['density'] })}
        >
          {Object.entries(DENSITY_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      {state.error ? <p className="rpg-authoring-feedback">{String((state.error as Error).message)}</p> : null}
      {regenerate.error ? <p className="rpg-authoring-feedback">{String((regenerate.error as Error).message)}</p> : null}
      {units.length ? (
        <ul className="rpg-play-population-units">
          {units.map((unit) => (
            <PopulationUnit key={unit.unit_id} unit={unit} busy={regenerate.isPending}
              onRegenerate={() => regenerate.mutate(unit.unit_id)} />
          ))}
        </ul>
      ) : state.isSuccess ? <p className="rpg-authoring-feedback">No town has been peopled yet.</p> : null}
    </section>
  );
}

function PopulationUnit({ unit, busy, onRegenerate }: { unit: RpgPopulationUnit; busy: boolean; onRegenerate: () => void }) {
  const status = unit.status === 'ready' ? `${unit.people.length} people` : unit.status === 'pending' ? 'Being made…' : `Failed: ${unit.error}`;
  return (
    <li>
      <details>
        <summary>
          <strong>{unit.unit_id}</strong> <span>{status}</span>
        </summary>
        <ul>
          {unit.people.map((person) => (
            <li key={person.id}>
              <strong>{person.name}</strong>{person.job ? `, ${person.job}` : ''}{person.household ? ` (${person.household})` : ''}
              {person.line ? <small> {person.line}</small> : null}
              {person.sells?.length ? <small> Sells: {person.sells.map((row) => row.name).join(', ')}.</small> : null}
            </li>
          ))}
        </ul>
      </details>
      <button className="rpg-secondary-button" disabled={busy || unit.status === 'pending'} type="button" onClick={onRegenerate}>
        Make anew
      </button>
    </li>
  );
}
