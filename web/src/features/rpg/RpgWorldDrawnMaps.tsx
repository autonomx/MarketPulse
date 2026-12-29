/**
 * A world's code-drawn maps (docs/rpg/design/maps.md, phase 3): the author asks the World Forge's model to read the
 * maps from the lore, looks at the world and its regions as they would be drawn, and adopts or discards them. The
 * world's campaigns draw from the adopted atlas, else from the plan read from the lore. A building's inside shows the
 * design its campaigns share (Q-16), made from its description the first time it is opened here, and the author may
 * have it redesigned.
 */

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { errorStatus } from '../../api/errors';
import type { RpgMapDefinition, RpgMapOverlay } from './api/rpgMapClient';
import { rpgWorldAtlasClient, type RpgWorldAtlasPreviewSource, type RpgWorldAtlasState } from './api/rpgWorldAtlasClient';
import { InteriorRedesignControls, type InteriorRedesignActions } from './RpgInteriorRedesign';
import { RpgMapViewportSurface } from './RpgMapViewportSurface';
import { RpgWorldMusic } from './RpgWorldMusic';
import { RpgWorldSceneryRow } from './RpgWorldSceneryRow';
import './RpgWorldDrawnMaps.css';

export const WORLD_ATLAS_MAP_ID = 'world:generated:atlas';
const OPENABLE = /^(region|settlement|interior):generated:/;
// How often the preview looks again while a place's design is on its way (the model takes about half a minute).
const DESIGN_POLL_MS = 4000;

function atlasQueryKey(worldId: string) {
  return ['feature', 'rpg', 'world-map-atlas', worldId] as const;
}

/**
 * An overlay that shows every place and road: the author's preview belongs to no campaign, so nothing is undiscovered.
 * It says so outright, since a map that cannot say what the hero knows shows only what it last knew.
 */
function previewOverlay(definition: RpgMapDefinition): RpgMapOverlay {
  const every = definition.objects.map((item) => item.id);
  return {
    availability: 'ready', capabilities: [], definition_revision: definition.definition_revision, discovered_object_ids: every,
    environment: {}, map_id: definition.map_id, markers: [], overlay_revision: 0, session_id: '', session_turn_index: 0,
    routes: definition.route_geometry.map((route) => ({ known: true, reason: '', route_id: route.route_id, safe: true, status: 'open' })),
    unavailable_reason: '', visible_object_ids: every,
  };
}

function statusLine(state: RpgWorldAtlasState): string {
  if (state.proposal?.pending && !state.proposal.atlas) return 'World Forge is drawing the maps from the lore: they appear here when it finishes.';
  if (state.proposal?.atlas) return 'A proposal is waiting: the preview shows it. Adopt it to draw the campaigns’ maps from it.';
  if (state.adopted) return 'The campaigns’ maps are drawn from the adopted atlas.';
  return 'The campaigns’ maps follow the plan read from the lore. Generate maps to have the model read the lore closely.';
}

interface TrailStep { label: string; mapId: string }

function DrawnMapPreview({ onOpen, onTrail, trail, which, worldId }: {
  onOpen: (step: TrailStep) => void;
  onTrail: (index: number) => void;
  trail: readonly TrailStep[];
  which: RpgWorldAtlasPreviewSource;
  worldId: string;
}) {
  const mapId = trail[trail.length - 1]?.mapId ?? WORLD_ATLAS_MAP_ID;
  const queryClient = useQueryClient();
  const [active, setActive] = useState<string | null>(null);
  const queryKey = [...atlasQueryKey(worldId), 'preview', which, mapId];
  const query = useQuery({
    queryKey,
    queryFn: () => rpgWorldAtlasClient.preview(worldId, mapId, which),
    refetchInterval: (current) => {
      const design = current.state.data?.definition?.design;
      return design === 'pending' || design === 'redesigning' ? DESIGN_POLL_MS : false;
    },
  });
  const definition = query.data?.definition ?? null;
  if (query.isPending) return <p>Drawing the map…</p>;
  if (query.isError && errorStatus(query.error) === 403) {
    return <p className="rpg-world-catalog-error">Only the world's authors can preview its maps.</p>;
  }
  if (query.isError || !definition) return <p className="rpg-world-catalog-error">This map could not be drawn.</p>;
  const open = (objectId: string) => {
    const object = definition.objects.find((item) => item.id === objectId);
    if (object?.child_map_id && OPENABLE.test(object.child_map_id)) onOpen({ label: object.label, mapId: object.child_map_id });
  };
  return (
    <div className="rpg-world-drawn-maps-preview">
      <nav aria-label="Preview map trail" className="rpg-world-drawn-maps-trail">
        <ol>
          {trail.map((step, index) => (
            <li key={step.mapId}>
              {index === trail.length - 1
                ? <strong aria-current="page">{step.label}</strong>
                : <button className="rpg-secondary-button" type="button" onClick={() => onTrail(index)}>{step.label}</button>}
            </li>
          ))}
        </ol>
        <span>Choose a region or a town to open its map.</span>
      </nav>
      <RpgMapViewportSurface
        activeObjectId={active}
        definition={definition}
        onActiveObjectChange={setActive}
        onSelectObject={open}
        overlay={previewOverlay(definition)}
        selectedObjectId={null}
      />
      {definition.level === 'interior' && definition.design ? (
        <InteriorRedesignControls actions={{
          hint: 'Every campaign of this world draws the new design, except those whose players redesigned this place themselves.',
          onChanged: () => void queryClient.invalidateQueries({ queryKey }),
          redesign: (note) => rpgWorldAtlasClient.redesignInterior(worldId, mapId, which, note),
          undo: () => rpgWorldAtlasClient.undoInteriorRedesign(worldId, mapId, which),
        } satisfies InteriorRedesignActions} definition={definition} />
      ) : null}
    </div>
  );
}

export function RpgWorldDrawnMaps({ worldId }: { worldId: string }) {
  const queryClient = useQueryClient();
  const [trail, setTrail] = useState<readonly TrailStep[]>([{ label: 'World', mapId: WORLD_ATLAS_MAP_ID }]);
  const [feedback, setFeedback] = useState('');
  const stateQuery = useQuery({ queryKey: atlasQueryKey(worldId), queryFn: () => rpgWorldAtlasClient.state(worldId) });
  const changed = (message: string) => async (state: RpgWorldAtlasState) => {
    queryClient.setQueryData(atlasQueryKey(worldId), state);
    await queryClient.invalidateQueries({ queryKey: [...atlasQueryKey(worldId), 'preview'] });
    setFeedback(message);
  };
  const failed = (cause: unknown) => setFeedback(cause instanceof Error ? cause.message : 'The maps could not be updated.');
  const propose = useMutation({
    mutationFn: () => rpgWorldAtlasClient.propose(worldId),
    onSuccess: (state) => changed(state.corrections
      ? `The maps are ready to review; ${state.corrections} detail(s) were corrected to fit the world.`
      : 'The maps are ready to review.')(state),
    onError: failed,
  });
  const adopt = useMutation({
    mutationFn: () => rpgWorldAtlasClient.adopt(worldId),
    onSuccess: (state) => changed('Adopted: the world’s campaigns draw their maps from it.')(state),
    onError: failed,
  });
  const discard = useMutation({
    mutationFn: () => rpgWorldAtlasClient.discard(worldId),
    onSuccess: (state) => changed('The proposal was discarded.')(state),
    onError: failed,
  });
  const state = stateQuery.data;
  const busy = propose.isPending || adopt.isPending || discard.isPending;
  const proposal = state?.proposal ?? null;
  const which: RpgWorldAtlasPreviewSource = proposal?.atlas ? 'proposal' : 'adopted';

  return (
    <section className="rpg-authoring-page rpg-world-drawn-maps" aria-label="Drawn maps">
      <div className="rpg-authoring-page-heading">
        <div>
          <p className="eyebrow">Drawn maps</p>
          <h2>Maps from the lore</h2>
          <p>The world, its regions, towns and rooms are drawn in code from the world&rsquo;s atlas.</p>
        </div>
        <div className="rpg-visual-map-actions">
          <button type="button" disabled={busy || !state} onClick={() => propose.mutate()}>
            {propose.isPending ? 'Reading the lore…' : 'Generate maps from the lore'}
          </button>
          {proposal?.atlas ? (
            <>
              <button type="button" disabled={busy} onClick={() => adopt.mutate()}>Adopt these maps</button>
              <button className="rpg-secondary-button" type="button" disabled={busy} onClick={() => discard.mutate()}>Discard</button>
            </>
          ) : null}
        </div>
      </div>
      <RpgWorldSceneryRow worldId={worldId} />
      <RpgWorldMusic worldId={worldId} />
      {feedback ? <p className="rpg-authoring-feedback" aria-live="polite">{feedback}</p> : null}
      {stateQuery.isPending ? <p>Loading the maps…</p> : null}
      {stateQuery.isError ? <p className="rpg-world-catalog-error">{stateQuery.error instanceof Error ? stateQuery.error.message : 'Unable to load the maps.'}</p> : null}
      {state ? (
        <>
          <p>{statusLine(state)}</p>
          {proposal?.error ? <p className="rpg-world-catalog-error">The last attempt to read the maps did not finish ({proposal.error}).</p> : null}
          {proposal?.atlas && proposal.findings.length ? (
            <details>
              <summary>Corrected to fit the world ({proposal.findings.length})</summary>
              <ul>{proposal.findings.map((finding) => <li key={finding}>{finding}</li>)}</ul>
            </details>
          ) : null}
          <DrawnMapPreview
            key={`${which}:${trail[trail.length - 1]?.mapId}`}
            onOpen={(step) => setTrail((steps) => [...steps, step])}
            onTrail={(index) => setTrail((steps) => steps.slice(0, index + 1))}
            trail={trail}
            which={which}
            worldId={worldId}
          />
        </>
      ) : null}
    </section>
  );
}
