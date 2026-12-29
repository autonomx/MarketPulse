import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS_DOCUMENT } from '../settings';
import { RpgWorldCampaignSetup } from './RpgWorldCampaignSetup';
import { createTestQueryClient } from '../../test/renderWithProviders';

function jsonResponse(value: unknown): Response {
  return new Response(JSON.stringify(value), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

const world = {
  id: 'world:aurelia:abc123',
  title: 'Aurelia',
  description: 'A living fantasy realm.',
  status: 'published',
  source_mode: 'hybrid',
  genre: 'classic_fantasy',
  tone: 'heroic adventure',
  seed: 7,
  draft_revision: 2,
  metadata: { campaign_template: 'classic_fantasy' },
  created_at: '2026-07-20T00:00:00Z',
  updated_at: '2026-07-20T00:00:00Z',
};

const scenario = {
  id: 'scenario:first-light:def456',
  world_id: world.id,
  title: 'First Light',
  description: 'Begin at the moon market.',
  status: 'published',
  metadata: {},
  created_at: '2026-07-20T00:00:00Z',
  updated_at: '2026-07-20T00:00:00Z',
};

const detail = {
  ok: true,
  world,
  topics: [],
  map_blueprints: [],
  hero_paths: [
    { id: 'gatewarden', name: 'Gatewarden', summary: '', capability: 'combat', skills: [] },
    { id: 'echoborn', name: 'Echoborn', summary: '', capability: 'knowledge', skills: [] },
  ],
  revisions: [],
  releases: [{
    world_revision: 3,
    release: 1,
    document: { certification: { launch_ready: true, missing_requirements: [] } },
    release_hash: 'sha256:release',
    created_at: '2026-07-20T00:00:00Z',
  }],
  scenarios: [scenario],
  scenario_revisions: {
    [scenario.id]: [{
      revision: 2,
      world_id: world.id,
      world_revision: 3,
      document: {
        compatible_release: 1,
        starting_location_id: 'location:moon_market',
        protagonist_options: [{
          name: 'Ward Runner',
          player: { background: 'Ward Courier', build: 'ranger' },
        }],
      },
      content_hash: 'sha256:scenario',
      created_at: '2026-07-20T00:00:00Z',
    }],
  },
  generation_runs: [],
};

function renderSetup(onSessionLaunched = vi.fn(), onEditWorld = vi.fn()) {
  const queryClient = createTestQueryClient();
  render(
    <QueryClientProvider client={queryClient}>
      <RpgWorldCampaignSetup
        onBack={vi.fn()}
        onEditWorld={onEditWorld}
        onSessionLaunched={onSessionLaunched}
        worldId={world.id}
      />
    </QueryClientProvider>,
  );
}

const openStep = async (name: string) => fireEvent.click(await screen.findByRole('tab', { name }));
const nameHero = () => fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Mira' } });

describe('RpgWorldCampaignSetup', () => {
  const requests: Array<{ url: string; init?: RequestInit }> = [];

  beforeEach(() => {
    requests.length = 0;
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      requests.push({ url, init });
      if (init?.method === 'POST' && url.includes('/launch')) {
        return jsonResponse({ ok: true, status: 'ready', session_id: 'campaign:new' });
      }
      if (url.includes('/library') && url.includes('/worlds/')) return jsonResponse(detail);
      return jsonResponse({
        ok: true,
        worlds: [world],
        scenarios: [scenario],
        campaigns: [],
        generation_runs: [],
      });
    }));
  });

  afterEach(() => vi.unstubAllGlobals());

  it('launches with configured protagonist gameplay features and final review', async () => {
    const onSessionLaunched = vi.fn();
    renderSetup(onSessionLaunched);

    expect(await screen.findByRole('heading', { name: 'Aurelia' })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Start from'), { target: { value: '0' } });
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Mira' } });
    await openStep('Build and stats');
    fireEvent.click(screen.getByRole('radio', { name: 'Echoborn' }));
    fireEvent.change(screen.getByLabelText('Difficulty'), { target: { value: 'harsh' } });
    fireEvent.change(screen.getByLabelText('Money'), { target: { value: 'strict' } });
    fireEvent.click(screen.getByLabelText('Death ends the campaign'));

    expect(screen.getByRole('region', { name: 'Your campaign' })).toHaveTextContent('Mira · Ranger · Echoborn');
    fireEvent.click(screen.getByRole('button', { name: 'Start the campaign' }));

    await waitFor(() => expect(onSessionLaunched).toHaveBeenCalledWith('campaign:new'));
    const launch = requests.find((request) => request.init?.method === 'POST' && request.url.includes('/launch'));
    expect(launch).toBeDefined();
    expect(JSON.parse(String(launch?.init?.body))).toMatchObject({
      world_id: world.id,
      world_revision: 3,
      world_release: 1,
      player: {
        name: 'Mira',
        background: 'Ward Courier',
        build: 'ranger',
      },
      gameplay: {
        path: 'echoborn',
        primary_capability: 'knowledge',
        difficulty: 'harsh',
        economy_pressure: 'strict',
        permadeath: true,
        companions_enabled: true,
      },
      features: {
        validator: true,
        llm_narration: true,
      },
    });
  });

  it('sends what is said of the hero and the story, and nothing for what is left alone', async () => {
    const onSessionLaunched = vi.fn();
    renderSetup(onSessionLaunched);

    const name = await screen.findByLabelText('Name');
    expect(name).not.toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Start the campaign' }));
    expect(screen.getByRole('tab', { name: 'Your hero' })).toHaveAttribute('aria-selected', 'true');
    expect(name).toBeVisible();
    expect(name).toBeInvalid();
    expect(requests.some((request) => request.url.includes('/launch'))).toBe(false);

    nameHero();
    fireEvent.click(screen.getByRole('button', { name: 'Add a relative' }));
    fireEvent.change(screen.getByLabelText('Relative 1 name'), { target: { value: 'Oda' } });
    fireEvent.change(screen.getByLabelText(/Main story \(optional\)/), { target: { value: ' A debt to the drowned. ' } });
    expect(screen.getByRole('region', { name: 'Your campaign' })).toHaveTextContent('Your own');
    fireEvent.click(screen.getByRole('button', { name: 'Start the campaign' }));

    await waitFor(() => expect(onSessionLaunched).toHaveBeenCalledWith('campaign:new'));
    const body = JSON.parse(String(requests.find((request) => request.url.includes('/launch'))?.init?.body));
    expect(body.player).toMatchObject({ name: 'Mira', background: 'World Traveler', build: 'balanced_adventurer' });
    expect(body.gameplay).toMatchObject({
      main_story_premise: 'A debt to the drowned.', hero_family: [{ who: 'parent', name: 'Oda' }], hero_band: 'adult',
    });
    expect(body.gameplay).not.toHaveProperty('hero_creed');
    expect(body.gameplay).not.toHaveProperty('seed');
  });

  it('begins with the rules the player keeps in Settings', async () => {
    const library = globalThis.fetch;
    const profile = { ...DEFAULT_SETTINGS_DOCUMENT, rpg: { ...DEFAULT_SETTINGS_DOCUMENT.rpg, difficulty: 'harsh', worldActivity: 'quiet' } };
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => (
      String(input instanceof Request ? input.url : input).includes('/settings') ? jsonResponse({ success: true, settings: { settings_control_center: profile } }) : library(input, init)
    )));
    renderSetup();

    await waitFor(() => expect(screen.getByLabelText('Difficulty')).toHaveValue('harsh'));
    expect(screen.getByRole('region', { name: 'Your campaign' })).toHaveTextContent('Hard difficulty, quiet world');
  });

  it('offers the campaigns already played here, and says why an opening can\'t start', async () => {
    const onEditWorld = vi.fn();
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => (
      String(input).includes('/worlds/')
        ? jsonResponse({ ...detail, releases: [{ ...detail.releases[0], document: { certification: { launch_ready: false, missing_requirements: ['world_maps'] } } }] })
        : jsonResponse({ ok: true, worlds: [world], scenarios: [], generation_runs: [], campaigns: [
          { campaign_id: 'campaign:old', title: 'Ehsan', status: 'active', world_id: world.id, world_revision: 3 },
          { campaign_id: 'campaign:gone', title: 'Archived', status: 'archived', world_id: world.id, world_revision: 3 },
        ] })
    )));
    renderSetup(vi.fn(), onEditWorld);

    expect(await screen.findByRole('button', { name: 'Continue Ehsan' })).toBeInTheDocument();
    expect(screen.queryByText('Archived')).not.toBeInTheDocument();
    expect(await screen.findByText(/can't be started yet\. Its world still needs: World Maps/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start the campaign' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Open this world' }));
    expect(onEditWorld).toHaveBeenCalledTimes(1);
  });

  it('starts from the build\'s stats, and launches with the points the player moved', async () => {
    const launched = () => JSON.parse(String(requests.find((request) => request.url.includes('/launch'))?.init?.body)).gameplay;
    const onSessionLaunched = vi.fn();
    renderSetup(onSessionLaunched);

    await openStep('Build and stats');
    fireEvent.click(screen.getByRole('radio', { name: 'Warrior' }));
    nameHero();
    const stats = screen.getByRole('region', { name: 'Starting stats' });
    expect(stats).toHaveTextContent('4 points left');
    expect(screen.getByRole('button', { name: 'Decrease Intellect' })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Decrease Strength' }));
    for (let press = 0; press < 5; press += 1) fireEvent.click(screen.getByRole('button', { name: 'Increase Charisma' }));
    expect(stats).toHaveTextContent('0 points left');
    expect(screen.getByRole('button', { name: 'Increase Agility' })).toBeDisabled();
    expect(screen.getByRole('region', { name: 'Your campaign' })).toHaveTextContent('Strength 13');

    fireEvent.click(screen.getByRole('button', { name: 'Start the campaign' }));
    await waitFor(() => expect(onSessionLaunched).toHaveBeenCalled());
    expect(launched().initial_stats).toEqual({
      strength: 13, agility: 10, endurance: 13, intellect: 8, charisma: 14, perception: 10,
    });
  });

  it('leaves a build\'s own stats to the server, and starts again when another build is picked', async () => {
    const onSessionLaunched = vi.fn();
    renderSetup(onSessionLaunched);

    await openStep('Build and stats');
    fireEvent.click(screen.getByRole('button', { name: 'Increase Strength' }));
    expect(screen.getByRole('region', { name: 'Starting stats' })).toHaveTextContent('7 points left');
    fireEvent.click(screen.getByRole('radio', { name: 'Ranger' }));
    nameHero();
    expect(screen.getByRole('region', { name: 'Starting stats' })).toHaveTextContent('2 points left');

    fireEvent.click(screen.getByRole('button', { name: 'Start the campaign' }));
    await waitFor(() => expect(onSessionLaunched).toHaveBeenCalled());
    const launch = requests.find((request) => request.url.includes('/launch'));
    expect(JSON.parse(String(launch?.init?.body)).gameplay).not.toHaveProperty('initial_stats');
  });

  it('shows one step at a time, by its tab, the arrow keys, or Next and Back, and keeps what was filled in', async () => {
    renderSetup();

    const steps = await screen.findByRole('tablist', { name: 'New campaign steps' });
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['1The opening', '2Your hero', '3Build and stats', '4How it is played']);
    expect(screen.getByRole('tabpanel', { name: 'The opening' })).toBeVisible();

    fireEvent.click(screen.getByRole('button', { name: 'Next: Your hero' }));
    expect(screen.getAllByRole('tabpanel')).toHaveLength(1);
    nameHero();
    fireEvent.keyDown(steps, { key: 'ArrowRight' });
    expect(screen.getByRole('tab', { name: 'Build and stats' })).toHaveFocus();
    expect(screen.getByRole('region', { name: 'Starting stats' })).toBeVisible();
    fireEvent.keyDown(steps, { key: 'End' });
    expect(screen.getByLabelText('Difficulty')).toBeVisible();
    expect(screen.queryByRole('button', { name: /^Next/ })).not.toBeInTheDocument();
    fireEvent.keyDown(steps, { key: 'ArrowRight' });  // past the last step, back to the first
    expect(screen.getByRole('tab', { name: 'The opening' })).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Start the campaign' })).toBeEnabled();

    await openStep('Build and stats');
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByLabelText('Name')).toHaveValue('Mira');
  });

  it('says what each opening is about, and launches the one picked', async () => {
    const second = { ...scenario, id: 'scenario:002', title: 'The Pulse', description: 'Sleepers wake together.', metadata: { source_opening_entity_id: 'ent:opening:002' } };
    const [revision] = detail.scenario_revisions[scenario.id];
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      requests.push({ url, init });
      if (init?.method === 'POST' && url.includes('/launch')) {
        return jsonResponse({ ok: true, status: 'ready', session_id: 'campaign:new' });
      }
      if (url.includes('/library') && url.includes('/worlds/')) {
        return jsonResponse({
          ...detail,
          topics: [
            { topic_id: 'places', content: { entities: [{ id: 'ent:places:001', name: 'Lamplit Rest' }] } },
            { topic_id: 'opening_scenarios', content: { entities: [{
              id: 'ent:opening:002',
              name: 'A title since changed',
              dossier: { subtitle: 'A no-fight vigil', quick_facts: [{ label: 'Antagonist', value: 'Sister Aubrel' }] },
            }] } },
          ],
          scenarios: [scenario, second],
          scenario_revisions: {
            ...detail.scenario_revisions,
            [second.id]: [{ ...revision, document: { compatible_release: 1, starting_location_id: 'ent:places:001' } }],
          },
        });
      }
      return jsonResponse({ ok: true, worlds: [world], scenarios: [], campaigns: [], generation_runs: [] });
    }));
    const onSessionLaunched = vi.fn();
    renderSetup(onSessionLaunched);

    const openings = await screen.findByRole('group', { name: 'Where the story begins' });
    expect(screen.getByRole('radio', { name: 'First Light' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'First Light' })).toHaveAccessibleDescription(/Begin at the moon market\./);
    const pulse = screen.getByRole('radio', { name: 'The Pulse' });
    expect(pulse).toHaveAccessibleDescription(/A no-fight vigil.*Sleepers wake together\..*Begins at Lamplit Rest/);
    expect(openings).not.toHaveTextContent('Sister Aubrel');

    fireEvent.click(pulse);
    nameHero();
    expect(screen.getByRole('region', { name: 'Your campaign' })).toHaveTextContent('The Pulse');
    fireEvent.click(screen.getByRole('button', { name: 'Start the campaign' }));
    await waitFor(() => expect(onSessionLaunched).toHaveBeenCalledWith('campaign:new'));
    const launch = requests.find((request) => request.init?.method === 'POST' && request.url.includes('/launch'));
    expect(decodeURIComponent(String(launch?.url))).toContain(second.id);
  });

  it('sends the backstory and at most three of the world revision starting items', async () => {
    const choices = ['lantern', 'ration', 'map', 'rope'].map((id) => ({
      id: `item:${id}`,
      name: id.charAt(0).toUpperCase() + id.slice(1),
      type: 'gear',
      description: '',
    }));
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      requests.push({ url, init });
      if (init?.method === 'POST' && url.includes('/launch')) {
        return jsonResponse({ ok: true, status: 'ready', session_id: 'campaign:new' });
      }
      if (url.includes('/library') && url.includes('/worlds/')) {
        return jsonResponse({ ...detail, revisions: [{ revision: 3, starting_items: choices }] });
      }
      return jsonResponse({ ok: true, worlds: [world], scenarios: [scenario], campaigns: [], generation_runs: [] });
    }));
    const onSessionLaunched = vi.fn();
    renderSetup(onSessionLaunched);

    await openStep('Your pack');
    fireEvent.change(screen.getByLabelText(/Backstory \(optional\)/), { target: { value: '  Owes the ferryman a favour.  ' } });
    nameHero();
    fireEvent.click(screen.getByLabelText('Lantern'));
    fireEvent.click(screen.getByLabelText('Ration'));
    fireEvent.click(screen.getByLabelText('Map'));
    expect(screen.getByLabelText('Rope')).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Start the campaign' }));

    await waitFor(() => expect(onSessionLaunched).toHaveBeenCalledWith('campaign:new'));
    const launch = requests.find((request) => request.init?.method === 'POST' && request.url.includes('/launch'));
    const body = JSON.parse(String(launch?.init?.body));
    expect(body.player.backstory).toBe('Owes the ferryman a favour.');
    expect(body.gameplay.starting_items).toEqual(['item:lantern', 'item:ration', 'item:map']);
  });

  it('routes incomplete worlds back to authoring', async () => {
    const onEditWorld = vi.fn();
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/library') && url.includes('/worlds/')) {
        return jsonResponse({ ...detail, scenarios: [], scenario_revisions: {} });
      }
      return jsonResponse({ ok: true, worlds: [world], scenarios: [], campaigns: [], generation_runs: [] });
    }));
    renderSetup(vi.fn(), onEditWorld);

    expect(await screen.findByText('No published opening')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Review World Setup' }));
    expect(onEditWorld).toHaveBeenCalledTimes(1);
  });

  it('shows live World Forge progress while imported openings are prepared', async () => {
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/library') && url.includes('/worlds/')) {
        return jsonResponse({
          ...detail,
          topics: [{ topic_id: 'opening_scenarios', content: { entities: [{}] } }],
          scenarios: [],
          scenario_revisions: {},
          generation_runs: [{
            run_id: 'run:import', world_id: world.id, draft_revision: 1, status: 'running',
            graph: {}, context: {}, settings: {}, plan: { topic_ids: ['places', 'actors', 'opening_scenarios'] },
            progress: { percent: 67, accepted_topic_ids: ['places', 'actors'], active_topic_ids: ['opening_scenarios'] },
            error: {}, created_at: '', updated_at: '',
          }],
        });
      }
      return jsonResponse({ ok: true, worlds: [world], scenarios: [], campaigns: [], generation_runs: [] });
    }));
    renderSetup();

    expect(await screen.findByRole('region', { name: 'World Forge progress' })).toHaveTextContent('World Forge: 67%');
    expect(screen.getByRole('progressbar')).toHaveAttribute('value', '67');
    expect(screen.getByText('2 accepted, 0 awaiting review, 0 failed or blocked. Generating opening_scenarios')).toBeInTheDocument();
  });

  it('publishes a finished draft from here instead of sending its player away', async () => {
    const published: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (init?.method === 'POST') {
        published.push(url);
        return jsonResponse({ ok: true, publication: {} });
      }
      if (url.includes('/library') && url.includes('/worlds/')) {
        return jsonResponse({
          ...detail,
          topics: [{ topic_id: 'opening_scenarios', content: { entities: [{}] } }],
          scenarios: [],
          scenario_revisions: {},
          generation_runs: [{
            run_id: 'run:review', world_id: world.id, draft_revision: 1, status: 'review',
            graph: {}, context: {}, settings: {}, plan: { topic_ids: ['places', 'actors'] },
            progress: { percent: 100, total_topics: 2, target_topic_ids: ['places', 'actors'], accepted_topic_ids: ['places', 'actors'] },
            error: {}, created_at: '', updated_at: '',
          }],
        });
      }
      return jsonResponse({ ok: true, worlds: [world], scenarios: [], campaigns: [], generation_runs: [] });
    }));
    renderSetup();

    fireEvent.click(await screen.findByRole('button', { name: 'Publish and continue' }));
    expect(await screen.findByText(/Your world is published/)).toBeInTheDocument();
    expect(published[0]).toContain('run%3Areview');
  });

  it('says in words why the openings could not be prepared, and leads to the world', async () => {
    const onEditWorld = vi.fn();
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (init?.method === 'POST') {
        return new Response(JSON.stringify({ detail: 'world_forge_semantic_quality_failed:suspicious_reference_concentration:groups:ent:groups:001,ent:groups:002,ent:groups:003;suspicious_reference_concentration:groups:ent:groups:002,ent:groups:003,ent:groups:004' }), {
          status: 409, headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/library') && url.includes('/worlds/')) {
        return jsonResponse({
          ...detail,
          topics: [{ topic_id: 'opening_scenarios', content: { entities: [{}] } }],
          scenarios: [],
          scenario_revisions: {},
          generation_runs: [{
            run_id: 'run:ready', world_id: world.id, draft_revision: 1, status: 'ready',
            graph: {}, context: {}, settings: {}, plan: {}, progress: { percent: 100 }, error: {}, created_at: '', updated_at: '',
          }],
        });
      }
      return jsonResponse({ ok: true, worlds: [world], scenarios: [], campaigns: [], generation_runs: [] });
    }));
    renderSetup(vi.fn(), onEditWorld);

    const refusal = await screen.findByRole('alert');
    expect(refusal).toHaveTextContent('The openings of this world could not be prepared.');
    expect(refusal).toHaveTextContent('Groups: 3 entries all name the same thing.');
    expect(refusal.querySelectorAll('li')).toHaveLength(1);
    expect(refusal).not.toHaveTextContent(/status 409|suspicious_reference|ent:groups/);
    fireEvent.click(screen.getByRole('button', { name: 'Open this world to fix it' }));
    expect(onEditWorld).toHaveBeenCalledTimes(1);
  });

  it('explains review status and opens World Forge results instead of preparing scenarios', async () => {
    const onEditWorld = vi.fn();
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/library') && url.includes('/worlds/')) {
        return jsonResponse({
          ...detail,
          topics: [{ topic_id: 'opening_scenarios', content: { entities: [{}] } }],
          scenarios: [],
          scenario_revisions: {},
          generation_runs: [{
            run_id: 'run:review', world_id: world.id, draft_revision: 1, status: 'review',
            graph: {}, context: {}, settings: {}, plan: { topic_ids: ['places', 'actors'] },
            progress: { percent: 100, accepted_topic_ids: [], flagged_topic_ids: ['places', 'actors'] },
            error: {}, created_at: '', updated_at: '',
          }],
        });
      }
      return jsonResponse({ ok: true, worlds: [world], scenarios: [], campaigns: [], generation_runs: [] });
    }));
    renderSetup(vi.fn(), onEditWorld);

    expect(await screen.findByText(/2 topics need review before this world can be published/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Review World Forge Results' }));
    expect(onEditWorld).toHaveBeenCalledTimes(1);
  });
});
