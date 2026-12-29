import type { Page } from '@playwright/test';
import demo from './rpgDemoCampaign.json' with { type: 'json' };

/**
 * The play screen over a mocked gateway: the demo campaign ("Glimmerdeep Pass", level 14) as the real session routes
 * returned it after two turns with the playthrough suite's scripted model. Everything else the app asks for is
 * empty, except what a spec overrides.
 */
export const SESSION_ID: string = demo.session.session_id;

/** What the mocked gateway answers a turn with: an accepted narration, a refusal in the server's words, a roll
 * shown first, or no answer (and perhaps the
 * turn saved a while later, and its story written later still). */
export type RpgTurnAnswer = { narration: string; says?: string } | { refused: string } | { drop: true; takenAfterMs?: number; toldAfterMs?: number } | { offer: string };

export interface RpgMockOptions {
  /** The world's look the session read sends (play-screen-look.md, 6.4). */
  table?: { genre: string; art_style: string };
  /** More of the campaign read, over the demo's own (its ``brokers``, ``stories``). */
  session?: Record<string, unknown>;
  /** Stored in the browser before the page loads, where nothing is stored yet. */
  storage?: Record<string, string>;
  /** The campaigns on the title screen; the demo's own card alone when left out. */
  cards?: Array<Partial<RpgTitleCard> & { id: string }>;
  onRequest?: (method: string, path: string) => void;
  /** Answers each turn; an accepted one is in the campaign's timeline from then on. */
  turn?: (command: string) => RpgTurnAnswer | Promise<RpgTurnAnswer>;
  /** An undo is saved, and its answer lost. */
  undoLost?: boolean;
  /** More committed turns in the log, oldest first. */
  history?: Array<{ player: string; narration: string }>;
  /** The latest turn has two tellings and another may be asked for; the caller may read the prompt inspector. */
  tellings?: boolean;
}

const TELLINGS = [1, 2].map((take) => ({
  take, status: 'ready', style: take === 1 ? '' : 'standard',
  visible_response: { narration: `Telling ${take} of the pass.`, plain_text: `Telling ${take} of the pass.`, messages: [] },
}));
/** As a guest has it: nobody chats in passing until a test turns it on (npc-chatter.md). */
const QUIET = {
  ok: true, recent: [], hour: { calls: 0, tokens: 0, estimated: false }, ceiling: { limit: 60, used: 0 }, pause: null,
  model: { ready: true, local: false, cannot_stop: false },
};
const MODEL_CALL = { id: 1, kind: 'narration', latency_ms: 900 };

/** The routes of another take and of the prompt inspector (takes-inspector-pacing-settings.md), or undefined. */
function tellingsAnswer(method: string, path: string, choice: unknown): object | undefined {
  const [, turnId, rest] = /\/turns\/([^/]+)\/(.+)$/.exec(path) ?? [];
  if (rest === 'takes' || (rest === 'takes/choice' && method === 'PUT')) {
    return {
      ok: true, session_id: SESSION_ID, turn_id: decodeURIComponent(turnId), can_ask: true, reason: '', message: '',
      chosen: rest === 'takes' ? 1 : (choice as { take: number }).take, left: 2, takes: TELLINGS,
    };
  }
  if (path === '/api/rpg/prompt-inspector') return { ok: true, enabled: true, operator: true };
  if (path.endsWith(`${SESSION_ID}/model-calls`)) {
    return { ok: true, session_id: SESSION_ID, turns: [{ turn_id: 'interaction:2', revision: 2, calls: [{ ...MODEL_CALL, outcome: 'accepted' }] }] };
  }
  if (rest !== 'model-calls') return undefined;
  return {
    ok: true, session_id: SESSION_ID, turn_id: 'interaction:2',
    calls: [{
      ...MODEL_CALL, prompt_id: 'rpg.narration', prompt_version: '1', request: { messages: [{ role: 'system', content: 'Tell it.' }] },
      parts: [{ label: 'scene', text: 'The pass.' }], result: { content: 'The wind drops.' }, outcome: { outcome: 'accepted' },
      route: 'local', tokens_in: 10, tokens_out: 5, created_at: '2026-12-18T00:00:00Z',
    }],
  };
}

type Session = typeof demo.session;
type Interaction = Session['session']['runtime_state']['recent_interactions'][number];

function interaction(sequence: number, player: string, narration: string): Interaction {
  const base = demo.session.session.runtime_state.recent_interactions[1];
  const id = `interaction:${sequence}`;
  const response = `narrative:${SESSION_ID}:${id}:1`;
  const visible = { ...base.visible_response, response_id: response, narration, plain_text: narration, messages: [] };
  return {
    ...base,
    interaction_id: id,
    turn_id: `turn:${sequence}`,
    sequence,
    state_revision: sequence,
    simulation_tick: sequence,
    submission_id: `submit:e2e-${sequence}`,
    trace_id: `turn-e2e-${sequence}`,
    narrative_response_id: response,
    player_input: player,
    narration,
    lifecycle: { ...base.lifecycle, turn_id: `turn:${sequence}`, authoritative_response: visible },
    visible_response: visible,
  } as unknown as Interaction;
}

/** A campaign as the title screen reads it (opening-screen.md, 2.2). */
export interface RpgTitleCard {
  id: string; title: string; last_played: string; turns: number; level: number; readable: boolean; style: string;
  hero: { name: string; look: unknown } | null; companions: Array<{ name: string; look: unknown }>;
  place_id: string; place: string; day: number | null; part_of_day: string;
  scene: { ground: string; light: string; sky: string; season: string }; days_left: number | null;
}

const HERO_LOOK = {
  style: 'medieval', skin: 'fair', hair: 'short', hair_colour: 'brown', beard: 'short', build: 'average', age: 'adult',
  outfit: 'cloak', colour: 'green', trim: 'gold', headwear: 'none', accessory: 'none',
};

const DEMO_CARD: RpgTitleCard = {
  id: SESSION_ID, title: 'Glimmerdeep Pass', last_played: '2026-12-18T00:00:00Z', turns: 2, level: 14, readable: true, style: '',
  hero: { name: 'Kaelen', look: HERO_LOOK }, companions: [], place_id: 'place:pass', place: 'Glimmerdeep Pass', day: 4,
  part_of_day: 'evening', scene: { ground: 'street', light: 'dusk', sky: 'clear', season: 'summer' }, days_left: null, picture: '', can_paint: false, painting: false,
};

const hero = (id: string, name: string, what: string, outfit: string, sentence: string) => (
  { id, name, what, sentence, look: { style: 'medieval', skin: 'tan', hair: 'short', hair_colour: 'brown', outfit, colour: 'moss' } });
const QUICK_START = {
  world: 'The Market Road', style: 'medieval', scene: { ground: 'street', light: 'dusk', sky: 'none', season: 'early_autumn' }, scenery: {},
  heroes: [
    hero('hero:wren', 'Wren Ashby', 'Hunter', 'ranger', 'Wren came down from the hills to sell hides and ask after a brother who took the north road.'),
    hero('hero:corin', 'Corin Hale', 'Caravan guard', 'guard', 'Corin walked beside other people\'s wagons for nine years, and the last of them left without paying.'),
    hero('hero:isolde', 'Isolde Marrow', 'Hedge mage', 'mage', 'Isolde has one primer, three spells and a letter that says to wait at the inn.'),
  ],
};

const world = (id: string, title: string, line: string, ground: string, state = 'ready') => (
  { id, title, line, genre: 'fantasy', style: 'medieval', state, picture: '', scene: { ground, light: 'dusk', sky: 'none', season: 'early_autumn' }, scenery: {} });
const WORLDS = [
  world('world:road', 'The Market Road', 'A market town, an inn and a road north that nobody takes twice.', 'street'),
  world('world:aurelia', 'Aurelia: Echoes Beyond the Gate', 'You wake under a broken gate, in a world that has seen strangers before.', 'forest'),
  world('world:hills', 'The Long Hills', 'Sheep, standing stones and three villages that remember a war differently.', 'hills'),
];
const OPENINGS = [
  { id: 'opening:inn', title: 'A room at the Rusty Flagon', description: 'Rain, a full common room, and a stranger who knows your name.', place: 'The Rusty Flagon', level: 1, recommended: true, under_way: false, heroes: QUICK_START.heroes },
  { id: 'opening:mill', title: 'The mill that stopped', description: 'The wheel hangs still. The miller says it is the river, and does not look at it.', place: 'Old Mill', level: 1, recommended: false, under_way: false, heroes: QUICK_START.heroes.slice(0, 1) },
  { id: 'opening:middle', title: 'Start in the middle', description: 'A story already begun, with friends beside you.', place: 'Glimmerdeep Pass', level: 14, recommended: false, under_way: true, heroes: QUICK_START.heroes.slice(1, 2) },
];

/** The title screen's own routes over the mocked campaigns, or undefined. */
function titleAnswer(url: URL, cards: RpgTitleCard[]): object | undefined {
  if (url.pathname === '/api/rpg/title') {
    const asked = url.searchParams.get('campaign_id');
    return {
      ok: true, state: cards.length ? 'returning' : 'first_visit', cards: cards.slice(0, 5),
      remembered: cards.find((card) => card.id === asked) ?? null, quick_start: QUICK_START,
    };
  }
  if (url.pathname === '/api/rpg/title/worlds') return { ok: true, worlds: WORLDS };
  if (/^\/api\/rpg\/title\/worlds\/[^/]+\/openings$/.test(url.pathname)) return { ok: true, world: WORLDS[0], openings: OPENINGS };
  if (url.pathname === '/api/rpg/title/campaigns') {
    const wanted = (url.searchParams.get('search') ?? '').toLowerCase();
    const kept = cards.filter((card) => (card.days_left !== null) === (url.searchParams.get('deleted') === 'true'));
    const found = kept.filter((card) => `${card.title} ${card.place} ${card.hero?.name ?? ''}`.toLowerCase().includes(wanted));
    const from = Number(url.searchParams.get('after') || 0);
    return { ok: true, total: kept.length, next: from + 12 < found.length ? String(from + 12) : '', cards: found.slice(from, from + 12) };
  }
  if (/^\/api\/rpg\/title\/[^/]+\/scenery$/.test(url.pathname)) return { ok: true, scenery: {} };
  const [, id] = /^\/api\/rpg\/title\/([^/]+)\/recap$/.exec(url.pathname) ?? [];
  if (!id) return undefined;
  const card = cards.find((one) => one.id === decodeURIComponent(id));
  return { ok: true, campaign_id: card?.id, recap: `${card?.title}: you shared bread with Tobin and learned the north road is watched. The bell rang twice.` };
}

/** The title screen, with nothing entered. */
export async function openRpgTitle(page: Page, options: RpgMockOptions = {}): Promise<void> {
  await mockRpg(page, options);
  await page.goto('/rpg');
  await page.getByRole('region', { name: 'Omnix RPG title screen' }).waitFor({ timeout: 30_000 });
}

/** The play screen: the title screen first, then its front campaign entered. A page that was playing a moment ago goes
 *  back to its campaign by itself. */
export async function openRpg(page: Page, options: RpgMockOptions = {}): Promise<void> {
  await mockRpg(page, options);
  await page.goto('/rpg');
  const title = page.getByRole('region', { name: 'Omnix RPG title screen' });
  const story = page.getByRole('log', { name: 'Conversation' });
  await title.or(story).first().waitFor({ timeout: 30_000 });
  if (await title.isVisible()) await enterWorld(page);
}

export async function enterWorld(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Enter the world' }).click();
  await page.getByRole('log', { name: 'Conversation' }).waitFor({ timeout: 30_000 });
  // The title's scene fades from in front of the play screen for a moment more.
  await page.locator('.rpg-opening').waitFor({ state: 'detached' });
}

/** The mocked gateway alone, for a spec that starts on another module. */
export async function mockRpg(page: Page, options: RpgMockOptions = {}): Promise<void> {
  const session: Session = structuredClone(demo.session);
  if (options.table) session.table = options.table;
  Object.assign(session.session, options.session);
  const timeline = session.session.runtime_state.recent_interactions as Interaction[];
  for (const turn of options.history ?? []) timeline.push(interaction(timeline.length + 1, turn.player, turn.narration));
  await page.addInitScript((stored) => {
    for (const [key, value] of Object.entries(stored)) {
      if (window.localStorage.getItem(key) === null) window.localStorage.setItem(key, value);
    }
  }, { 'omnix:rpg:selected-session-id': SESSION_ID, ...options.storage });
  await page.route((url) => url.pathname === '/events' || url.pathname.startsWith('/events/'), (route) => route.abort());
  const cards = (options.cards ?? [DEMO_CARD]).map((card) => ({ ...DEMO_CARD, ...card }));
  await page.route((url) => url.pathname.startsWith('/api/'), async (route) => {
    const request = route.request();
    const method = request.method();
    const url = new URL(request.url());
    const path = url.pathname;
    options.onRequest?.(method, path);
    const title = method === 'GET' ? titleAnswer(url, cards) : undefined;
    if (title) return route.fulfill({ json: title });
    const [, movedId, move] = (method === 'POST' && /^\/api\/rpg\/sessions\/([^/]+)\/(delete|restore)$/.exec(path)) || [];
    const moved = cards.find((card) => card.id === decodeURIComponent(movedId ?? ''));
    if (moved) {
      moved.days_left = move === 'delete' ? 30 : null;
      return route.fulfill({ json: move === 'delete' ? { ok: true, session_id: moved.id } : { ok: true, card: moved } });
    }
    if (method === 'POST' && path === '/api/rpg/quick-start') {
      return route.fulfill({ json: { ok: true, card: { ...DEMO_CARD, last_played: new Date().toISOString() } } });
    }
    if (method === 'POST' && options.turn && path === `/api/rpg/sessions/${SESSION_ID}/turn`) {
      const command = String((request.postDataJSON() as { command?: string }).command ?? '');
      const answer = await options.turn(command);
      if ('drop' in answer) {
        const late = interaction(timeline.length + 1, command, 'You come out above the tree line.');
        const { takenAfterMs, toldAfterMs } = answer;
        if (takenAfterMs !== undefined) {
          setTimeout(() => {
            const at = timeline.length;
            const bare = interaction(at + 1, command, 'You climb.');
            timeline.push(toldAfterMs ? { ...bare, narrative_response_id: '' } : { ...late, interaction_id: bare.interaction_id });
            if (toldAfterMs) setTimeout(() => { timeline[at] = { ...late, interaction_id: bare.interaction_id }; }, toldAfterMs);
          }, takenAfterMs);
        }
        return route.abort('failed');
      }
      if ('refused' in answer) return route.fulfill({ status: 409, json: { detail: { message: answer.refused } } });
      if ('offer' in answer) {
        return route.fulfill({ json: { ok: true, contract_version: 'rpg_turn_response_v2', turn_taken: false, roll_offer: { id: 'roll:e2e', label: answer.offer } } });
      }
      const next = interaction(timeline.length + 1, command, answer.narration);
      timeline.push(next);
      return route.fulfill({
        json: {
          ok: true,
          contract_version: 'rpg_turn_response_v2',
          turn_id: next.turn_id,
          interaction_id: next.interaction_id,
          response: answer.narration,
          visible_response: {
            narration: answer.narration,
            messages: answer.says ? [{ kind: 'npc_dialogue', speaker: 'Thorin', text: answer.says }] : [],
          },
          state: { changed_domains: ['runtime'] },
        },
      });
    }
    if (method === 'POST' && path === `/api/rpg/sessions/${SESSION_ID}/rewind`) {
      if (options.undoLost) {
        timeline.push(interaction(timeline.length + 1, 'I undo my last turn.', 'The moment is as it was.'));
        return route.abort('failed');
      }
      return route.fulfill({
        json: {
          ok: true, contract_version: 'rpg_turn_response_v2', interaction_id: 'interaction:undo',
          visible_response: { narration: 'The moment is as it was.', messages: [] }, state: { changed_domains: ['runtime'] },
        },
      });
    }
    const telling = options.tellings ? tellingsAnswer(method, path, method === 'PUT' ? request.postDataJSON() : null) : undefined;
    if (telling && method === 'PUT') {
      const latest = timeline[timeline.length - 1];
      const words = TELLINGS[(request.postDataJSON() as { take: number }).take - 1].visible_response.narration;
      const { interaction_id, turn_id } = latest;
      timeline[timeline.length - 1] = { ...interaction(timeline.length, String(latest.player_input), words), interaction_id, turn_id };
    }
    if (telling) return route.fulfill({ json: telling });
    if (method === 'GET' && path.endsWith('/chatter')) return route.fulfill({ json: QUIET });
    if (path === '/api/rpg/sessions') return route.fulfill({ json: demo.sessions });
    if (path === `/api/rpg/sessions/${SESSION_ID}`) return route.fulfill({ json: session });
    if (path === '/api/jobs') return route.fulfill({ json: { jobs: [] } });
    if (path === '/api/assets') return route.fulfill({ json: { assets: [] } });
    if (path === '/api/reports') return route.fulfill({ json: { reports: [] } });
    return route.fulfill({ status: 404, json: { detail: 'not mocked' } });
  });
}
