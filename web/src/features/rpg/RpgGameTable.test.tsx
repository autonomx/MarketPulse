import { fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../../test/renderWithProviders';
import { rpgGamesClient, type RpgGamePerson, type RpgGamesPage } from './api/rpgGamesClient';
import type { RpgContestState } from './api/rpgTalkClient';
import { RpgContest } from './RpgContest';
import { RpgGameTable } from './RpgGameTable';

const stake = (label: string, cheat = false) => ({
  label, command: `I play dice with Hollis for ${label}${cheat ? ', and cheat' : ''}.`,
  card: { family: 'game', npc_id: 'npc:hollis', stake: label, cheat, offered_turn: 4 },
});

const HOLLIS: RpgGamePerson = {
  npc_id: 'npc:hollis', name: 'Hollis', why_not: '', most: '5 silver', most_why: 'a tenth of what they have',
  games: [{ game_id: 'dice', name: 'Hazard', kind: 'dice', lead: 2, lead_why: 'charisma', stakes: [stake('nothing'), stake('1 silver')],
    cheats: [stake('1 silver', true)] }],
} as unknown as RpgGamePerson;

function show(people: RpgGamePerson[]) {
  const page = vi.spyOn(rpgGamesClient, 'page').mockResolvedValue({ ok: true, people } as unknown as RpgGamesPage);
  const onCardAction = vi.fn();
  renderWithProviders(<RpgGameTable onCardAction={onCardAction} person={{ id: 'npc:hollis', name: 'Hollis' }} sessionId="c1" />);
  return { page, onCardAction };
}

function open() {
  const details = screen.getByText('Ask Hollis for a game').closest('details')!;
  details.open = true;
  fireEvent(details, new Event('toggle'));
}

afterEach(() => vi.restoreAllMocks());

describe('RpgGameTable', () => {
  it('reads the games only once it is opened, and plays the card the game made', async () => {
    const { page, onCardAction } = show([HOLLIS]);
    expect(page).not.toHaveBeenCalled();
    open();
    const stakes = await screen.findByRole('group', { name: 'Play Hazard with Hollis for' });
    expect(screen.getByText('For 5 silver at most: a tenth of what they have')).toBeInTheDocument();
    fireEvent.click(within(stakes).getByRole('button', { name: '1 silver' }));
    expect(onCardAction).toHaveBeenCalledWith('I play dice with Hollis for 1 silver.', stake('1 silver').card);
  });

  it('keeps cheating apart, with what it risks', async () => {
    show([HOLLIS]);
    open();
    expect(await screen.findByText(/it is an offence/)).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Cheat Hollis at Hazard for', hidden: true })).toBeInTheDocument();
  });

  it('says why somebody will not play', async () => {
    show([{ ...HOLLIS, why_not: 'Hollis won’t play with a cheat.', games: [] }]);
    open();
    expect(await screen.findByText('Hollis won’t play with a cheat.')).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
  });
});

const CONTEST: RpgContestState = {
  id: 'feast:4', name: 'The archery', festival: 'Harvest fair', place: 'The green', stage: 'open', said: 'It begins at 14:00.',
  fee: '2 silver', first_prize: '3 gold', second_prize: '1 gold',
  actions: [{ label: 'Enter', command: 'I enter the archery.', card: { family: 'contest', act: 'enter', offered_turn: 4 } }], rounds: [],
};

describe('RpgContest', () => {
  it('says the fee, the prizes and the hour, and enters by its card', () => {
    const onCardAction = vi.fn();
    renderWithProviders(<RpgContest contest={CONTEST} onCardAction={onCardAction} />);
    const card = screen.getByRole('region', { name: 'The archery' });
    expect(card).toHaveTextContent('It begins at 14:00. To enter: 2 silver. Prizes: 3 gold to the winner, 1 gold to the second.');
    fireEvent.click(within(card).getByRole('button', { name: 'Enter' }));
    expect(onCardAction).toHaveBeenCalledWith('I enter the archery.', CONTEST.actions[0].card);
    expect(within(card).queryByRole('table')).toBeNull();
  });

  it('shows the rounds once it is decided', () => {
    renderWithProviders(<RpgContest contest={{ ...CONTEST, stage: 'over', actions: [], rounds: [
      { name: 'The final', bouts: [{ winner: 'You', loser: 'Maren', score: '11 to 9' }] }] }} />);
    expect(screen.getByRole('row', { name: 'The final You Maren 11 to 9' })).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
  });
});
