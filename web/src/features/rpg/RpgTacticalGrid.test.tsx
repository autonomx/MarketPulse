import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../api/errors';
import { renderWithProviders } from '../../test/renderWithProviders';
import { rpgTacticalGridClient } from './api/rpgTacticalGridClient';
import type { RpgMapDefinition } from './api/rpgMapClient';
import drawnFixture from './mapArt/drawnMaps.fixture.json';
import fixture from './rpgTacticalGrid.fixture.json';
import { aimedOnTheGrid } from './rpgGridAiming';
import { RpgTacticalGrid } from './RpgTacticalGrid';
import type { RpgGridView } from './rpgTacticalGridModel';
import { getRpgTurnUiEntries, resetRpgTurnUiStoreForTests } from './rpgTurnUiStore';

const PLAYER = 'player:rpg_fixture';
const MAP = 'rpg_fixture:map:map:aurelia:arrival-grove:1';
const PRICES = { blow: 4, square: 1, hard_square: 2, open_ground: 10, step_clear: 4, close_in: 4 };
const YOUR_TURN: RpgGridView['tactical'] = {
  combat_active: true, round: 1, current_actor_id: PLAYER, your_turn: true, points_left: 8, max_points: 9, first: true,
  end_defence: 2, prices: PRICES, shoots: false, hostile_actor_ids: ['npc:liora-fen'], targets: ['npc:liora-fen'], beside: ['npc:liora-fen'],
  squares: [{ cell: [4, 3], cost: 1, strikes: true, blows: 0, cover: 'none', leaves_guard: [], harm: 0 }, { cell: [4, 1], cost: 3, strikes: false, blows: 1, cover: 'full', leaves_guard: [], harm: 0 }],
};

function view(tactical: RpgGridView['tactical']): RpgGridView {
  return { ...(fixture.observe as unknown as RpgGridView), tactical };
}

afterEach(() => vi.restoreAllMocks());

describe('RpgTacticalGrid', () => {
  it('shows the local map, fog of war, who is here and the map key while exploring', async () => {
    vi.spyOn(rpgTacticalGridClient, 'observe').mockResolvedValue(view({ combat_active: false }));
    const { container } = renderWithProviders(<RpgTacticalGrid heroName="Alyndra" mapInstanceId={MAP} playerActorId={PLAYER} />);

    expect(await screen.findByRole('img', { name: 'Arrival Grove grid, 12 by 8 cells' })).toBeInTheDocument();
    expect(screen.getByText('Exploration')).toBeInTheDocument();
    expect(container.querySelectorAll('.rpg-grid-terrain-unknown').length).toBeGreaterThan(0);
    expect(container.querySelectorAll('.rpg-grid-reachable')).toHaveLength(0);
    const roster = screen.getByRole('region', { name: 'Who is here' });
    expect(within(roster).getByText('Alyndra (you)')).toBeInTheDocument();
    expect(within(roster).getByText('Liora Fen')).toBeInTheDocument();

    fireEvent.click(container.querySelector('[data-cell="5,6"]')!);
    const selected = screen.getByRole('region', { name: 'Selected cell' });
    expect(within(selected).getByText('To Starfall Village')).toBeInTheDocument();
    expect(within(selected).queryByRole('button', { name: 'Move here' })).toBeNull();
  });

  it("shows who fights on the hero's side apart from the foes, and offers to step clear by the server's word", async () => {
    const fight = { ...(fixture.observe as unknown as RpgGridView), projection: { ...(fixture.observe as unknown as RpgGridView).projection, actors: fixture.fight.actors as RpgGridView['projection']['actors'] }, tactical: fixture.fight.tactical as unknown as RpgGridView['tactical'] };
    const observe = vi.spyOn(rpgTacticalGridClient, 'observe').mockResolvedValue(fight);
    const { container, unmount } = renderWithProviders(<RpgTacticalGrid heroName="Alyndra" mapInstanceId={MAP} onCommand={vi.fn()} playerActorId={PLAYER} />);
    await screen.findByText('Your turn');
    expect([...container.querySelectorAll('[data-actor].rpg-grid-token-ally')].map((token) => token.getAttribute('data-actor'))).toEqual(['npc:liora-fen', 'way:guard:1']);
    const roster = screen.getByRole('region', { name: 'Who is here' });
    expect(within(roster).getByText('Caravan Guard · with you')).toBeInTheDocument();
    expect(within(roster).getByText('Echo Wolf · hostile')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Step clear/ })).toBeInTheDocument();
    unmount();
    observe.mockResolvedValue({ ...fight, tactical: { ...fight.tactical, beside: [] } });  // it is close, and its hand doesn't get to them
    renderWithProviders(<RpgTacticalGrid heroName="Alyndra" mapInstanceId={MAP} onCommand={vi.fn()} playerActorId={PLAYER} />);
    await screen.findByText('Your turn');
    expect(screen.queryByRole('button', { name: /^Step clear/ })).toBeNull();
  });

  it("marks the squares a foe's gathered power will strike", async () => {
    vi.spyOn(rpgTacticalGridClient, 'observe').mockResolvedValue(view({ ...YOUR_TURN, locked: [{ actor_id: 'enemy:hag:1', name: 'Fireball', cells: [[4, 3], [4, 1]] }] }));
    const { container } = renderWithProviders(<RpgTacticalGrid heroName="Alyndra" mapInstanceId={MAP} playerActorId={PLAYER} />);
    expect(await screen.findByText('Struck when a gathered power is let loose')).toBeInTheDocument();
    expect(container.querySelectorAll('.rpg-grid-threatened')).toHaveLength(2);
    fireEvent.click(container.querySelector('[data-cell="4,3"]')!);
    expect(screen.getByText("Fireball strikes here on its user's next turn")).toBeInTheDocument();
  });

  it('says in the story what a blow off the grid changed of the hero’s character', async () => {
    resetRpgTurnUiStoreForTests();
    vi.spyOn(rpgTacticalGridClient, 'observe').mockResolvedValue(view(YOUR_TURN));
    vi.spyOn(rpgTacticalGridClient, 'move').mockResolvedValue({ lines: ['You walk.'], your_character: { line: 'Your character: Shifty.' } });
    const { container } = renderWithProviders(<RpgTacticalGrid heroName="Alyndra" mapInstanceId={MAP} playerActorId={PLAYER} sessionId="s1" />);
    await screen.findByText('Your turn');
    fireEvent.click(container.querySelector('[data-cell="4,3"]')!);
    fireEvent.click(screen.getByRole('button', { name: 'Move here, 1 point' }));
    await waitFor(() => expect(getRpgTurnUiEntries('s1').map((entry) => entry.text)).toEqual(['Your character: Shifty.']));
  });

  it('calls a square that costs nothing free', async () => {
    const [near] = YOUR_TURN.squares ?? [];
    vi.spyOn(rpgTacticalGridClient, 'observe').mockResolvedValue(view({ ...YOUR_TURN, squares: [{ ...near, cost: 0 }] }));
    const { container } = renderWithProviders(<RpgTacticalGrid heroName="Alyndra" mapInstanceId={MAP} playerActorId={PLAYER} />);

    expect(await screen.findByText('Your turn')).toBeInTheDocument();
    fireEvent.click(container.querySelector('[data-cell="4,3"]')!);
    expect(screen.getByText('free, with enough left to strike')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Move here, free' })).toHaveTextContent('Move here · free');
  });

  it('lights the squares the points reach, apart those to strike from, says what leaving draws, and moves', async () => {
    vi.spyOn(rpgTacticalGridClient, 'observe').mockResolvedValue(view(YOUR_TURN));
    const move = vi.spyOn(rpgTacticalGridClient, 'move').mockResolvedValue({ lines: ['You walk.', 'Seven points left.'], notices: ['Osk is gravely ill.'] });
    const attack = vi.spyOn(rpgTacticalGridClient, 'attack').mockResolvedValue({ rolls: [], lines: ['You hit Liora Fen for 5.', 'Four points left.'] });
    const { container } = renderWithProviders(<RpgTacticalGrid heroName="Alyndra" mapInstanceId={MAP} playerActorId={PLAYER} />);

    expect(await screen.findByText('Your turn')).toBeInTheDocument();
    expect(screen.getByText('8 of 9')).toBeInTheDocument();
    expect(container.querySelectorAll('.rpg-grid-reachable')).toHaveLength(2);
    expect(container.querySelectorAll('.rpg-grid-strikes')).toHaveLength(1);
    expect(container.querySelector('[data-cell="4,1"] .rpg-grid-draws')?.textContent).toContain('⚔1');
    expect(container.querySelector('[data-cell="4,1"] .rpg-grid-cover-full title')?.textContent).toBe('Full cover from those who shoot');
    expect(container.querySelector('[data-cell="4,3"] .rpg-grid-cover')).toBeNull();
    fireEvent.click(container.querySelector('[data-cell="4,3"]')!);
    expect(screen.getByText('1 point, with enough left to strike')).toBeInTheDocument();
    const go = screen.getByRole('button', { name: 'Move here, 1 point' });
    fireEvent.pointerEnter(go);  // pointing at it dims what it takes
    expect(container.querySelectorAll('.rpg-action-points .is-taken')).toHaveLength(1);
    fireEvent.pointerLeave(go);
    fireEvent.click(go);
    await waitFor(() => expect(move).toHaveBeenCalledWith(MAP, {
      actorId: PLAYER, destination: [4, 3], campaignRevision: 3, mapStateRevision: fixture.observe.projection.map_state_revision }));
    expect(await screen.findByText('You walk. Seven points left. Osk is gravely ill.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Attack Liora Fen, 4 points' }));
    await waitFor(() => expect(attack).toHaveBeenCalledWith(MAP, expect.objectContaining({ targetId: 'npc:liora-fen', keep: false })));
    expect(await screen.findByText('You hit Liora Fen for 5. Four points left.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Keep striking Liora Fen, 2 blows, 8 points' }));
    await waitFor(() => expect(attack).toHaveBeenLastCalledWith(MAP, expect.objectContaining({ keep: true, rollFirst: false })));
  });

  it('counts the shots: what one uses, no more offered than are left, and reloading', async () => {
    const shooting = { ...YOUR_TURN, shoots: true, prices: { ...PRICES, blow: 2 },
      ammunition: { text: 'Pistol rounds · 3 · 2 of 6 loaded', ready: 2, low: true, uses: 'Uses 1 pistol round (2 loaded, 3 left)', reload: 4, can_reload: true } };
    vi.spyOn(rpgTacticalGridClient, 'observe').mockResolvedValue(view(shooting));
    const play = vi.fn();
    renderWithProviders(<RpgTacticalGrid heroName="Alyndra" mapInstanceId={MAP} onCommand={play} playerActorId={PLAYER} />);

    expect(await screen.findByText('Pistol rounds · 3 · 2 of 6 loaded')).toHaveClass('is-low');
    expect(screen.getByText('Uses 1 pistol round (2 loaded, 3 left).')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Keep striking Liora Fen, 2 shots, 4 points' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Reload, 4 points' }));
    expect(play).toHaveBeenCalledWith('I reload.', { family: 'attack', slots: { fight_move: 'reload' } });
  });

  it('asks before leaving a foe that would strike: move, step clear or stay', async () => {
    vi.spyOn(rpgTacticalGridClient, 'observe').mockResolvedValue(view(YOUR_TURN));
    const move = vi.spyOn(rpgTacticalGridClient, 'move')
      .mockRejectedValueOnce(new ApiError(409, JSON.stringify({ detail: { ok: false, error: 'fight_refused', detail: 'Liora Fen will strike as you go. Go anyway?', asks: ['npc:liora-fen'] } })))
      .mockResolvedValueOnce({ lines: ['You walk.'] });
    const play = vi.fn();
    const { container } = renderWithProviders(<RpgTacticalGrid heroName="Alyndra" mapInstanceId={MAP} onCommand={play} playerActorId={PLAYER} />);
    await screen.findByText('Your turn');

    fireEvent.click(container.querySelector('[data-cell="4,1"]')!);
    expect(screen.getByText('One foe would strike as you go', { selector: 'dd' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Move here, 3 points' }));
    const ask = await screen.findByRole('group', { name: 'Go anyway?' });
    expect(within(ask).getByRole('alert')).toHaveTextContent('Liora Fen will strike as you go. Go anyway?');
    fireEvent.click(within(ask).getByRole('button', { name: 'Step clear, 8 points' }));
    expect(play).toHaveBeenCalledWith('I step clear of them.', { family: 'attack', slots: { fight_move: 'step_clear' } });
    expect(screen.queryByRole('group', { name: 'Go anyway?' })).toBeNull();

    move.mockReset();
    move.mockRejectedValueOnce(new ApiError(409, JSON.stringify({ detail: { ok: false, error: 'fight_refused', detail: 'Liora Fen will strike as you go. Go anyway?', asks: ['npc:liora-fen'] } })))
      .mockResolvedValueOnce({ lines: ['You walk.'] });
    fireEvent.click(screen.getByRole('button', { name: 'Move here, 3 points' }));
    fireEvent.click(within(await screen.findByRole('group', { name: 'Go anyway?' })).getByRole('button', { name: 'Move' }));
    await waitFor(() => expect(move).toHaveBeenLastCalledWith(MAP, expect.objectContaining({ destination: [4, 1], leaving: ['npc:liora-fen'] })));
  });

  it('ends the turn with what it gives, and says why a blow can’t be paid for', async () => {
    vi.spyOn(rpgTacticalGridClient, 'observe').mockResolvedValue(view({ ...YOUR_TURN, points_left: 3, first: false, end_defence: 1, squares: [] }));
    const play = vi.fn();
    renderWithProviders(<RpgTacticalGrid heroName="Alyndra" mapInstanceId={MAP} onCommand={play} playerActorId={PLAYER} />);

    expect(await screen.findByText('A blow takes 4 points, and you have 3.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Attack Liora Fen, 4 points' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: /^Step clear/ })).toBeNull();  // only as the first thing of a turn
    fireEvent.click(screen.getByRole('button', { name: 'End turn · +1 defence' }));
    expect(play).toHaveBeenCalledWith('I end my turn.', { family: 'wait' });
  });

  it('shows the attack’s roll first, and Roll makes it and lands its dice (dice.md)', async () => {
    vi.spyOn(rpgTacticalGridClient, 'observe').mockResolvedValue(view(YOUR_TURN));
    const attack = vi.spyOn(rpgTacticalGridClient, 'attack')
      .mockResolvedValueOnce({ turn_taken: false, roll_offer: { label: 'Attack · Liora Fen', low: 1, high: 20, bonus: 3, against: 12,
        against_label: 'Defense', card: {} } })
      .mockResolvedValueOnce({ rolls: [
        { label: 'Attack · Liora Fen', low: 1, high: 20, natural: 15, bonus: 3, total: 18, against: 12, against_label: 'Defense',
          result: 'hit', chosen: true },
        { label: 'Damage', low: 2, high: 7, natural: 5, bonus: 0, total: 5, against: null, against_label: '', result: '' },
      ] });
    renderWithProviders(<RpgTacticalGrid heroName="Alyndra" mapInstanceId={MAP} playerActorId={PLAYER} />);

    fireEvent.click(await screen.findByRole('button', { name: 'Attack Liora Fen, 4 points' }));
    await waitFor(() => expect(attack).toHaveBeenCalledWith(MAP, expect.objectContaining({ rollFirst: true })));
    const offer = await screen.findByRole('group', { name: 'Attack · Liora Fen: roll d20' });
    expect(within(offer).getByText('Defense')).toBeInTheDocument();
    expect(within(offer).getByText('+3')).toBeInTheDocument();

    fireEvent.click(within(offer).getByRole('button', { name: 'Roll d20' }));
    await waitFor(() => expect(attack).toHaveBeenLastCalledWith(MAP, expect.objectContaining({ rollFirst: false })));
    const dice = await screen.findByRole('group', { name: 'Dice' });
    expect(within(dice).getByText('Damage')).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Attack · Liora Fen: roll d20' })).toBeNull();
  });

  it('waits on another actor’s turn without offering moves', async () => {
    vi.spyOn(rpgTacticalGridClient, 'observe').mockResolvedValue(view({
      combat_active: true, round: 2, current_actor_id: 'npc:liora-fen', your_turn: false,
    }));
    const { container } = renderWithProviders(<RpgTacticalGrid heroName="Alyndra" mapInstanceId={MAP} playerActorId={PLAYER} />);

    expect(await screen.findByText("Liora Fen's turn")).toBeInTheDocument();
    expect(container.querySelectorAll('.rpg-grid-reachable')).toHaveLength(0);
  });
});

describe('RpgTacticalGrid as the world rail’s minimap', () => {
  it('zooms toward the hero and back to the whole map, and pans with the arrow keys once zoomed', async () => {
    vi.spyOn(rpgTacticalGridClient, 'observe').mockResolvedValue(view({ combat_active: false }));
    renderWithProviders(<RpgTacticalGrid compact heroName="Alyndra" mapInstanceId={MAP} playerActorId={PLAYER} />);
    const board = await screen.findByRole('img', { name: 'Arrival Grove grid, 12 by 8 cells' });
    const minimap = screen.getByRole('group', { name: /^Minimap/ });
    const transform = () => board.querySelector(':scope > g')!.getAttribute('transform');

    expect(transform()).toBe('matrix(1 0 0 1 0 0)');
    expect(within(minimap).getByRole('button', { name: 'Zoom out' })).toBeDisabled();
    expect(within(minimap).queryByRole('button', { name: 'Show the whole map' })).toBeNull();

    fireEvent.click(within(minimap).getByRole('button', { name: 'Zoom in' }));
    // 1.25x about the hero's square (5,3): its centre, 308,196 in board units, stays where it was.
    expect(transform()).toBe('matrix(1.25 0 0 1.25 -77 -49)');
    fireEvent.keyDown(minimap, { key: 'ArrowRight' });
    expect(transform()).not.toBe('matrix(1.25 0 0 1.25 -77 -49)');

    fireEvent.click(within(minimap).getByRole('button', { name: 'Show the whole map' }));
    expect(transform()).toBe('matrix(1 0 0 1 0 0)');
    expect(screen.queryByRole('heading', { name: 'Who is here' })).toBeNull();  // still the compact card, no side panel
  });

  // Three companions in the grove; the second may hold the square north of the hero, and one is out of sight.
  const PARTY_FIGHT = (() => {
    const seen = fixture.observe as unknown as RpgGridView;
    const at = (actor_id: string, cell: [number, number]) => ({ actor_id, cell, facing: 'south', footprint_width: 1, footprint_height: 1, hidden: false });
    return {
      ...seen,
      projection: { ...seen.projection, actors: [at(PLAYER, [5, 3]), at('npc:mira', [6, 3]), at('npc:bram', [4, 4]), at('enemy:wolf', [5, 2])] },
      tactical: {
        ...YOUR_TURN, hostile_actor_ids: ['enemy:wolf'], ally_actor_ids: ['npc:mira', 'npc:bram', 'npc:ossa'], targets: [], beside: [],
        actor_names: { 'npc:mira': 'Mira', 'npc:bram': 'Bram', 'npc:ossa': 'Ossa', 'enemy:wolf': 'Wolf' },
        squares: [{ cell: [4, 3], cost: 1, strikes: true, blows: 0, cover: 'none', leaves_guard: ['npc:mira'] }],
        party: [{ actor_id: 'npc:mira', cell: [6, 3], may_hold: [[7, 3]] }, { actor_id: 'npc:bram', cell: [4, 4], may_hold: [[4, 3], [3, 4]] }, { actor_id: 'npc:ossa', may_hold: [[4, 3]] }],
        powers: [{ id: 'mend', name: 'Mending Word', price: 4, wants: 'somebody' }],
      },
    } as unknown as RpgGridView;
  })();

  it('marks a creature that was called into the fight, and says who called it', async () => {
    vi.spyOn(rpgTacticalGridClient, 'observe').mockResolvedValue({
      ...PARTY_FIGHT, tactical: { ...PARTY_FIGHT.tactical, called: { 'npc:bram': 'npc:mira' } },
    } as unknown as RpgGridView);
    const { container } = renderWithProviders(<RpgTacticalGrid heroName="Alyndra" mapInstanceId={MAP} onCommand={vi.fn()} playerActorId={PLAYER} />);
    await screen.findByText('Your turn');
    expect(container.querySelectorAll('.rpg-grid-token-called')).toHaveLength(1);
    expect(container.querySelector('[data-actor="npc:bram"] title')).toHaveTextContent('Bram, called by Mira');
  });

  it('knows a big foe on every one of its squares (fight-tactics.md, scenario 46)', async () => {
    const ogre = { actor_id: 'enemy:wolf', cell: [2, 2], facing: 'south', footprint_width: 2, footprint_height: 2, hidden: false };
    vi.spyOn(rpgTacticalGridClient, 'observe').mockResolvedValue({
      ...PARTY_FIGHT,
      projection: { ...PARTY_FIGHT.projection, actors: [PARTY_FIGHT.projection.actors[0]!, ogre] },
      tactical: { ...PARTY_FIGHT.tactical, beside: ['enemy:wolf'], actor_names: { 'enemy:wolf': 'Ogre' } },
    } as unknown as RpgGridView);
    const { container } = renderWithProviders(<RpgTacticalGrid heroName="Alyndra" mapInstanceId={MAP} onCommand={vi.fn()} playerActorId={PLAYER} />);
    await screen.findByText('Your turn');
    const chosen = screen.getByRole('region', { name: 'Selected cell' });
    fireEvent.click(container.querySelector('[data-cell="3,3"]')!);  // the lowest and rightmost of its four
    expect(within(chosen).getByRole('heading', { name: 'Ogre' })).toBeInTheDocument();
    fireEvent.click(container.querySelector('[data-cell="4,3"]')!);
    expect(within(chosen).queryByRole('heading', { name: 'Ogre' })).toBeNull();
    fireEvent.keyDown(screen.getByRole('img', { name: /grid, 12 by 8/ }), { key: 'ArrowLeft' });
    expect(within(chosen).getByRole('heading', { name: 'Ogre' })).toBeInTheDocument();
    expect(container.querySelectorAll('.rpg-grid-token-body')).toHaveLength(1);
    expect(within(chosen).getByRole('button', { name: /^Step clear/ })).toBeInTheDocument();  // two squares off, its hand gets to them
  });

  it('tells a chosen companion which square to hold, and the hero doesn’t walk meanwhile (fight-tactics.md, scenario 44)', async () => {
    vi.spyOn(rpgTacticalGridClient, 'observe').mockResolvedValue(PARTY_FIGHT);
    const move = vi.spyOn(rpgTacticalGridClient, 'move').mockResolvedValue({ lines: ['Moved.'] });
    const onCommand = vi.fn();
    const { container } = renderWithProviders(<RpgTacticalGrid heroName="Alyndra" mapInstanceId={MAP} onCommand={onCommand} playerActorId={PLAYER} />);
    await screen.findByText('Your turn');
    const square = () => container.querySelector('[data-cell="4,3"]')!;

    fireEvent.click(container.querySelector('[data-actor="npc:bram"]')!);
    const orders = screen.getByRole('region', { name: 'Orders for Bram' });
    expect(container.querySelectorAll('.rpg-grid-hold')).toHaveLength(2);
    expect(container.querySelectorAll('.rpg-grid-reachable')).toHaveLength(0);
    fireEvent.click(square());
    fireEvent.doubleClick(square());
    expect(onCommand).toHaveBeenCalledExactlyOnceWith('Bram, hold that spot.', { family: 'order', target_id: 'npc:bram', slots: { order: 'stay', square: '4,3' } });
    expect(move).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: /^Move here/ })).toBeNull();
    fireEvent.click(within(orders).getByRole('button', { name: 'Go round Wolf' }));
    expect(onCommand).toHaveBeenLastCalledWith('Bram, go round Wolf.', { family: 'order', target_id: 'npc:bram', second_target_id: 'enemy:wolf', slots: { order: 'flank' } });
    fireEvent.click(within(orders).getByRole('button', { name: 'Hang back' }));
    expect(onCommand).toHaveBeenLastCalledWith('Bram, hang back.', { family: 'order', target_id: 'npc:bram', slots: { order: 'back' } });

    fireEvent.keyDown(screen.getByRole('img', { name: /grid, 12 by 8/ }), { key: 'Escape' });
    expect(screen.queryByRole('region', { name: 'Orders for Bram' })).toBeNull();
    expect(screen.getByText("Mira won't be beside you")).toBeInTheDocument();  // what the hero's own step there loses
    fireEvent.doubleClick(square());
    await waitFor(() => expect(move).toHaveBeenCalledOnce());
  });

  it('does the same by the keyboard, for a companion out of sight as well', async () => {
    vi.spyOn(rpgTacticalGridClient, 'observe').mockResolvedValue(PARTY_FIGHT);
    const move = vi.spyOn(rpgTacticalGridClient, 'move').mockResolvedValue({ lines: ['Moved.'] });
    const onCommand = vi.fn();
    renderWithProviders(<RpgTacticalGrid heroName="Alyndra" mapInstanceId={MAP} onCommand={onCommand} playerActorId={PLAYER} />);
    await screen.findByText('Your turn');
    const board = screen.getByRole('img', { name: /grid, 12 by 8/ });
    const press = (...keys: string[]) => keys.forEach((key) => fireEvent.keyDown(board, { key }));

    press('ArrowLeft', 'ArrowDown', 'Enter');  // from the hero to Bram
    expect(screen.getByRole('region', { name: 'Orders for Bram' })).toBeInTheDocument();
    press('ArrowUp', 'Enter');
    expect(onCommand).toHaveBeenCalledExactlyOnceWith('Bram, hold that spot.', expect.objectContaining({ slots: { order: 'stay', square: '4,3' } }));
    press('Escape', 'Enter');
    await waitFor(() => expect(move).toHaveBeenCalledOnce());

    fireEvent.click(await screen.findByRole('button', { name: /Ossa/ }));
    expect(screen.getByRole('region', { name: 'Orders for Ossa' })).toHaveTextContent('out of your sight');
    expect(board).toHaveFocus();
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(screen.queryByRole('region', { name: 'Orders for Ossa' })).toBeNull();
  });

  it('aims a mending power at one it reaches, and spends nothing when it is let go', async () => {
    const observe = vi.spyOn(rpgTacticalGridClient, 'observe').mockImplementation(async (_map, _actor, aiming) => (aiming
      ? { ...PARTY_FIGHT, tactical: { ...PARTY_FIGHT.tactical, aim: { power: aiming, reaches: [PLAYER, 'npc:mira'], squares: [] } } } : PARTY_FIGHT));
    const onCommand = vi.fn();
    const { container } = renderWithProviders(<RpgTacticalGrid heroName="Alyndra" mapInstanceId={MAP} onCommand={onCommand} playerActorId={PLAYER} />);
    fireEvent.click(await screen.findByRole('button', { name: /^Aim Mending Word/ }));
    await waitFor(() => expect(container.querySelectorAll('.rpg-grid-token-aimed')).toHaveLength(2));
    expect(observe).toHaveBeenLastCalledWith(MAP, PLAYER, 'mend');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCommand).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /^Aim Mending Word/ }));
    await waitFor(() => expect(container.querySelectorAll('.rpg-grid-token-aimed')).toHaveLength(2));
    fireEvent.click(container.querySelector('[data-actor="npc:bram"]')!);  // out of its range: not to be chosen
    expect(screen.getByRole('button', { name: /^Use it here/ })).toBeDisabled();
    fireEvent.click(container.querySelector('[data-actor="npc:mira"]')!);
    fireEvent.click(screen.getByRole('button', { name: /^Use it here/ }));
    expect(onCommand).toHaveBeenCalledExactlyOnceWith('I use Mending Word on Mira.', { family: 'ability', target_id: 'mend', second_target_id: 'npc:mira' });
  });

  it('puts a burst on a square, and says beforehand what it would take and whom (fight-tactics.md, scenario 45)', async () => {
    const powers = [{ id: 'ball', name: 'Fireball', price: 5, wants: 'square' }, { id: 'lance', name: 'Lance', price: 4, wants: 'somebody' }];
    const fight = { ...PARTY_FIGHT, tactical: { ...PARTY_FIGHT.tactical, powers } } as unknown as RpgGridView;
    const aims: Record<string, unknown> = {
      ball: { power: 'ball', reaches: [], squares: [
        { cell: [5, 2], covers: [[5, 1], [5, 2], [6, 3]], catches: 'Catches Wolf; Mira is standing in it', party: ['npc:mira'] },
        { cell: [5, 1], covers: [[5, 1], [5, 2]], catches: 'Catches Wolf by half', party: [] }] },
      lance: { power: 'lance', reaches: ['enemy:wolf'], squares: [{ cell: [5, 2], covers: [[5, 2], [5, 1], [5, 0]], catches: 'Catches Wolf', party: [] }] },
    };
    vi.spyOn(rpgTacticalGridClient, 'observe').mockImplementation(async (_map, _actor, aiming) => (aiming
      ? { ...fight, tactical: { ...fight.tactical, aim: aims[aiming] } } as unknown as RpgGridView : fight));
    const move = vi.spyOn(rpgTacticalGridClient, 'move').mockResolvedValue({ lines: ['Moved.'] });
    const onCommand = vi.fn();
    const { container } = renderWithProviders(<RpgTacticalGrid heroName="Alyndra" mapInstanceId={MAP} onCommand={onCommand} playerActorId={PLAYER} />);
    fireEvent.click(await screen.findByRole('button', { name: /^Aim Fireball/ }));
    await waitFor(() => expect(container.querySelectorAll('.rpg-grid-hold')).toHaveLength(2));
    const use = () => screen.getByRole('button', { name: /^Use it here/ });
    const board = screen.getByRole('img', { name: /grid, 12 by 8/ });

    fireEvent.click(container.querySelector('[data-cell="4,3"]')!);  // it would catch nobody there: not to be chosen
    expect(use()).toBeDisabled();
    fireEvent.pointerEnter(container.querySelector('[data-cell="5,2"]')!);
    expect(container.querySelectorAll('.rpg-grid-covered')).toHaveLength(3);
    expect(screen.getByText('Catches Wolf; Mira is standing in it.')).toHaveClass('rpg-grid-catches-party');
    fireEvent.pointerLeave(board);
    expect(container.querySelectorAll('.rpg-grid-covered')).toHaveLength(0);
    fireEvent.click(container.querySelector('[data-actor="enemy:wolf"]')!);  // on it stands the wolf: the square is meant
    expect(container.querySelectorAll('.rpg-grid-covered')).toHaveLength(3);
    fireEvent.pointerEnter(container.querySelector('[data-cell="5,1"]')!);  // the words stay those of the chosen square
    expect(screen.getByText('Catches Wolf; Mira is standing in it.')).toBeInTheDocument();
    // Let go with the pointer still on that square, and aimed again by the keys: nothing is said of the old square.
    fireEvent.keyDown(board, { key: 'Escape' });
    fireEvent.click(screen.getByRole('button', { name: /^Aim Fireball/ }));
    await waitFor(() => expect(container.querySelectorAll('.rpg-grid-hold')).toHaveLength(2));
    expect(container.querySelectorAll('.rpg-grid-covered')).toHaveLength(0);
    fireEvent.click(container.querySelector('[data-cell="5,2"]')!);
    ['ArrowUp', 'Enter'].forEach((key) => fireEvent.keyDown(board, { key }));
    expect(screen.getByText('Catches Wolf by half.')).not.toHaveClass('rpg-grid-catches-party');
    expect(onCommand).not.toHaveBeenCalled();
    fireEvent.click(use());
    expect(onCommand).toHaveBeenCalledExactlyOnceWith('I use Fireball there.', { family: 'ability', target_id: 'ball', slots: { square: '5,1' } });
    expect(move).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /^Aim Lance/ }));
    await waitFor(() => expect(container.querySelectorAll('.rpg-grid-token-aimed')).toHaveLength(1));
    expect(container.querySelectorAll('.rpg-grid-hold')).toHaveLength(0);
    fireEvent.click(container.querySelector('[data-actor="enemy:wolf"]')!);
    expect(container.querySelectorAll('.rpg-grid-covered')).toHaveLength(3);
    fireEvent.click(use());
    expect(onCommand).toHaveBeenLastCalledWith('I use Lance on Wolf.', { family: 'ability', target_id: 'lance', second_target_id: 'enemy:wolf' });
  });

  it('shows with the arrow keys alone what a burst would take, before Enter chooses the square', async () => {
    const fight = { ...PARTY_FIGHT, tactical: { ...PARTY_FIGHT.tactical, powers: [{ id: 'ball', name: 'Fireball', price: 5, wants: 'square' }] } } as unknown as RpgGridView;
    const everywhere = Array.from({ length: 96 }, (_, at) => ({ cell: [at % 12, Math.floor(at / 12)], covers: [[at % 12, Math.floor(at / 12)]], catches: '', party: [] }));
    vi.spyOn(rpgTacticalGridClient, 'observe').mockImplementation(async (_map, _actor, aiming) => (aiming
      ? { ...fight, tactical: { ...fight.tactical, aim: { power: 'ball', reaches: [], squares: everywhere } } } as unknown as RpgGridView : fight));
    const { container } = renderWithProviders(<RpgTacticalGrid heroName="Alyndra" mapInstanceId={MAP} onCommand={vi.fn()} playerActorId={PLAYER} />);
    fireEvent.click(await screen.findByRole('button', { name: /^Aim Fireball/ }));
    await waitFor(() => expect(container.querySelectorAll('.rpg-grid-hold').length).toBeGreaterThan(2));
    expect(container.querySelectorAll('.rpg-grid-covered')).toHaveLength(0);
    fireEvent.keyDown(screen.getByRole('img', { name: /grid, 12 by 8/ }), { key: 'ArrowUp' });
    expect(container.querySelectorAll('.rpg-grid-covered')).toHaveLength(1);
    expect(screen.getByRole('button', { name: /^Use it here/ })).toBeDisabled();
  });

  it('puts a barrier on a square and turns it, from its card as well (fight-tactics.md, scenario 45)', async () => {
    const powers = [{ id: 'wall', name: 'Wall of Ash', price: 5, wants: 'way' }, { id: 'lance', name: 'Lance', price: 4, wants: 'somebody' }];
    const fight = { ...PARTY_FIGHT, tactical: { ...PARTY_FIGHT.tactical, powers } } as unknown as RpgGridView;
    const aim = { power: 'wall', reaches: [], squares: [
      { cell: [5, 1], turned: 'across', covers: [[4, 1], [5, 1], [6, 1]], catches: '', party: [] },
      { cell: [5, 1], turned: 'down', covers: [[5, 0], [5, 1]], catches: '', party: [] }] };
    vi.spyOn(rpgTacticalGridClient, 'observe').mockImplementation(async (_map, _actor, aiming) => (aiming
      ? { ...fight, tactical: { ...fight.tactical, aim } } as unknown as RpgGridView : fight));
    const onCommand = vi.fn();
    const { container, unmount } = renderWithProviders(<RpgTacticalGrid heroName="Alyndra" mapInstanceId={MAP} onCommand={onCommand} playerActorId={PLAYER} />);
    await screen.findByRole('button', { name: /^Aim Wall of Ash/ });
    const card = { family: 'ability', target_id: 'wall', slots: {} };
    expect(aimedOnTheGrid({ ...card, target_id: 'lance' })).toBe(false);
    expect(aimedOnTheGrid({ ...card, second_target_id: 'enemy:wolf' })).toBe(false);
    expect(aimedOnTheGrid({ ...card, catching: ['npc:mira'] })).toBe(false);  // "Use it anyway": it was aimed already
    act(() => expect(aimedOnTheGrid(card)).toBe(true));
    expect(onCommand).not.toHaveBeenCalled();

    await waitFor(() => expect(container.querySelectorAll('.rpg-grid-hold')).toHaveLength(1));
    fireEvent.click(container.querySelector('[data-cell="5,1"]')!);
    expect(container.querySelectorAll('.rpg-grid-covered')).toHaveLength(3);
    fireEvent.click(screen.getByRole('button', { name: 'Turn it (R)' }));
    expect(container.querySelectorAll('.rpg-grid-covered')).toHaveLength(2);
    const board = screen.getByRole('img', { name: /grid, 12 by 8/ });
    fireEvent.keyDown(board, { key: 'r', ctrlKey: true });  // the browser's own key, not the grid's
    fireEvent.keyDown(board, { key: 'r' });
    expect(container.querySelectorAll('.rpg-grid-covered')).toHaveLength(3);
    fireEvent.keyDown(board, { key: 'R' });
    fireEvent.click(screen.getByRole('button', { name: /^Use it here/ }));
    expect(onCommand).toHaveBeenCalledExactlyOnceWith('I use Wall of Ash there.',
      { family: 'ability', target_id: 'wall', slots: { square: '5,1', turned: 'down' } });
    unmount();
    expect(aimedOnTheGrid(card)).toBe(false);  // without the grid the game chooses the place
  });

  it('shows what powers left lying, and what a way through it would take', async () => {
    const ground = [
      { id: 'wall:1', kind: 'barrier', name: 'Wall of Ash', cells: [[5, 1], [5, 2]], health: 'battered', rounds: 2 },
      { id: 'fire:1', kind: 'hazard', name: 'Low Fire', cells: [[4, 3]], health: '', rounds: 1 }];
    vi.spyOn(rpgTacticalGridClient, 'observe').mockResolvedValue(view({ ...YOUR_TURN, ground, squares: [
      { cell: [4, 3], cost: 1, strikes: true, blows: 0, cover: 'none', leaves_guard: [], harm: 6 }] } as unknown as RpgGridView['tactical']));
    const { container } = renderWithProviders(<RpgTacticalGrid heroName="Alyndra" mapInstanceId={MAP} playerActorId={PLAYER} />);
    expect(await screen.findByText('Harms whoever is on it')).toBeInTheDocument();
    expect(container.querySelectorAll('.rpg-grid-barrier')).toHaveLength(2);
    expect(container.querySelectorAll('.rpg-grid-hazard')).toHaveLength(1);
    const selected = screen.getByRole('region', { name: 'Selected cell' });
    fireEvent.click(container.querySelector('[data-cell="5,2"]')!);
    expect(within(selected).getByText('Wall of Ash, battered, 2 more rounds')).toBeInTheDocument();
    fireEvent.click(container.querySelector('[data-cell="4,3"]')!);
    expect(within(selected).getByText('Low Fire, one more round')).toBeInTheDocument();
    expect(within(selected).getByText('What lies on the way there takes up to 6 health')).toBeInTheDocument();
  });

  it('names whoever the pointer is over, and the hero as you', async () => {
    vi.spyOn(rpgTacticalGridClient, 'observe').mockResolvedValue(view({ combat_active: false }));
    const { container } = renderWithProviders(<RpgTacticalGrid compact heroName="Alyndra" mapInstanceId={MAP} playerActorId={PLAYER} />);
    const board = await screen.findByRole('img', { name: 'Arrival Grove grid, 12 by 8 cells' });

    fireEvent.pointerEnter(container.querySelector('[data-actor="npc:liora-fen"]')!);
    expect(screen.getByRole('status')).toHaveTextContent('Liora Fen');
    fireEvent.pointerEnter(container.querySelector(`[data-actor="${PLAYER}"]`)!);
    expect(screen.getByRole('status')).toHaveTextContent('Alyndra (you)');
    fireEvent.pointerEnter(container.querySelector('[data-cell="5,6"]')!);  // the exit
    expect(screen.getByRole('status')).toHaveTextContent('Exit to Starfall Village');
    fireEvent.pointerLeave(board);
    expect(screen.queryByRole('status')).toBeNull();
  });
});

describe('RpgTacticalGrid in a drawn room', () => {
  it('lays the grid over the room’s own drawing, square for square (maps.md, "One layout")', async () => {
    const room = drawnFixture.interior as unknown as RpgMapDefinition;
    const rows = room.terrain!.rows;
    const floor = (code: string) => code !== 'x' && code !== '#';
    const heroRow = rows.findIndex((row) => [...row].some(floor));
    const hero: [number, number] = [[...rows[heroRow]!].findIndex(floor), heroRow];
    const base = fixture.observe as unknown as RpgGridView;
    const drawnView: RpgGridView = {
      ...base,
      tactical: { combat_active: false },
      projection: {
        ...base.projection,
        grid: {
          width: rows[0]!.length, height: rows.length, terrain_rows: rows, unknown_code: '?', drawn_from: room.map_id,
          terrain_palette: [
            { code: 'x', terrain_id: 'outside', walkable: false, movement_cost: 10, blocks_sight: true },
            { code: '#', terrain_id: 'wall', walkable: false, movement_cost: 10, blocks_sight: true },
            ...['.', ',', 'k', 'r', 'y', 'n'].map((code) => ({ code, terrain_id: 'floor_plank', walkable: true, movement_cost: 10, blocks_sight: false })),
          ],
        },
        visible_cells: rows.flatMap((row, y) => [...row].map((_code, x) => [x, y] as [number, number])),
        portals: [], zones: [],
        actors: [{ actor_id: PLAYER, cell: hero }],
      },
    };
    vi.spyOn(rpgTacticalGridClient, 'observe').mockResolvedValue(drawnView);
    const fetched: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const path = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      fetched.push(path);
      if (path.includes('/api/rpg/maps/')) return Response.json({ ok: true, map_id: room.map_id, definition_revision: room.definition_revision, definition: room });
      return new Response('not found', { status: 404 });
    }));
    const { container } = renderWithProviders(
      <RpgTacticalGrid heroName="Alyndra" mapInstanceId="s:map:drawn:s:interior:1" playerActorId={PLAYER} sessionId="s" />);

    await waitFor(() => expect(container.querySelector('.rpg-grid-drawn-art .rpg-interior-art')).not.toBeNull());
    expect(fetched.some((path) => path.includes(encodeURIComponent(room.map_id)) || path.includes(room.map_id))).toBe(true);
    const board = screen.getByRole('img', { name: /grid, 24 by 16 cells/ });
    expect(board.getAttribute('viewBox')).not.toBe(`0 0 ${24 * 56} ${16 * 56}`);  // cropped to the building
    expect(container.querySelectorAll('.rpg-grid-terrain-over').length).toBe(24 * 16);
    expect(container.querySelectorAll('rect.rpg-grid-terrain-floor')).toHaveLength(0);  // no flat colours over the art
    expect(container.querySelector(`[data-actor="${PLAYER}"]`)).not.toBeNull();
    // Its furniture is named on every square it stands on (a 2x2 table at 1600,2400, 200 to a square): on hover…
    for (const square of ['7,10', '8,10', '7,11', '8,11']) {
      expect(container.querySelector(`[data-cell="${square}"] > title`)?.textContent).toBe('Table');
    }
    expect(container.querySelector('[data-cell="9,10"] > title')).toBeNull();
    // …and when the square is selected.
    fireEvent.click(container.querySelector('[data-cell="8,11"]')!);
    expect(within(screen.getByRole('region', { name: 'Selected cell' })).getByRole('heading', { name: 'Table' })).toBeTruthy();
    vi.unstubAllGlobals();
  });

  it('draws an authored site’s ground under the world’s own grid when the map chain says it is drawn from it (Q-77)', async () => {
    const room = drawnFixture.interior as unknown as RpgMapDefinition;
    const groundId = 'interior:generated:location:aurelia:arrival-grove';
    const ground: RpgMapDefinition = {
      ...room, map_id: groundId, objects: [], pieces: [],
      labels: [{ id: 'label:grove:scar', text: 'Meridian Scar', x: 1100, y: 500, priority: 40 }],
      bounds: { x: 0, y: 0, width: 12 * 200, height: 8 * 200 },
      terrain: { cell: 200, rows: Array.from({ length: 8 }, () => 'g'.repeat(12)) },
    };
    vi.spyOn(rpgTacticalGridClient, 'observe').mockResolvedValue(view({ combat_active: false }));
    const fetched: string[] = [];
    const chain = (drawnFromGrid: string) => vi.fn(async (input: RequestInfo | URL) => {
      const path = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      fetched.push(path);
      if (path.endsWith('/map-chain')) {
        return Response.json({ ok: true, session_id: 's', location_id: 'location:aurelia:arrival-grove', chain: ['world:generated', groundId], drawn_from_grid: drawnFromGrid });
      }
      if (path.includes('/api/rpg/maps/')) return Response.json({ ok: true, map_id: groundId, definition_revision: ground.definition_revision, definition: ground });
      return new Response('not found', { status: 404 });
    });
    vi.stubGlobal('fetch', chain('map:aurelia:arrival-grove'));
    const { container } = renderWithProviders(<RpgTacticalGrid heroName="Alyndra" mapInstanceId={MAP} playerActorId={PLAYER} sessionId="s" />);
    await waitFor(() => expect(container.querySelector('.rpg-grid-drawn-art .rpg-interior-art')).not.toBeNull());
    expect(screen.getByRole('img', { name: 'Arrival Grove grid, 12 by 8 cells' })).toBeInTheDocument();
    expect(container.querySelector('.rpg-grid-drawn-art .rpg-map-label')?.textContent).toBe('Meridian Scar');  // its areas named
    vi.unstubAllGlobals();

    fetched.length = 0;  // a chain whose last map is drawn from another grid: this grid stays plain
    vi.stubGlobal('fetch', chain('map:elsewhere'));
    const other = renderWithProviders(<RpgTacticalGrid heroName="Alyndra" mapInstanceId={MAP} playerActorId={PLAYER} sessionId="t" />);
    await waitFor(() => expect(fetched.some((path) => path.endsWith('/map-chain'))).toBe(true));
    // Long enough for the chain's answer to be read and, were it a yes, the drawing asked for and drawn (above it is).
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 150)); });
    expect(await screen.findAllByRole('img', { name: 'Arrival Grove grid, 12 by 8 cells' })).toHaveLength(2);
    expect(other.container.querySelector('.rpg-grid-drawn-art')).toBeNull();
    expect(fetched.some((path) => path.includes('/api/rpg/maps/'))).toBe(false);
    vi.unstubAllGlobals();
  });

  it('keeps the plain grid where the place has no drawing', async () => {
    vi.spyOn(rpgTacticalGridClient, 'observe').mockResolvedValue(view({ combat_active: false }));
    const { container } = renderWithProviders(<RpgTacticalGrid heroName="Alyndra" mapInstanceId={MAP} playerActorId={PLAYER} sessionId="s" />);
    expect(await screen.findByRole('img', { name: 'Arrival Grove grid, 12 by 8 cells' })).toBeInTheDocument();
    expect(container.querySelector('.rpg-grid-drawn-art')).toBeNull();
  });
});
