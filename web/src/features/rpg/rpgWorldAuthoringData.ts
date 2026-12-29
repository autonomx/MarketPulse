import type {
  RpgScenarioRevision,
  RpgWorldDetailResponse,
  RpgWorldRelease,
  RpgWorldSummary,
} from './api/rpgWorldLibraryClient';
import { asList, asNumber, asRecord, asText } from './rpgValues';

export interface WorldLocationOption {
  id: string;
  label: string;
}

/** Where a world stands, in a word. */
export function worldState(world: RpgWorldSummary): string {
  const generation = world.generation;
  if (world.status === 'archived') return 'Archived';
  if (generation?.status === 'running' || generation?.status === 'planned') return 'Generating';
  if (generation?.status === 'failed') return 'Generation failed';
  return world.status === 'published' ? 'Published' : 'Draft';
}

export function pretty(value: unknown): string {
  return JSON.stringify(value, null, 2);
}

export function certification(release: RpgWorldRelease | undefined): Record<string, unknown> {
  return asRecord(asRecord(release?.document).certification);
}

/** The newest revision of a scenario. */
export function latestScenarioRevision(revisions: RpgScenarioRevision[]): RpgScenarioRevision | undefined {
  return [...revisions].sort((left, right) => right.revision - left.revision)[0];
}

/** The release a scenario revision plays on: of its world revision, and the one it names if it names one. */
export function matchingRelease(
  releases: RpgWorldRelease[],
  scenario: RpgScenarioRevision | undefined,
): RpgWorldRelease | undefined {
  if (!scenario) return undefined;
  const compatibleRelease = asNumber(asRecord(scenario.document).compatible_release);
  return releases.find((release) => (
    release.world_revision === scenario.world_revision
    && (!compatibleRelease || release.release === compatibleRelease)
  ));
}

export function worldLocationOptions(
  detail: RpgWorldDetailResponse | undefined,
): WorldLocationOption[] {
  if (!detail) return [];
  const revision = asRecord(detail.revisions[0]?.document);
  const canonEntities = asRecord(asRecord(revision.canon).entities);
  const manifestEntities = asRecord(asRecord(revision.entity_manifest).entities);
  const entities = { ...manifestEntities, ...canonEntities };
  const ids: string[] = [];
  const seen = new Set<string>();
  const labels = new Map<string, string>();
  const add = (value: unknown, label?: unknown) => {
    const id = asText(value);
    if (id && !seen.has(id)) {
      seen.add(id);
      ids.push(id);
    }
    const resolvedLabel = asText(label);
    if (id && resolvedLabel && !labels.has(id)) labels.set(id, resolvedLabel);
  };

  for (const value of asList(asRecord(revision.topology).locations)) add(value);
  for (const [entityId, entity] of Object.entries(entities)) {
    const row = asRecord(entity);
    if (asText(row.kind).toLowerCase() === 'location') {
      add(entityId, asText(row.name, asText(row.title)));
    }
  }
  for (const requirement of asList(revision.blueprint_requirements)) {
    add(asRecord(requirement).location_id);
  }
  for (const blueprint of detail.map_blueprints) {
    add(asRecord(blueprint.document).location_id);
  }
  for (const topicId of ['locations', 'places', 'regions']) {
    for (const topic of detail.topics.filter((candidate) => candidate.topic_id === topicId)) {
      const content = asRecord(topic.content);
      for (const value of [...asList(content.entities), ...asList(content.locations)]) {
        const row = asRecord(value);
        const locationId = asText(
          row.location_id,
          asText(row.id, asText(row.entity_id, typeof value === 'string' ? value : '')),
        );
        add(locationId, asText(row.name, asText(row.title)));
      }
    }
  }

  return ids.map((id) => {
    const entity = asRecord(entities[id]);
    const name = labels.get(id) ?? asText(entity.name, asText(entity.title));
    return { id, label: name ? `${name} (${id})` : id };
  });
}

function mapSlug(locationId: string): string {
  return locationId
    .split(':')
    .pop()
    ?.replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    || 'location';
}

export function defaultMapBlueprint(locationId: string): Record<string, unknown> {
  return {
    schema_version: 'rpg_map_blueprint_v1',
    map_id: `map:${mapSlug(locationId)}:ground_floor`,
    location_id: locationId,
    level: 'interior',
    navigation_kind: 'square_grid',
    required_portal_ids: ['portal:front_door'],
    required_route_ids: [],
    required_spawn_point_ids: ['spawn:arrival'],
    required_zone_ids: ['zone:main'],
    required_object_ids: [],
    required_hazard_ids: [],
    size_profile: 'medium',
    directives: {},
    metadata: {},
  };
}
