import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { rpgTradesClient, type RpgTradeAction, type RpgTradeHeld, type RpgTradesPage } from './api/rpgTradesClient';
import { buildSelectedItemActions } from './rpgItemUiState';
import { RpgTradesTab } from './RpgTradesTab';
import { createTestQueryClient } from '../../test/renderWithProviders';

const action = (label: string, slots: Record<string, unknown>, why_not = ''): RpgTradeAction => ({
  label, command: `I ${label.toLowerCase()}.`, why_not, card: { family: 'craft', offered_turn: 4, ...slots },
});

const held = (trade: string, extra: Partial<RpgTradeHeld> = {}): RpgTradeHeld => ({
  trade, word: trade[0].toUpperCase() + trade.slice(1), level: 'learning', level_word: 'learning', practice: 12,
  next_step: 'Able at 40 practice.', last_learned: false, masterpiece: '', closed: '', ways: [],
  leave: action('Give it up', { act: 'leave', trade }), ...extra,
});

const NOTHING: RpgTradesPage = { ok: true, hours_left: 10, trades: [], makes: [], known_of: [], lessons: [], ground: [] };

function show(page: RpgTradesPage) {
  vi.spyOn(rpgTradesClient, 'page').mockResolvedValue(page);
  const onCardAction = vi.fn();
  render(
    <QueryClientProvider client={createTestQueryClient()}>
      <RpgTradesTab onCardAction={onCardAction} selectedSessionId="session-1" />
    </QueryClientProvider>,
  );
  return onCardAction;
}

afterEach(() => vi.restoreAllMocks());

describe('RpgTradesTab', () => {
  it('says how a trade begins when the hero has none', async () => {
    show(NOTHING);
    expect(await screen.findByText(/You have no trade yet/)).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Taught here' })).toBeNull();
  });

  it('shows three trades, one of them closed for good, with the way that says so', async () => {
    show({ ...NOTHING, trades: [
      held('smithing', { closed: 'Nobody left alive can teach you the last of it.' }),
      held('carpentry', { ways: [{ text: 'Hollis, at the yard', action: action('Ask for it', { act: 'pattern' }, 'You are not friends.') }] }),
      held('healing'),
    ] });
    const trades = await screen.findByRole('region', { name: 'Your trades' });
    expect(within(trades).getByText('Nobody left alive can teach you the last of it.')).toBeInTheDocument();
    expect(within(trades).getAllByRole('button', { name: /^Give it up/ })).toHaveLength(3);
    expect(within(trades).getByRole('button', { name: 'Ask for it' })).toBeDisabled();
    expect(within(trades).getByText('You are not friends.')).toBeInTheDocument();
  });

  it('says what the ground gives, and gathers it by its card', async () => {
    const take = { ...action('Gather', { family: 'provision', provision: 'gather', good: 'timber' }), command: 'I gather timber here.' };
    const onCardAction = show({ ...NOTHING, ground: [
      { good: 'timber', name: 'Timber', units: 4, room: 2, take },
      { good: 'metal', name: 'Metal', units: 0, room: 0, take: action('Gather', {}, 'You have no room for it.') },
    ] });
    const ground = await screen.findByRole('region', { name: 'What this ground gives' });
    expect(within(ground).getByText('4 here, room for 2')).toBeInTheDocument();
    expect(within(ground).getByRole('button', { name: 'Gather: Metal' })).toBeDisabled();
    fireEvent.click(within(ground).getByRole('button', { name: 'Gather: Timber' }));
    expect(onCardAction).toHaveBeenLastCalledWith(take.command, take.card);
  });

  it('sends the card of its row unchanged', async () => {
    const lesson = action('Take the lesson', { act: 'lesson', target_id: 'npc:mara' });
    const make = action('Make it', { act: 'make', target_id: 'item:knife', agreed: ['rounding'] });
    const withOre = action('With Moon Ore', { act: 'make', target_id: 'item:knife', slots: { with: 'row:ore' } });
    const onCardAction = show({
      ...NOTHING,
      lessons: [{ kind: 'lesson', npc_id: 'npc:mara', who: 'Mara', what: 'Smithing', trade: 'smithing', price: '', hours: 4, take: lesson }],
      makes: [{
        definition_id: 'item:knife', name: 'Knife', amount: 'a knife', rarity: 'common', trade: 'smithing', trade_word: 'smithing',
        station: 'forge', stations: ['The Rusty Flagon'], at_own: false, rent: null, hours: 1,
        inputs: [{ name: 'metal', need: 1, have: 2 }], odds: { rougher: 20, as_meant: 70, finer: 10 }, shots: false, note: '',
        specials: [{ name: 'Moon Ore', gives: 'it is of silver', use: withOre }],
        make,
      }],
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Take the lesson: Smithing, from Mara' }));
    expect(onCardAction).toHaveBeenLastCalledWith(lesson.command, lesson.card);
    expect(screen.getByText(/for nothing/)).toBeInTheDocument();
    expect(screen.getByText(/you know one in The Rusty Flagon/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Make it: Knife' }));
    expect(onCardAction).toHaveBeenLastCalledWith(make.command, make.card);
    const materials = screen.getByRole('list', { name: 'Special materials for Knife' });
    expect(within(materials).getByText(/it is of silver/)).toBeInTheDocument();
    fireEvent.click(within(materials).getByRole('button', { name: 'With Moon Ore: Knife, with Moon Ore' }));
    expect(onCardAction).toHaveBeenLastCalledWith(withOre.command, withOre.card);
  });
});

describe('taking a thing of the pack apart', () => {
  const card = { family: 'craft', act: 'take_apart', target_id: 'row:1', offered_turn: 4 };
  const item = { label: 'Sword', icon: 'x', count: '1', itemId: 'row:1', actions: ['drop', 'take_apart'] };

  it('sends the card the game put on the thing', () => {
    const actions = buildSelectedItemActions({
      item: { ...item, turnCards: { take_apart: { command: 'I take it apart.', card } } }, selectedSessionId: 'session-1',
    });
    expect(actions.find((one) => one.kind === 'take_apart')).toMatchObject({
      label: 'Take apart', mode: 'card', command: 'I take it apart.', payload: card, disabled: false,
    });
  });

  it('sends the card for improving it in the same way', () => {
    const improve = { ...card, act: 'improve' };
    const actions = buildSelectedItemActions({
      item: { ...item, actions: ['improve'], turnCards: { improve: { command: 'I improve the Sword.', card: improve } } }, selectedSessionId: 'session-1',
    });
    expect(actions).toEqual([expect.objectContaining({ kind: 'improve', label: 'Improve', mode: 'card', payload: improve })]);
  });

  it('is not offered without a card', () => {
    expect(buildSelectedItemActions({ item, selectedSessionId: 'session-1' }).map((one) => one.kind)).toEqual(['drop']);
  });
});
