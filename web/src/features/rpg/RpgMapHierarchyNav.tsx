import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { getRpgMapDefinition, type RpgMapDefinition } from './api/rpgMapClient';
import './RpgMapHierarchyNav.css';

export interface RpgMapCrumb {
  label: string;
  mapId: string;
}

const MOST_LEVELS = 4;

export function rpgMapDefinitionQueryKey(sessionId: string, mapId: string) {
  return ['feature', 'rpg', 'map-definition', sessionId, mapId] as const;
}

/**
 * The maps above this one (world › region › town › room), each named as its parent names it. A parent the hero
 * may not open, or that cannot be read, ends the trail. Looking up the trail is browsing: it changes nothing.
 */
export async function rpgMapTrail(client: QueryClient, sessionId: string, definition: RpgMapDefinition): Promise<RpgMapCrumb[]> {
  const trail: RpgMapCrumb[] = [];
  let child = definition;
  let label = '';
  // A map named twice up the trail (a loop in the world's maps) ends it before its second crumb.
  const seen = new Set([definition.map_id]);
  for (let step = 0; step < MOST_LEVELS && child.parent_map_id && !seen.has(child.parent_map_id); step += 1) {
    const parentId: string = child.parent_map_id;
    seen.add(parentId);
    let parent: RpgMapDefinition | null | undefined;
    try {
      const response = await client.fetchQuery({
        queryKey: rpgMapDefinitionQueryKey(sessionId, parentId),
        queryFn: () => getRpgMapDefinition(parentId, undefined, sessionId),
        staleTime: Number.POSITIVE_INFINITY,
      });
      parent = response.definition;
    } catch {
      parent = null;
    }
    if (!parent || parent.map_id !== parentId) {
      trail.unshift({ label: humanizeMapId(parentId), mapId: parentId });
      break;
    }
    const named = parent.objects.find((item) => item.child_map_id === child.map_id)?.label;
    if (step === 0) label = named || '';
    else trail[0] = { ...trail[0]!, label: named || trail[0]!.label };
    trail.unshift({ label: mapLevelName(parent), mapId: parentId });
    child = parent;
  }
  return [...trail, { label: label || mapLevelName(definition), mapId: definition.map_id }];
}

function mapLevelName(definition: RpgMapDefinition): string {
  return definition.level === 'world' ? 'World' : humanizeMapId(definition.map_id);
}

export function RpgMapHierarchyNav({
  chain = [],
  definition,
  onNavigate,
  sessionId,
}: {
  /** The maps from the world down to where the hero is (``/map-chain``): zooming in goes toward them. */
  chain?: readonly string[];
  definition: RpgMapDefinition;
  onNavigate: (mapId: string) => void;
  sessionId: string;
}) {
  const client = useQueryClient();
  const trailQuery = useQuery({
    queryKey: ['feature', 'rpg', 'map-trail', sessionId, definition.map_id, definition.definition_revision],
    queryFn: () => rpgMapTrail(client, sessionId, definition),
    staleTime: Number.POSITIVE_INFINITY,
  });
  const trail = trailQuery.data ?? [
    ...(definition.parent_map_id ? [{ label: humanizeMapId(definition.parent_map_id), mapId: definition.parent_map_id }] : []),
    { label: mapLevelName(definition), mapId: definition.map_id },
  ];
  const outer = trail.length > 1 ? trail[trail.length - 2] : undefined;
  const here = chain.indexOf(definition.map_id);
  const innerId = here >= 0 ? chain[here + 1] : undefined;
  const inner = innerId ? definition.objects.find((item) => item.child_map_id === innerId)?.label || humanizeMapId(innerId) : '';
  return (
    <nav aria-label="Map hierarchy" className="rpg-map-breadcrumbs">
      <div role="group" aria-label="Map levels" className="rpg-map-level-buttons">
        <button disabled={!outer} onClick={() => outer && onNavigate(outer.mapId)} type="button"
          title={outer ? `Zoom out to the map of ${outer.label}` : 'This is the widest map'}>
          {outer ? `Zoom out to ${outer.label}` : 'Zoom out'}
        </button>
        <button disabled={!innerId} onClick={() => innerId && onNavigate(innerId)} type="button"
          title={innerId ? `Zoom in to the map of ${inner}, toward where you are` : 'No closer map toward where you are'}>
          {innerId ? `Zoom in to ${inner}` : 'Zoom in'}
        </button>
      </div>
      <ol>
        {trail.map((crumb, index) => (
          <li key={crumb.mapId}>
            {index > 0 ? <span aria-hidden="true">›</span> : null}
            {index === trail.length - 1
              ? <strong aria-current="page">{crumb.label}</strong>
              : <button onClick={() => onNavigate(crumb.mapId)} title={`Open the map of ${crumb.label}`} type="button">{crumb.label}</button>}
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function RpgMapChildControls({
  childMapId,
  canEnter,
  isApplying,
  onEnter,
  onPeek,
}: {
  childMapId: string;
  canEnter: boolean;
  isApplying: boolean;
  onEnter: () => void;
  onPeek: () => void;
}) {
  return (
    <div role="group" className="rpg-map-child-controls" aria-label="Map hierarchy actions">
      <button className="rpg-secondary-button" onClick={onPeek} type="button">
        Peek inside
      </button>
      <button className="rpg-primary-button" disabled={!canEnter || isApplying} onClick={onEnter} type="button">
        {isApplying ? 'Entering…' : `Enter ${humanizeMapId(childMapId)}`}
      </button>
    </div>
  );
}

/** A map's id read as a name, from its last part: `interior:generated:loc:old_mill` is "Old Mill". */
export function humanizeMapId(mapId: string): string {
  const value = mapId.split(':').filter(Boolean).pop() ?? mapId;
  return value.replace(/[_-]+/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}
