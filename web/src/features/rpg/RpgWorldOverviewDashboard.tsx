import type { CSSProperties } from 'react';
import type {
  RpgAuthoringDocumentPage,
  RpgAuthoringEntityCard,
  RpgAuthoringSection,
} from './api/rpgWorldAuthoringClient';
import type { RpgWorldSummary } from './api/rpgWorldLibraryClient';
import { RpgWorldDocumentBlock } from './RpgWorldDocumentBlocks';
import './RpgWorldOverviewDesign.css';
import { assetFileUrl, humanize } from './rpgValues';

interface RpgWorldOverviewDashboardProps {
  bannerAssetId?: string;
  onEdit: () => void;
  onOpenSection?: (sectionId: string) => void;
  page: RpgAuthoringDocumentPage;
  sections: RpgAuthoringSection[];
  world: RpgWorldSummary;
}

interface ProgressGroup {
  label: string;
  sectionIds: string[];
}

// A world has one of two sets of topics: the classic fantasy graph's (factions, npcs, monsters, ...) or a World Forge
// world's (groups, actors, threats, ...). Each group names both.
const PROGRESS_GROUPS: ProgressGroup[] = [
  { label: 'Concept & Foundation', sectionIds: ['realm', 'realm_overview', 'setting_rules', 'cosmology', 'magic_technology', 'genre_elements'] },
  { label: 'Geography & Regions', sectionIds: ['regions', 'places', 'locations', 'points_of_interest'] },
  { label: 'Peoples & Characters', sectionIds: ['races', 'cultures', 'actors', 'npcs'] },
  { label: 'Factions & Politics', sectionIds: ['groups', 'factions', 'institutions', 'economy_law', 'pressures', 'current_conflicts'] },
  { label: 'Lore & History', sectionIds: ['history', 'history_timeline', 'causal_links', 'calendar', 'pantheon', 'creeds', 'hero_system'] },
  { label: 'Creatures & Threats', sectionIds: ['threats', 'monsters'] },
  { label: 'Powers, Roles & Gear', sectionIds: ['roles_archetypes', 'classes', 'technology_augmentations', 'networks', 'spells', 'feats', 'equipment_vehicles', 'items'] },
  { label: 'Quests & Openings', sectionIds: ['quests', 'encounter_seeds', 'one_shots', 'opening_threads', 'opening_scenarios'] },
];

/** How far each part of the world is, over the topics it really has: a part it has none of isn't shown. */
function progressRows(sections: RpgAuthoringSection[]): Array<{ completed: number; label: string; total: number }> {
  const topics = sections.filter((section) => section.supports_generation);
  const grouped = new Set(PROGRESS_GROUPS.flatMap((group) => group.sectionIds));
  return [
    ...PROGRESS_GROUPS,
    { label: 'Other topics', sectionIds: topics.map((topic) => topic.id).filter((id) => !grouped.has(id)) },
  ].map((group) => {
    const rows = topics.filter((topic) => group.sectionIds.includes(topic.id));
    return {
      completed: rows.filter((topic) => topic.operational_status === 'complete').length,
      label: group.label,
      total: rows.length,
    };
  }).filter((row) => row.total);
}

function projectedEntities(page: RpgAuthoringDocumentPage): RpgAuthoringEntityCard[] {
  return page.related_entities
    .filter((row) => (
      Boolean(row)
      && typeof row === 'object'
      && typeof row.id === 'string'
      && typeof row.title === 'string'
      && typeof row.kind === 'string'
      && typeof row.presentation === 'object'
    ))
    .map((row) => row as unknown as RpgAuthoringEntityCard);
}

function sectionFor(sections: RpgAuthoringSection[], ids: string[]): RpgAuthoringSection | undefined {
  return ids.map((id) => sections.find((section) => section.id === id)).find(Boolean);
}

function relatedGroup(entities: RpgAuthoringEntityCard[], types: string[]): RpgAuthoringEntityCard[] {
  const allowed = new Set(types);
  return entities.filter((entity) => allowed.has(entity.card_type) || allowed.has(entity.kind)).slice(0, 3);
}

function statusIcon(status: string): string {
  if (status === 'complete') return '✓';
  if (status === 'failed') return '!';
  if (status === 'generating') return '↗';
  return '·';
}

export function RpgWorldOverviewDashboard({
  bannerAssetId,
  onEdit,
  onOpenSection,
  page,
  sections,
  world,
}: RpgWorldOverviewDashboardProps) {
  const generated = sections.filter((section) => section.operational_status === 'complete').length;
  const generation = world.generation;
  const progress = generation?.progress ?? {};
  const percent = Number(progress.percent ?? (generated / Math.max(1, sections.length)) * 100);
  const entities = projectedEntities(page);
  const featuredRegions = relatedGroup(entities, ['regions', 'region', 'places', 'place', 'locations', 'location']);
  const keyFactions = relatedGroup(entities, ['groups', 'group', 'factions', 'faction']);
  const featuredCharacters = relatedGroup(entities, ['actors', 'actor', 'npcs', 'npc', 'character']);
  const regionSection = sectionFor(sections, ['regions', 'places', 'locations']);
  const factionSection = sectionFor(sections, ['groups', 'factions']);
  const characterSection = sectionFor(sections, ['actors', 'npcs']);
  const races = sectionFor(sections, ['races']);
  const activity = sections
    .filter((section) => !['empty', 'waiting'].includes(section.operational_status))
    .sort((left, right) => {
      const order = { failed: 0, generating: 1, complete: 2 } as Record<string, number>;
      return (order[left.operational_status] ?? 3) - (order[right.operational_status] ?? 3);
    })
    .slice(0, 5);
  const stats = [
    { label: 'Regions', section: sectionFor(sections, ['regions']) },
    races
      ? { label: 'Races & Ancestries', section: races }
      : { label: 'Peoples & Cultures', section: sectionFor(sections, ['cultures']) },
    { label: 'Factions', section: factionSection },
    { label: 'Classes & Roles', section: sectionFor(sections, ['roles_archetypes', 'classes']) },
    { label: 'Quests', section: sectionFor(sections, ['quests']) },
    { label: 'Lore Topics', value: sections.filter((section) => section.group === 'lore').length },
  ];
  const progressStyle = {
    '--world-progress': `${Math.max(0, Math.min(100, percent)) * 3.6}deg`,
  } as CSSProperties;

  return (
    <section className="rpg-authoring-page rpg-world-overview-dashboard is-mockup-layout">
      <div
        className={`rpg-world-overview-hero${bannerAssetId ? ' has-image' : ''}`}
        style={bannerAssetId ? {
          backgroundImage: `linear-gradient(90deg, color-mix(in srgb, var(--c-blue-130) 96%, transparent), color-mix(in srgb, var(--c-blue-130) 30%, transparent)), url(${JSON.stringify(assetFileUrl(bannerAssetId))})`,
        } : undefined}
      >
        <div className="rpg-world-overview-identity">
          <span className="rpg-world-overview-emblem" aria-hidden="true">✥</span>
          <div>
            <p className="eyebrow">World dossier</p>
            <h2>{world.title}</h2>
            <p>{world.description || page.summary || 'No world summary has been written yet.'}</p>
            <div className="rpg-world-overview-badges">
              <span>{humanize(world.genre)}</span><span>{humanize(world.tone)}</span><span>{humanize(world.status)}</span>
            </div>
            <div className="rpg-world-overview-publication"><span className="is-live" />{humanize(world.status)}<span aria-hidden="true">·</span>Last updated {new Date(world.updated_at).toLocaleString()}</div>
          </div>
        </div>
        <button className="rpg-secondary-button" type="button" onClick={onEdit}>Edit world details</button>
      </div>

      <div role="group" className="rpg-world-overview-stat-strip" aria-label="World statistics">
        {stats.map((stat) => (
          <button key={stat.label} type="button" onClick={() => stat.section && onOpenSection?.(stat.section.id)} disabled={!stat.section}>
            <strong>{stat.value ?? stat.section?.entity_count ?? 0}</strong>
            <span>{stat.label}</span>
          </button>
        ))}
      </div>

      <div className="rpg-world-overview-primary-grid">
        <section className="rpg-world-overview-panel">
          <div className="rpg-world-overview-panel-heading"><h3>Featured Regions</h3><button type="button" disabled={!regionSection} onClick={() => regionSection && onOpenSection?.(regionSection.id)}>View all</button></div>
          <div className="rpg-world-overview-feature-list">
            {featuredRegions.map((entity) => <article key={entity.id}><span className="rpg-world-overview-mini-art">{entity.title.slice(0, 1)}</span><div><strong>{entity.title}</strong><p>{entity.summary}</p></div></article>)}
            {!featuredRegions.length ? <p className="rpg-world-overview-empty">The world's regions appear here once they are generated.</p> : null}
          </div>
        </section>

        <section className="rpg-world-overview-panel">
          <div className="rpg-world-overview-panel-heading"><h3>Key Factions</h3><button type="button" disabled={!factionSection} onClick={() => factionSection && onOpenSection?.(factionSection.id)}>View all</button></div>
          <div className="rpg-world-overview-feature-list">
            {keyFactions.map((entity) => <article key={entity.id}><span className="rpg-world-overview-roundel">{entity.title.slice(0, 1)}</span><div><strong>{entity.title}</strong><p>{entity.summary}</p></div></article>)}
            {!keyFactions.length ? <p className="rpg-world-overview-empty">The world's factions appear here once they are generated.</p> : null}
          </div>
        </section>

        <section className="rpg-world-overview-panel">
          <div className="rpg-world-overview-panel-heading"><h3>Featured Characters</h3><button type="button" disabled={!characterSection} onClick={() => characterSection && onOpenSection?.(characterSection.id)}>View all</button></div>
          <div className="rpg-world-overview-feature-list">
            {featuredCharacters.map((entity) => <article key={entity.id}><span className="rpg-world-overview-avatar">{entity.title.slice(0, 1)}</span><div><strong>{entity.title}</strong><p>{entity.summary}</p></div></article>)}
            {!featuredCharacters.length ? <p className="rpg-world-overview-empty">The world's characters appear here once they are generated.</p> : null}
          </div>
        </section>

        <section className="rpg-world-overview-panel">
          <div className="rpg-world-overview-panel-heading"><h3>Recent World Activity</h3><button type="button" onClick={() => onOpenSection?.('generation')}>View all</button></div>
          <div className="rpg-world-overview-activity-list">
            {activity.map((section) => <button key={section.id} type="button" onClick={() => onOpenSection?.(section.id)}><span className={`is-${section.operational_status}`}>{statusIcon(section.operational_status)}</span><div><strong>{section.label}</strong><small>{humanize(section.operational_status)} · {section.entity_count} entries</small></div></button>)}
          </div>
        </section>
      </div>

      <div className="rpg-world-overview-secondary-grid">
        <section className="rpg-world-overview-panel rpg-world-overview-generation-card">
          <div className="rpg-world-overview-panel-heading"><h3>World Generation</h3><span>{Math.round(percent)}%</span></div>
          <div className="rpg-world-overview-generation-content">
            <div className="rpg-world-overview-ring" style={progressStyle}><strong>{Math.round(percent)}%</strong><small>Complete</small></div>
            <div className="rpg-world-overview-progress-groups">
              {progressRows(sections).map((row) => (
                <div key={row.label}><span>{row.label}</span><div><i style={{ width: `${row.completed / row.total * 100}%` }} /></div><small>{row.completed}/{row.total}</small></div>
              ))}
            </div>
          </div>
          <button type="button" onClick={() => onOpenSection?.('generation')}>{percent >= 100 ? 'Open World Generation →' : 'Continue World Generation →'}</button>
        </section>

        <section className="rpg-world-overview-panel rpg-world-overview-dossier-card">
          <div className="rpg-world-overview-panel-heading"><h3>World Dossier</h3><span>{page.body.length} sections</span></div>
          <div className="rpg-world-overview-dossier-preview">
            {page.body.length ? page.body.slice(0, 3).map((block, index) => <RpgWorldDocumentBlock block={block} key={`${block.kind}:${index}`} />) : <p>No overview canon has been generated.</p>}
          </div>
        </section>

        <aside className="rpg-world-overview-panel rpg-world-overview-summary-card">
          <div className="rpg-world-overview-panel-heading"><h3>World Summary</h3></div>
          <blockquote>{world.description || page.summary || 'No world summary has been written yet.'}</blockquote>
          <dl>
            <div><dt>Primary theme</dt><dd>{humanize(world.genre)}</dd></div>
            <div><dt>Tone</dt><dd>{humanize(world.tone)}</dd></div>
            <div><dt>Status</dt><dd>{humanize(world.status)}</dd></div>
            <div><dt>Draft revision</dt><dd>{world.draft_revision}</dd></div>
            <div><dt>Generation</dt><dd>{humanize(generation?.status || 'not started')}</dd></div>
          </dl>
          <button type="button" onClick={onEdit}>Edit World Details ✎</button>
        </aside>
      </div>
    </section>
  );
}
