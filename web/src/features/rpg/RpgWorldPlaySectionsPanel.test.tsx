import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RpgWorldPlaySectionsPanel } from './RpgWorldPlaySectionsPanel';
import { readIllnesses, writeIllnesses } from './rpgIllnessSectionFields';
import { createTestQueryClient } from '../../test/renderWithProviders';

// The world's own stories have their own tests (RpgDirectorPanel.test.tsx); these mock only the play sections' calls.
vi.mock('./RpgWorldStoriesPanel', () => ({ RpgWorldStoriesPanel: () => null }));

function jsonResponse(value: unknown, status = 200): Response {
  return new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json' } });
}

const DERIVED = { economy: 'derived', routines: 'derived', knowledge: 'derived', pressures: 'derived', bestiary: 'derived', quests: 'derived' };
const EMPTY = { economy: { providers: [] }, routines: [], knowledge: [], pressures: [], bestiary: [], quests: [] };
const OFFER = { offer_key: 'room', service: 'lodging', name: 'A room', description: '', price: { gold: 0, silver: 5, copper: 0 },
  item_id: '', stock: 6, restock_per_day: 0 };
const PROVIDER = { provider_id: 'npc:mara', location_id: 'loc:inn', sells: [OFFER], buys: null };

const SYSTEMS = [
  { system: 'people', source: 'written', written: 2, total: 5 },
  { system: 'economy', source: 'inferred' },
  { system: 'main_story', source: 'missing' },
];

function view(overrides: Record<string, unknown> = {}) {
  return {
    ok: true,
    world_id: 'world:aurelia',
    document: EMPTY,
    content_hash: 'hash-1',
    saved: false,
    unpublished: false,
    published_revision: 2,
    readiness: { published: DERIVED, draft: DERIVED, systems: SYSTEMS },
    findings: [],
    references: {
      people: [{ id: 'npc:mara', name: 'Mara Vey' }],
      places: [{ id: 'loc:inn', name: 'The Inn' }],
      items: [], creatures: [], regions: [], quests: [], shots: [], settlements: [],
    },
    ...overrides,
  };
}

function renderPanel(responses: (url: string, init?: RequestInit) => Response) {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, init });
    return responses(url, init);
  }));
  render(
    <QueryClientProvider client={createTestQueryClient()}>
      <RpgWorldPlaySectionsPanel worldId="world:aurelia" />
    </QueryClientProvider>,
  );
  return calls;
}

describe('RpgWorldPlaySectionsPanel', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('says what the published world gives each system, and what it lacks', async () => {
    renderPanel(() => jsonResponse(view()));
    const report = await screen.findByRole('region', { name: 'What the world gives each system' });
    expect(within(report).getByText('1 system has nothing in this world yet; a campaign starts without them.')).toBeInTheDocument();
    expect(within(report).getByText('People and who they are').nextSibling).toHaveTextContent('Written (2 of 5 written)');
    expect(within(report).getByText('Sellers and prices').nextSibling).toHaveTextContent('From lore');
    expect(within(report).getByText('Main story').nextSibling).toHaveTextContent('Missing');
  });

  it('drafts empty sections from the lore, saves with the hash it read, then publishes', async () => {
    const saved = view({ document: { ...EMPTY, economy: { providers: [PROVIDER] } }, content_hash: 'hash-2', saved: true,
      unpublished: true, readiness: { published: DERIVED, draft: { ...DERIVED, economy: 'authored' }, systems: SYSTEMS } });
    const calls = renderPanel((url, init) => {
      if (url.endsWith('/draft-from-lore')) return jsonResponse({ ok: true, world_id: 'world:aurelia', document: { ...EMPTY, economy: { providers: [PROVIDER] } } });
      if (url.endsWith('/publish')) return jsonResponse({ ...saved, unpublished: false, published_revision: 3, readiness: { published: saved.readiness.draft, draft: saved.readiness.draft, systems: SYSTEMS } });
      if (init?.method === 'PUT') return jsonResponse(saved);
      return jsonResponse(view());
    });

    expect(await screen.findByRole('heading', { name: 'How It Plays' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Publish' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Draft empty sections from lore' }));
    expect(await screen.findByText(/World Forge drafted 1 empty section from the lore/)).toBeInTheDocument();
    const offer = screen.getByRole('group', { name: 'Sells' });
    expect(within(offer).getByText('A room')).toBeInTheDocument();
    expect(screen.getAllByRole('combobox').some((select) => (select as HTMLSelectElement).value === 'npc:mara')).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    expect(await screen.findByText(/Saved with the world/)).toBeInTheDocument();
    const put = calls.find((call) => call.init?.method === 'PUT');
    expect(JSON.parse(String(put?.init?.body))).toEqual({ expected_content_hash: 'hash-1', document: { ...EMPTY, economy: { providers: [PROVIDER] } } });
    expect(screen.getByText('Saved, not yet published')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Publish' }));
    expect(await screen.findByText('Published as revision 3. New campaigns play it.')).toBeInTheDocument();
  });

  it('takes in an old story World Forge wrote, unsaved, and says why there is none', async () => {
    const story = { id: 'story:boat', name: 'The boat that was mended', truth: 'He waited.', told: 'She set out.', about: [], comes_of_it: [],
      pieces: [{ id: 'piece-1', log: 'Nine marks.', line: '', sources: [{ kind: 'spot', id: 'spot:boat:1', line: 'Nine cuts.' }] }], enough: [] };
    const answers = [{ proposal: null, refused: 'the reader could not work it out' }, { refused: '', proposal: { story, texts: {},
      place_finds: [{ id: 'loc:inn', spots: [{ id: 'spot:boat:1', name: 'the cold hearth', check_difficulty: 10, things: [] }], inscriptions: [] }] } }];
    const calls = renderPanel((url) => {
      if (!url.endsWith('/old-stories/proposal')) return jsonResponse(view({ references: { ...view().references, groups: [], spots: [], inscriptions: [], things: [] } }));
      const answer = answers.shift();
      return answer ? jsonResponse({ ok: true, world_id: 'world:aurelia', ...answer })
        : jsonResponse({ detail: { ok: false, error: 'old_story_unavailable:none' } }, 503);
    });
    await screen.findByRole('heading', { name: 'How It Plays' });
    fireEvent.click(screen.getByRole('button', { name: 'Draft an old story' }));
    expect(await screen.findByText('World Forge wrote no story that holds: the reader could not work it out')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Draft an old story' }));
    expect(await screen.findByText(/^World Forge wrote “The boat that was mended”/)).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'the cold hearth' })).toBeInTheDocument();
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Draft an old story' }));
    expect(await screen.findByText(/^No model could write a story just now/)).toBeInTheDocument();
    expect(calls.some((call) => call.init?.method === 'PUT')).toBe(false);
  });

  it('names what the world lacks, in words, and keeps the draft unpublishable', async () => {
    renderPanel(() => jsonResponse(view({ saved: true, unpublished: true, document: { ...EMPTY, routines: [{ npc_id: 'npc:ghost', schedule: [], goals: [] }] },
      findings: ['play_section_unknown_person:routines:npc:ghost'] })));
    expect(await screen.findByText('Routines names a person the world does not have: npc:ghost')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Publish' })).toBeDisabled();
    fireEvent.click(screen.getByRole('tab', { name: /Routines/ }));
    expect(screen.getByRole('option', { name: 'npc:ghost (not in this world)' })).toBeInTheDocument();
  });

  it('says what is wrong with a way open only to one conduct, and where', async () => {
    renderPanel(() => jsonResponse(view({ findings: [
      'play_section_bad_marks:quests:quest:gate:0:1:conduct_shares_its_act',
      'play_section_bad_marks:quests:quest:gate:2:0:conduct_word_in_its_text merciful'] })));
    expect(await screen.findByText(/^Quests quest:gate, step 1, way 2: another way of the step is done by the same act/)).toBeInTheDocument();
    expect(screen.getByText(/^Quests quest:gate, step 3, way 1: “merciful” stands in its text/)).toBeInTheDocument();
  });

  it('shows each error of a wrongly shaped draft, and a newer save made elsewhere', async () => {
    let attempt = 0;
    renderPanel((_url, init) => {
      if (init?.method !== 'PUT') return jsonResponse(view());
      attempt += 1;
      return attempt === 1
        ? jsonResponse({ detail: { ok: false, error: 'world_play_sections_invalid', findings: ['play_section_invalid:economy.providers.0.provider_id:String should have at least 1 character'] } }, 422)
        : jsonResponse({ detail: { ok: false, error: 'world_play_sections_conflict:expected=hash-1:current=hash-9' } }, 409);
    });
    await screen.findByRole('heading', { name: 'How It Plays' });
    fireEvent.click(screen.getByRole('button', { name: 'Add seller' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    expect(await screen.findByText('Not valid: economy.providers.0.provider_id:String should have at least 1 character')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    await waitFor(() => expect(screen.getByText('A newer draft was saved elsewhere. Reload it before saving again.')).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'Reload the saved draft' }));
    expect(await screen.findByText('Reloaded the draft saved with the world.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reload the saved draft' })).not.toBeInTheDocument();
  });

  it('writes a quest step by step, its subjects chosen by what each condition asks', async () => {
    const quest = { id: 'quest:gate', giver_id: 'npc:mara', deadline_hours: null, steps: [{ id: 'step-1', summary: 'Ask Mara about the gate',
      ways: [{ conditions: [{ kind: 'talk', subject: 'npc:mara', about: ['gate'], count: 1, target: '' }] }] }] };
    const calls = renderPanel((_url, init) => (init?.method === 'PUT' ? jsonResponse(view()) : jsonResponse(view({
      document: { ...EMPTY, quests: [quest] },
      references: { people: [{ id: 'npc:mara', name: 'Mara Vey' }], places: [{ id: 'loc:inn', name: 'The Inn' }], items: [],
        creatures: [], regions: [], quests: [{ id: 'quest:gate', name: 'The Gate' }] },
    }))));
    await screen.findByRole('heading', { name: 'How It Plays' });
    fireEvent.click(screen.getByRole('tab', { name: /Quests/ }));
    expect(screen.getAllByText('Talk to Mara Vey about gate')).toHaveLength(2);  // the way and its condition, in words
    const condition = screen.getByRole('group', { name: 'All of' });
    const asks = within(condition).getByRole('combobox', { name: 'What it asks' }) as HTMLSelectElement;
    fireEvent.change(asks, { target: { value: 'reach' } });  // a place is reached: the places are offered
    expect(within(within(condition).getByRole('combobox', { name: 'Of' })).getByRole('option', { name: 'The Inn' })).toBeInTheDocument();
    fireEvent.change(asks, { target: { value: 'companion' } });  // a companion: anyone, or someone named
    expect(within(condition).getByRole('option', { name: 'Anyone' })).toBeInTheDocument();
    fireEvent.change(asks, { target: { value: 'check' } });  // a check names its kind
    fireEvent.change(within(condition).getByRole('combobox', { name: 'Check' }), { target: { value: 'persuade' } });
    // Whom the way is open to (conduct-and-character.md, 5): anyone, or a hero of whom one of the words holds.
    const open = screen.getByRole('combobox', { name: 'Open only to a hero who is' });
    expect(open).toHaveDisplayValue('Anyone');
    fireEvent.change(open, { target: { value: 'mercy:merciful' } });
    expect(open).toHaveDisplayValue('Merciful');
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    await screen.findByText(/Saved with the world/);
    const put = calls.find((call) => call.init?.method === 'PUT');
    const [saved] = JSON.parse(String(put?.init?.body)).document.quests;
    expect(saved.steps[0].ways[0].conditions[0]).toMatchObject({ kind: 'check', subject: 'persuade' });
    expect(saved.steps[0].ways[0].conduct).toEqual({ mercy: 'merciful' });
  });

  it('writes a fact that comes days later, one way of hearing of it, and lists what is worth a look', async () => {
    const quest = { id: 'quest:gate', giver_id: 'npc:mara', deadline_hours: null, steps: [{ id: 'step-1', summary: 'Ask', ways: [{
      conditions: [{ kind: 'talk', subject: 'npc:mara', about: [], count: 1, target: '' }],
      sets: [{ fact: 'bread', value: 'dear', told: 'Bread is dear.', told_to: 'far' }] }] }] };
    const calls = renderPanel((_url, init) => (init?.method === 'PUT' ? jsonResponse(view()) : jsonResponse(view({
      document: { ...EMPTY, quests: [quest] }, unpublished: true, saved: true,
      notes: ['play_section_later_fact_unnoticed:quest:gate:step-1#dear'],
    }))));
    await screen.findByRole('heading', { name: 'How It Plays' });
    expect(screen.getByRole('list', { name: 'Worth a look before publishing' }))
      .toHaveTextContent('Nothing reads this fact and nobody tells of it, so no one would notice (a note): quest:gate:step-1#dear');
    expect(screen.getByRole('button', { name: /Publish/ })).toBeEnabled();
    fireEvent.click(screen.getByRole('tab', { name: /Quests/ }));
    expect(screen.queryByLabelText('How the hero hears of it')).not.toBeInTheDocument();
    const fill = (label: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
    fill('When it comes', 'later');
    fill(/^After how many days/, '6');
    fill(/or at most/, '10');
    fill(/^Its name/, 'dear');
    fill(/^How the hero hears of it/, 'places');
    fill(/^Told at/, 'loc:inn,');
    expect(screen.getByLabelText(/^Told at/)).toHaveValue('loc:inn,');  // the comma stays for the next place
    fireEvent.change(within(screen.getByRole('group', { name: /^Why, for the hero alone/ })).getByRole('textbox'),
      { target: { value: 'You let it go.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    await waitFor(() => expect(calls.some((call) => call.init?.method === 'PUT')).toBe(true));
    const saved = () => JSON.parse(String(calls.filter((call) => call.init?.method === 'PUT').at(-1)?.init?.body))
      .document.quests[0].steps[0].ways[0].sets[0];
    expect(saved()).toEqual({ fact: 'bread', value: 'dear', told: 'Bread is dear.', after_days: [6, 10], id: 'dear',
      told_at: ['loc:inn'], because: 'You let it go.' });
  });

  it('hangs a fact on a deed outside a quest', async () => {
    const calls = renderPanel((_url, init) => (init?.method === 'PUT' ? jsonResponse(view()) : jsonResponse(view({
      document: EMPTY, unpublished: true, saved: true }))));
    await screen.findByRole('heading', { name: 'How It Plays' });
    fireEvent.click(screen.getByRole('tab', { name: /Deeds/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Add a deed' }));
    const fill = (label: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
    fill('What the hero does', 'gave');
    fill('To whom', 'npc:mara');
    fill('Fact', 'mara_owes');
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    const saved = () => JSON.parse(String(calls.filter((call) => call.init?.method === 'PUT').at(-1)?.init?.body)).document;
    await waitFor(() => expect(calls.some((call) => call.init?.method === 'PUT')).toBe(true));
    expect(saved().deed_facts).toEqual([
      { id: 'deed-1', deed: 'gave', who: 'npc:mara', sets: [{ fact: 'mara_owes', value: 'true', told: '' }] }]);
  });

  it("writes prices in the world's own coins and saves them as the internal total (world-economy.md, 3)", async () => {
    const credits = { units: [{ id: 'credit', name: 'credit', plural: 'credits', worth: 1 }] };
    const calls = renderPanel((_url, init) => (init?.method === 'PUT' ? jsonResponse(view()) : jsonResponse(view({
      document: { ...EMPTY, economy: { currency: credits, providers: [PROVIDER] } },
    }))));
    await screen.findByRole('heading', { name: 'How It Plays' });
    fireEvent.click(screen.getByRole('tab', { name: /Economy/ }));
    const price = screen.getByRole('group', { name: 'Price' });
    const amount = within(price).getByRole('spinbutton') as HTMLInputElement;
    expect(amount.value).toBe('50');  // 5 silver is 50 internal units: 50 credits
    expect(within(price).getByText('credits')).toBeInTheDocument();
    fireEvent.change(amount, { target: { value: '125' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    await screen.findByText(/Saved with the world/);
    const put = calls.find((call) => call.init?.method === 'PUT');
    const saved = JSON.parse(String(put?.init?.body)).document.economy;
    expect(saved.currency).toEqual(credits);
    expect(saved.providers[0].sells[0].price).toEqual({ gold: 1, silver: 2, copper: 5 });
  });

  it('names the money in its own section, and an empty one leaves gold, silver and copper', async () => {
    const calls = renderPanel((_url, init) => (init?.method === 'PUT' ? jsonResponse(view()) : jsonResponse(view())));
    await screen.findByRole('heading', { name: 'How It Plays' });
    fireEvent.click(screen.getByRole('tab', { name: /Money/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Add a coin' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Name (one)' }), { target: { value: 'credit' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Name (many)' }), { target: { value: 'credits' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    await screen.findByText(/Saved with the world/);
    const put = calls.find((call) => call.init?.method === 'PUT');
    expect(JSON.parse(String(put?.init?.body)).document.economy.currency).toEqual(
      { units: [{ id: 'coin-1', name: 'credit', plural: 'credits', worth: 1 }] });
  });

  it("switches the game master's stories for the world's new campaigns", async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(view())));
    const switched: boolean[] = [];
    render(
      <QueryClientProvider client={createTestQueryClient()}>
        <RpgWorldPlaySectionsPanel worldId="world:aurelia" storyQuests onStoryQuests={(on) => switched.push(on)} />
      </QueryClientProvider>,
    );
    const toggle = await screen.findByRole('checkbox', { name: /Game master’s stories/ });
    expect(toggle).toBeChecked();
    fireEvent.click(toggle);
    expect(switched).toEqual([false]);
  });
});

describe('RpgWorldPlaySectionsPanel brokers', () => {
  afterEach(() => vi.unstubAllGlobals());

  it("fills an empty Brokers page from World Forge's draft with its keeper's membership (guilds-and-fixers.md, 16)", async () => {
    const broker = { id: 'broker:guild', name: 'the Guild', group_id: 'faction:guild', keeper_ids: ['npc:mara'],
      location_ids: ['loc:inn'], channel: 'board', cut: 10, open_jobs: true,
      ladder: { kind: 'certified', grades: [
        { id: 'f', label: 'F', renown: 0, level: 1 }, { id: 'e', label: 'E', renown: 10, level: 2 },
        { id: 'd', label: 'D', renown: 25, level: 4 }] } };
    const members = [{ group_id: 'faction:guild', members: ['npc:mara'] }];
    const calls = renderPanel((url, init) => {
      if (url.endsWith('/draft-from-lore')) return jsonResponse({ ok: true, world_id: 'world:aurelia',
        document: { ...EMPTY, brokers: [broker], group_members: members } });
      if (init?.method === 'PUT') return jsonResponse(view({ saved: true }));
      return jsonResponse(view());
    });
    expect(await screen.findByRole('heading', { name: 'How It Plays' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Draft empty sections from lore' }));
    expect(await screen.findByText(/World Forge drafted 1 empty section from the lore/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: /Brokers/ }));
    expect(screen.getByDisplayValue('the Guild')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    await waitFor(() => expect(calls.some((call) => call.init?.method === 'PUT')).toBe(true));
    const put = JSON.parse(String(calls.find((call) => call.init?.method === 'PUT')?.init?.body));
    expect(put.document.brokers).toEqual([broker]);
    expect(put.document.group_members).toEqual(members);
  });
});

describe('RpgWorldPlaySectionsPanel word', () => {
  afterEach(() => vi.unstubAllGlobals());

  it("writes the world's own words for word, only what is written (news-and-reputation.md, 12)", async () => {
    const calls = renderPanel((_url, init) => {
      if (init?.method === 'PUT') return jsonResponse(view({ saved: true }));
      return jsonResponse(view());
    });
    expect(await screen.findByRole('heading', { name: 'How It Plays' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: /Word/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Write its words for word' }));
    expect(screen.queryByRole('button', { name: 'Write its words for word' })).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/^Famous/), { target: { value: 'a legend' } });
    fireEvent.change(screen.getByLabelText(/^Its crier/), { target: { value: 'the herald' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    await waitFor(() => expect(calls.some((call) => call.init?.method === 'PUT')).toBe(true));
    const put = JSON.parse(String(calls.find((call) => call.init?.method === 'PUT')?.init?.body));
    expect(put.document.word).toEqual({ crier: 'the herald', levels: { famous: 'a legend' } });
  });
});

describe('RpgWorldPlaySectionsPanel illnesses', () => {
  afterEach(() => vi.unstubAllGlobals());

  it("writes the world's illnesses by kind, and what a creature's bite carries (disease-and-medicine.md, 13)", async () => {
    const wolf = { id: 'creature:wolf', stats: null };
    const calls = renderPanel((_url, init) => jsonResponse(view({
      saved: init?.method === 'PUT', document: { ...EMPTY, bestiary: [wolf] },
      references: { people: [], places: [], items: [], creatures: [{ id: 'creature:wolf', name: 'Fen wolf' }], regions: [], quests: [], shots: [], settlements: [] },
    })));
    expect(await screen.findByRole('heading', { name: 'How It Plays' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: /Bestiary/ }));
    fireEvent.change(screen.getByLabelText('Its bite carries'), { target: { value: 'bite' } });
    fireEvent.click(screen.getByRole('tab', { name: /Illnesses/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Name an illness' }));
    fireEvent.change(screen.getByLabelText(/^Called, with its article/), { target: { value: 'the grey fever' } });
    fireEvent.change(screen.getByLabelText(/^Turns grave/), { target: { value: '15' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    await waitFor(() => expect(calls.some((call) => call.init?.method === 'PUT')).toBe(true));
    const put = JSON.parse(String(calls.find((call) => call.init?.method === 'PUT')?.init?.body));
    expect(put.document.illnesses).toEqual({ fever: { name: 'the grey fever', grave_chance: 15 } });
    expect(put.document.bestiary).toEqual([{ ...wolf, carries: 'bite' }]);
  });
});

describe('the illnesses a world names', () => {
  it('reads and writes them by kind, and never lets two rows share one', () => {
    const stored = { fever: { name: 'the grey fever', sick: [5, 9] }, rot: { symptoms: 'grey at the fingers' } };
    const draft = { illnesses: stored } as never;
    const rows = readIllnesses(draft);
    expect(rows.map((row) => row.kind)).toEqual(['fever', 'rot']);
    expect(rows[0].sick).toEqual({ from: 5, to: 9 });
    expect(writeIllnesses(draft, rows)).toEqual({ illnesses: stored });
    const clashing = writeIllnesses(draft, [{ ...rows[0], kind: 'rot' }, rows[1]]) as unknown as { illnesses: Record<string, unknown> };
    expect(clashing.illnesses).toEqual({ rot: stored.fever, fever: stored.rot });
    expect(writeIllnesses(draft, [])).toEqual({ illnesses: {} });
  });
});
