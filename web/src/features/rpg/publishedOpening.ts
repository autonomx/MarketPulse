import type { RpgNewGameRequest } from './api/rpgSessionClient';
import {
  rpgWorldLibraryClient, type RpgScenarioRevision, type RpgScenarioSummary, type RpgWorldRelease,
} from './api/rpgWorldLibraryClient';
import type { RpgCampaignCharacterStepProps } from './RpgCampaignCharacterStep';
import { creedChoicesFor, startingItemChoicesFor } from './RpgStartingChoices';
import { asList, asRecord, asText, humanizeIdTail } from './rpgValues';
import { latestScenarioRevision, matchingRelease } from './rpgWorldAuthoringData';

/** An opening of a world in the library, as the character step needs it, and its launch with the hero made there. */

type RpgWorldDetail = Awaited<ReturnType<typeof rpgWorldLibraryClient.detail>>;

function scenarioLocationLabel(
  detail: RpgWorldDetail,
  scenario: RpgScenarioSummary,
  revision: RpgScenarioRevision,
): string {
  const locationId = asText(asRecord(revision.document).starting_location_id)
    || asText(asRecord(scenario.metadata).starting_location);
  if (!locationId) return 'Published scenario location';

  for (const topic of detail.topics) {
    const content = asRecord(topic.content);
    for (const value of [...asList(content.entities), ...asList(content.locations)]) {
      const row = asRecord(value);
      const candidateId = asText(row.location_id) || asText(row.id) || asText(row.entity_id);
      if (candidateId === locationId) {
        const label = asText(row.name) || asText(row.title);
        if (label) return label;
      }
    }
  }
  return humanizeIdTail(locationId);
}

function releaseIsLaunchReady(release: RpgWorldRelease | undefined): boolean {
  return Boolean(asRecord(asRecord(release?.document).certification).launch_ready);
}

/** The world's places by name, for where the hero comes from: its places (or locations) topic's entries, but for those
 * hidden from the player (`visibility: hidden_from_player`). Places only not yet learned (`game_master_canon`) stay. */
function worldPlaceNames(topics: RpgWorldDetail['topics']): string[] {
  const names = topics
    .filter((topic) => topic.topic_id === 'places' || topic.topic_id === 'locations')
    .flatMap((topic) => asList(asRecord(topic.content).entities))
    .filter((entity) => asRecord(entity).visibility !== 'hidden_from_player')
    .map((entity) => asText(asRecord(entity).name) || asText(asRecord(entity).title))
    .filter(Boolean);
  return [...new Set(names)].sort((left, right) => left.localeCompare(right));
}

export interface PublishedOpening {
  detail: RpgWorldDetail;
  scenario: RpgScenarioSummary;
  revision: RpgScenarioRevision;
  release: RpgWorldRelease;
}

/** The opening's newest revision with the certified release it is played on, or undefined when it can't be started. */
export function publishedOpening(detail: RpgWorldDetail, scenarioId: string): PublishedOpening | undefined {
  const scenario = detail.scenarios.find((one) => one.id === scenarioId && one.status === 'published');
  const revision = latestScenarioRevision(detail.scenario_revisions[scenarioId] ?? []);
  const release = matchingRelease(detail.releases, revision);
  return scenario && revision && release && releaseIsLaunchReady(release) ? { detail, scenario, revision, release } : undefined;
}

/** What the character step says of the opening, and the choices the world gives the hero. */
export function characterStepWorld({ detail, scenario, revision }: PublishedOpening): RpgCampaignCharacterStepProps['publishedWorld'] {
  const place = asText(asRecord(revision.document).starting_location_id) || asText(asRecord(scenario.metadata).starting_location);
  return {
    genre: detail.world.genre.replace(/[_-]+/g, ' '),
    location: scenarioLocationLabel(detail, scenario, revision),
    places: worldPlaceNames(detail.topics),
    paths: detail.hero_paths,
    startingItems: startingItemChoicesFor(detail.revisions, revision.world_revision),
    creeds: creedChoicesFor(detail.revisions, revision.world_revision, place),
    scenarioDescription: scenario.description,
    scenarioTitle: scenario.title,
    tone: detail.world.tone,
    worldTitle: detail.world.title,
    worldId: detail.world.id,
  };
}

/** Starts the opening with the hero the player made. */
export async function launchOpening({ detail: { world }, scenario, revision, release }: PublishedOpening, request: RpgNewGameRequest) {
  const result = await rpgWorldLibraryClient.launchScenario(
    scenario.id,
    revision.revision,
    {
      world_id: world.id,
      world_revision: revision.world_revision,
      world_release: release.release,
      player: request.player ?? {},
      gameplay: {
        campaign_template: asText(world.metadata.campaign_template) || request.campaign_template,
        genre: world.genre,
        tone: world.tone,
        background: request.background,
        primary_capability: request.primary_capability,
        secondary_capabilities: request.secondary_capabilities,
        ...(typeof request.path === 'string' && request.path ? { path: request.path } : {}),
        generated_class_name: request.generated_class_name,
        generated_class_summary: request.generated_class_summary,
        difficulty: request.difficulty,
        world_activity: request.world_activity,
        economy_pressure: request.economy_pressure,
        combat_lethality: request.combat_lethality,
        companions_enabled: request.companions_enabled,
        permadeath: request.permadeath,
        seed: request.seed,
        initial_stats: request.initial_stats,
        starting_items: request.starting_items,
        ...(typeof request.main_story_premise === 'string' ? { main_story_premise: request.main_story_premise } : {}),
        ...(Array.isArray(request.hero_family) ? { hero_family: request.hero_family } : {}),
        ...(request.hero_band === 'adult' || request.hero_band === 'elder' ? { hero_band: request.hero_band } : {}),
        ...(typeof request.hero_creed === 'string' && request.hero_creed ? { hero_creed: request.hero_creed } : {}),
        genesis: request.genesis,
      },
      features: request.features ?? {},
    },
  );
  if (!result.ok || !result.session_id) throw new Error(result.error ?? 'The opening did not start.');
  return { ...result, ok: true as const, session_id: result.session_id, status: result.status ?? 'ready' };
}
