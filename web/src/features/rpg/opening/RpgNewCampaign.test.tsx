import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders, stubGateway } from '../../../test/renderWithProviders';
import { openingChoice, titleCard, worldChoice } from '../../../test/rpgTitleCards';
import type { RpgOpeningChoice, RpgWorldChoice } from '../api/rpgTitleClient';
import { RpgNewCampaign } from './RpgNewCampaign';

const ROAD = worldChoice('road');
const SEA = worldChoice('sea', { picture: 'asset:sea cover' });

function stubWorlds(worlds: RpgWorldChoice[], openings: Record<string, RpgOpeningChoice[]>, routes: Parameters<typeof stubGateway>[0] = {}) {
  return stubGateway({
    'GET /api/rpg/title/worlds': () => ({ ok: true, worlds }),
    ...Object.fromEntries(worlds.map((world) => [
      `GET /api/rpg/title/worlds/${world.id}/openings`, () => ({ ok: true, world, openings: openings[world.id] ?? [] }),
    ])),
    ...routes,
  });
}

function open(isOwnHero = false) {
  const calls = { onBack: vi.fn(), onEnterCampaign: vi.fn(), onWorlds: vi.fn() };
  renderWithProviders(<RpgNewCampaign isOwnHero={isOwnHero} {...calls} />);
  return calls;
}
const press = async (name: string | RegExp) => fireEvent.click(await screen.findByRole('button', { name }));
const question = (name: string) => screen.findByRole('heading', { name });

beforeEach(() => { vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null); });
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('A new campaign', () => {
  it('begins with three answers: the world, the opening and a ready-made hero', async () => {
    const sent: unknown[] = [];
    stubWorlds([ROAD, SEA], { sea: [openingChoice('harbour', { recommended: true }), openingChoice('wreck')] }, {
      'POST /api/rpg/quick-start': ({ body }) => { sent.push(body); return { ok: true, card: titleCard('made') }; },
    });
    const { onEnterCampaign } = open();

    expect(await question('Which world?')).toHaveFocus();
    const cover = await screen.findByRole('button', { name: /World sea/ });
    expect(cover.querySelector('img')).toHaveAttribute('src', '/api/assets/asset%3Asea%20cover/content');
    fireEvent.click(cover);

    expect(await question('Where does it begin?')).toHaveFocus();
    expect(await screen.findByRole('button', { name: /Opening harbour/ })).toHaveAttribute('aria-pressed', 'true');
    await press(/Opening wreck/);
    await press('Begin here');

    expect(await question('Who are you?')).toHaveFocus();
    await press(/Corin/);
    fireEvent.change(screen.getByLabelText('Difficulty'), { target: { value: 'harsh' } });
    fireEvent.change(screen.getByLabelText('The story you want'), { target: { value: ' Who sank her? ' } });
    fireEvent.change(screen.getByLabelText('Seed'), { target: { value: '7x7' } });
    await press('Begin');

    await waitFor(() => expect(onEnterCampaign).toHaveBeenCalledWith(expect.objectContaining({ id: 'made' })));
    expect(sent).toEqual([expect.objectContaining({
      world_id: 'sea', scenario_id: 'wreck', hero_id: 'hero:corin', seed: 77, main_story_premise: 'Who sank her?',
      gameplay: expect.objectContaining({ difficulty: 'harsh' }),
    })]);
  });

  it('keeps each answer on the way back', async () => {
    stubWorlds([ROAD], { road: [openingChoice('inn', { recommended: true }), openingChoice('ford')] });
    const { onBack } = open();
    await press(/World road/);
    await press(/Opening ford/);
    await press('Begin here');
    await question('Who are you?');
    await press('Back a step');
    expect(await screen.findByRole('button', { name: /Opening ford/ })).toHaveAttribute('aria-pressed', 'true');
    await press('Back a step');
    await question('Which world?');
    await press(/Title screen/);
    expect(onBack).toHaveBeenCalled();
  });

  it('offers no hero of one\'s own in a story already begun', async () => {
    stubWorlds([ROAD], { road: [openingChoice('middle', { under_way: true })] });
    open();
    await press(/World road/);
    await press('Begin here');
    await question('Who are you?');
    expect(screen.queryByRole('button', { name: 'Make my own' })).not.toBeInTheDocument();
  });

  it('says why a hero couldn\'t begin, and tries the same request again', async () => {
    const sent: Array<{ request_id: string }> = [];
    stubWorlds([ROAD], { road: [openingChoice('inn')] }, {
      'POST /api/rpg/quick-start': ({ body }) => {
        sent.push(body as { request_id: string });
        return sent.length === 1 ? new Response('no', { status: 503 }) : { ok: true, card: titleCard('made') };
      },
    });
    const { onEnterCampaign } = open();
    await press(/World road/);
    await press('Begin here');
    await press('Begin');
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    await press('Try again');
    await waitFor(() => expect(onEnterCampaign).toHaveBeenCalled());
    expect(sent[1].request_id).toBe(sent[0].request_id);
  });

  it('looks a world from elsewhere over before it is played', async () => {
    const shared = worldChoice('far', { state: 'adopt' });
    stubWorlds([ROAD, shared], {}, {
      'GET /api/rpg/world-library': () => ({
        ok: true, scenarios: [], campaigns: [], generation_runs: [],
        worlds: [{ id: 'far', title: 'World far', metadata: { world_bundle_import: { bundle_sha256: 'a'.repeat(64) } } }],
      }),
    });
    open();
    const cover = await screen.findByRole('button', { name: /World far/ });
    expect(cover).toHaveTextContent('look it over first');
    fireEvent.click(cover);
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Where does it begin?' })).not.toBeInTheDocument();
  });

  it('prepares the openings of a world that has none', async () => {
    const bare = worldChoice('bare', { state: 'prepare' });
    stubWorlds([bare], {}, {
      'GET /api/rpg/worlds/bare/library': () => ({
        ok: true, world: { id: 'bare', title: 'World bare', metadata: {} },
        topics: [{ topic_id: 'opening_scenarios', content: { entities: [{ id: 'opening:one' }, { id: 'opening:two' }] } }],
        revisions: [], releases: [], scenarios: [], scenario_revisions: {},
      }),
    });
    open();
    await press(/World bare/);
    expect(await screen.findByText(/has no opening to play yet/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Prepare 2 openings' })).toBeInTheDocument();
  });

  it('goes straight to a hero of one\'s own, and says why when the opening can\'t be read', async () => {
    stubWorlds([ROAD], { road: [openingChoice('inn', { recommended: true })] }, {
      'POST /api/rpg/title/worlds/road/ready': () => Response.json({ detail: { message: 'This world is being repaired.' } }, { status: 409 }),
    });
    const { onBack } = open(true);
    const page = await screen.findByRole('region', { name: 'Make my own hero' });
    expect(await within(page).findByRole('alert')).toBeInTheDocument();
    fireEvent.click(within(page).getByRole('button', { name: 'Back' }));
    expect(onBack).toHaveBeenCalled();
  });
});
