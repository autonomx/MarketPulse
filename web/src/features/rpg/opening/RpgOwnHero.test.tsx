import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders, stubGateway } from '../../../test/renderWithProviders';
import { choicesFrom } from './campaignChoices';
import { RpgOwnHero } from './RpgOwnHero';

const PLACE = { worldId: 'world:gate', openingId: 'scenario:gate:arrival' };

/** A world with two paths, two things to carry and three places, one of them hidden. */
const DETAIL = {
  ok: true, map_blueprints: [], generation_runs: [],
  world: { id: PLACE.worldId, title: 'Beyond the Gate', genre: 'fantasy_isekai', tone: 'heroic wonder', metadata: {} },
  hero_paths: [
    { id: 'gatewarden', name: 'Gatewarden', summary: 'Holds the line.', capability: 'combat', skills: ['Shield'] },
    { id: 'echoborn', name: 'Echoborn', summary: 'Hears what was.', capability: 'knowledge', skills: ['Echoes'] },
  ],
  revisions: [{ revision: 1, starting_items: [
    { id: 'item:lantern', name: 'Storm Lantern', type: 'tool', description: 'Burns in any weather.' },
    { id: 'item:charter', name: 'Ferry Charter', type: 'document', description: '' },
  ] }],
  topics: [{ topic_id: 'places', content: { entities: [
    { id: 'place:b', name: 'Starfall Grove' }, { id: 'place:a', name: 'Ashen Ford' },
    { id: 'place:c', name: 'The Drowned Vault', visibility: 'hidden_from_player' },
  ] } }],
  scenarios: [{ id: PLACE.openingId, world_id: PLACE.worldId, title: 'The Broken Gate', description: 'Arrive.', status: 'published', metadata: {} }],
  scenario_revisions: { [PLACE.openingId]: [{
    revision: 1, world_id: PLACE.worldId, world_revision: 1, document: { compatible_release: 1, starting_location_id: 'place:b' },
  }] },
  releases: [{ world_revision: 1, release: 1, document: { certification: { launch_ready: true } } }],
};

afterEach(() => { vi.unstubAllGlobals(); });

describe('Make my own hero', () => {
  it('launches the opening with the choices its world gives, the path among them', async () => {
    const sent: unknown[] = [];
    stubGateway({
      [`POST /api/rpg/title/worlds/${encodeURIComponent(PLACE.worldId)}/ready`]: () => ({ ok: true, scenario_id: PLACE.openingId }),
      [`GET /api/rpg/worlds/${encodeURIComponent(PLACE.worldId)}/library`]: () => DETAIL,
      [`POST /api/rpg/scenarios/${encodeURIComponent(PLACE.openingId)}/revisions/1/launch`]: ({ body }) => {
        sent.push(body);
        return { ok: true, status: 'ready', session_id: 'campaign:one', world_forge_invoked: false };
      },
    });
    renderWithProviders(
      <RpgOwnHero place={PLACE} choices={choicesFrom()} onBack={vi.fn()} onEnterCampaign={vi.fn()} />,
    );

    fireEvent.change(await screen.findByLabelText('Name'), { target: { value: 'Elara' } });
    const origin = screen.getByRole('combobox', { name: 'Origin' });
    expect(within(origin).getAllByRole('option').map((option) => option.textContent)).toEqual(
      ['Elsewhere (not a place in this world)', 'Ashen Ford', 'Starfall Grove'],
    );
    fireEvent.change(origin, { target: { value: 'Ashen Ford' } });
    fireEvent.change(screen.getByLabelText(/Backstory \(optional\)/), { target: { value: 'Raised by lighthouse keepers.' } });
    fireEvent.click(screen.getByRole('checkbox', { name: /Storm Lantern/ }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Path' }), { target: { value: 'echoborn' } });
    const summary = screen.getByLabelText('Campaign setup summary');
    expect(summary).toHaveTextContent('Storm Lantern');
    expect(summary).toHaveTextContent('Echoborn');
    fireEvent.click(screen.getByRole('button', { name: 'Create Campaign' }));

    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toMatchObject({
      world_id: PLACE.worldId, world_revision: 1, world_release: 1,
      player: { name: 'Elara', background: 'Ashen Ford', backstory: 'Raised by lighthouse keepers.' },
      gameplay: {
        genre: 'fantasy_isekai', tone: 'heroic wonder', starting_items: ['item:lantern'],
        path: 'echoborn', primary_capability: 'knowledge',
      },
    });
    expect((sent[0] as { gameplay: object }).gameplay).not.toHaveProperty('power_source');
    expect(await screen.findByRole('dialog', { name: 'Campaign Ready' })).toBeInTheDocument();
  });
});
