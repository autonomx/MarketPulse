import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { RpgAuthoringDocumentPage, RpgAuthoringSection } from './api/rpgWorldAuthoringClient';
import type { RpgWorldSummary } from './api/rpgWorldLibraryClient';
import { RpgWorldOverviewDashboard } from './RpgWorldOverviewDashboard';

const FORGE_TOPICS: Record<string, number> = {
  setting_rules: 1, regions: 6, places: 8, cultures: 6, actors: 10, groups: 6, economy_law: 6, pressures: 6,
  history_timeline: 6, causal_links: 8, creeds: 3, threats: 14, roles_archetypes: 6, technology_augmentations: 8,
  networks: 6, equipment_vehicles: 11, quests: 8, encounter_seeds: 8, opening_threads: 4, opening_scenarios: 3,
};

function section(id: string, entries: number, changes: Partial<RpgAuthoringSection> = {}): RpgAuthoringSection {
  return {
    id, label: id, group: 'world', page_kind: 'collection', topic_ids: [id], dependencies: [],
    required_before_launch: true, supports_generation: true, supports_images: false, supports_entity_editing: true,
    operational_status: 'complete', editorial_status: 'unreviewed', entity_count: entries, ...changes,
  };
}

const forge = [
  ...Object.entries(FORGE_TOPICS).map(([id, entries]) => section(id, entries)),
  section('overview', 1, { group: 'workspace', supports_generation: false }),
  section('map', 0, { operational_status: 'empty', supports_generation: false }),
];

function show(sections: RpgAuthoringSection[], percent = 100) {
  const card = (id: string, title: string, type: string) => ({
    id, title, summary: '', kind: type, card_type: type, presentation: {}, metadata: {},
  });
  const page = {
    ok: true, section_id: 'overview', page_kind: 'document', title: 'Hollowmere', summary: '', body: [],
    related_entities: [card('region:fen', 'The Fen', 'regions'), card('group:tithe', 'The Tithe', 'groups'), card('actor:maren', 'Maren', 'actors')],
  } as unknown as RpgAuthoringDocumentPage;
  const world = {
    id: 'world:hollowmere', title: 'Hollowmere', description: '', status: 'published', genre: 'fantasy', tone: 'grim',
    draft_revision: 1, metadata: {}, updated_at: '2026-12-27T00:00:00Z', generation: { status: 'ready', progress: { percent } },
  } as unknown as RpgWorldSummary;
  const onOpenSection = vi.fn();
  render(<RpgWorldOverviewDashboard onEdit={vi.fn()} onOpenSection={onOpenSection} page={page} sections={sections} world={world} />);
  return onOpenSection;
}

/** The generation card's rows, as "label": "done/total". */
function rows(): Record<string, string> {
  return Object.fromEntries(Array.from(document.querySelectorAll('.rpg-world-overview-progress-groups > div'))
    .map((row) => [row.querySelector('span')?.textContent ?? '', row.querySelector('small')?.textContent ?? '']));
}

describe('the world overview', () => {
  it('counts every topic of a World Forge world, and shows no part it has none of', () => {
    show(forge);
    expect(rows()).toEqual({
      'Concept & Foundation': '1/1', 'Geography & Regions': '2/2', 'Peoples & Characters': '2/2',
      'Factions & Politics': '3/3', 'Lore & History': '3/3', 'Creatures & Threats': '1/1',
      'Powers, Roles & Gear': '4/4', 'Quests & Openings': '4/4',
    });
    const statistics = within(screen.getByRole('group', { name: 'World statistics' }));
    for (const name of ['6Regions', '6Peoples & Cultures', '6Factions', '6Classes & Roles', '8Quests']) {
      expect(statistics.getByRole('button', { name: new RegExp(name.replace(/^(\d+)/, '$1\\s*')) })).toBeEnabled();
    }
    expect(screen.getByRole('button', { name: /Open World Generation/ })).toBeInTheDocument();
  });

  it('features its powers and people, and opens the sections it really has', () => {
    const opened = show(forge);
    for (const title of ['The Fen', 'The Tithe', 'Maren']) expect(screen.getByText(title)).toBeInTheDocument();
    screen.getAllByRole('button', { name: 'View all' }).slice(0, 3).forEach((button) => fireEvent.click(button));
    expect(opened.mock.calls.map(([id]) => id)).toEqual(['regions', 'groups', 'actors']);
  });

  it('counts a classic fantasy world too, with a topic it has no part for among the others', () => {
    show([
      section('factions', 4), section('npcs', 5), section('races', 3),
      section('monsters', 0, { operational_status: 'failed' }), section('dream_songs', 2),
    ], 80);
    expect(rows()).toEqual({
      'Peoples & Characters': '2/2', 'Factions & Politics': '1/1', 'Creatures & Threats': '0/1', 'Other topics': '1/1',
    });
    expect(screen.getByRole('button', { name: /3\s*Races & Ancestries/ })).toBeEnabled();
    expect(screen.getByRole('button', { name: /Continue World Generation/ })).toBeInTheDocument();
  });
});
