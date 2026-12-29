import { act, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../../test/renderWithProviders';
import { pipelineFetch } from '../../api/fetchPipeline';
import { DICE_TUMBLE_MS, RpgDiceTray, RpgRollOfferCard, resetRpgDiceForTests } from './RpgDice';
import { RpgStoryScene } from './RpgStoryScene';
import { resetRpgDiceSettingsForTests, rpgClickToRoll, rpgDiceAnimation, setRpgClickToRoll, setRpgDiceAnimation } from './rpgDiceSettings';
import { diceLine, rpgTurnEntriesFromPayload } from './rpgTurnEntries';
import {
  beginRpgTurnUiSubmission,
  completeRpgTurnUiSubmission,
  getRpgTurnUiEntries,
  installRpgTurnUiFetchInterceptor,
  resetRpgTurnUiStoreForTests,
} from './rpgTurnUiStore';
import type { RpgDiceRollPreview, RpgStoryMessagePreview } from './rpgUiTypes';
import { previewSessionSummary } from '../../test/rpgUiFixtures';

const SNEAK: RpgDiceRollPreview = {
  label: 'Sneak', low: 1, high: 20, natural: 8, bonus: 1, total: 9, against: 10, against_label: 'Difficulty',
  result: 'failure', chosen: true,
};
const OFFER = { label: 'Sneak', low: 1, high: 20, bonus: 1, against: 10, against_label: 'Difficulty',
  card: { family: 'check', check: 'sneak', offered_turn: 4, rolled: true } };

afterEach(() => {
  resetRpgTurnUiStoreForTests();
  resetRpgDiceForTests();
  resetRpgDiceSettingsForTests();
  window.localStorage.clear();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('a throw against somebody else (leisure.md)', () => {
  const GAME: RpgDiceRollPreview = { label: 'Hazard · Hollis', low: 2, high: 12, natural: 9, bonus: 2, total: 11, against: 8,
    against_label: 'Hollis', result: 'success', chosen: true, contested: true };

  it('is two six-sided dice, and is won or lost', () => {
    expect(diceLine(GAME)).toContain(', won');
    expect(diceLine({ ...GAME, result: 'failure' })).toContain(', lost');
    expect(diceLine(SNEAK)).toContain(', failure');
  });

  it('is offered without what is thrown against it', () => {
    renderWithProviders(<RpgRollOfferCard offer={{ ...OFFER, command: 'I play dice.', label: 'Hazard', low: 2, high: 12, against: null, against_label: '', contested: true }} onRoll={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Roll 2d6' })).toBeInTheDocument();
    expect(screen.queryByText('Difficulty')).toBeNull();
  });
});

describe('the dice settings (Q-127)', () => {
  it('are on until turned off, and kept on the device', () => {
    expect(rpgClickToRoll()).toBe(true);
    expect(rpgDiceAnimation()).toBe(true);
    setRpgClickToRoll(false);
    setRpgDiceAnimation(false);
    resetRpgDiceSettingsForTests();
    expect(window.localStorage.getItem('omnix:rpg:click-to-roll')).toBe('off');
    expect(rpgClickToRoll()).toBe(false);
    expect(rpgDiceAnimation()).toBe(false);
  });

  it('start the animation off when the system asks for less motion', () => {
    vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: true } as MediaQueryList);
    expect(rpgDiceAnimation()).toBe(false);
  });
});

describe('a roll with an edge (edge-reactions-and-sustain.md, 2.3)', () => {
  const TWICE: RpgDiceRollPreview = { ...SNEAK, edge: 'disadvantage', other: 14, edges: ['Tried again'] };

  it('lands both dice, dims the one not kept and says why, aloud too', () => {
    setRpgDiceAnimation(false);
    renderWithProviders(<RpgDiceTray id="twice" dice={[TWICE]} animate={false} />);
    expect(document.querySelector('.rpg-die-face-other.is-dropped')?.textContent).toBe('14');
    expect(document.querySelector('.rpg-die-edge')?.textContent).toBe('disadvantage: Tried again');
    expect(diceLine(TWICE)).toBe('Sneak: rolled 8 and 14, disadvantage: Tried again, kept 8, plus 1, 9 against 10, failure');
  });

  it('says one die is rolled when its causes cancel', () => {
    renderWithProviders(<RpgRollOfferCard offer={{ ...OFFER, command: 'I sneak', edge: '', edges: ['Tried again', 'Reeling'] }} />);
    expect(screen.getByText('One die')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Roll d20' })).toBeTruthy();
  });

  it('says both dice and which is kept before the roll, and shows neither', () => {
    renderWithProviders(<RpgRollOfferCard offer={{ ...OFFER, command: 'I sneak', edge: 'advantage', edges: ['Reeling'] }} />);
    expect(screen.getByRole('button', { name: 'Roll 2d20' })).toBeTruthy();
    expect(screen.getByText('Keep the higher · Reeling')).toBeTruthy();
  });
});

describe('the roll shown first (Q-124, Q-126)', () => {
  it('is asked for on a typed turn while Click to roll is on', async () => {
    const seen: (string | null)[] = [];
    const fetchImpl = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      seen.push(new Headers(init?.headers).get('X-Omnix-Rpg-Roll-First'));
      return new Response(JSON.stringify({ ok: true, contract_version: 'rpg_turn_response_v2', turn_taken: false,
        roll_offer: OFFER }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    });
    installRpgTurnUiFetchInterceptor(fetchImpl as typeof fetch);
    const post = () => pipelineFetch('/api/rpg/sessions/session%3Adice/turn', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ command: 'I sneak past' }),
    });
    await post();
    setRpgClickToRoll(false);
    await post();
    expect(seen).toEqual(['1', null]);
  });

  it('is no turn: the line and the offer stand until the next turn begins', () => {
    beginRpgTurnUiSubmission({ sessionId: 'session:dice', submissionId: 'submit:1', command: 'I sneak past' });
    const changed = completeRpgTurnUiSubmission({ sessionId: 'session:dice', submissionId: 'submit:1',
      payload: { ok: true, contract_version: 'rpg_turn_response_v2', turn_taken: false, roll_offer: OFFER } });
    expect(changed).toEqual([]);
    const [line, offer] = getRpgTurnUiEntries('session:dice');
    expect(line.status).toBe('offered');
    expect(offer.messageKind).toBe('roll_offer');
    expect(offer.text).toBe('Sneak · +1 · Difficulty 10');
    expect(offer.rollOffer).toEqual({ ...OFFER, command: 'I sneak past' });
    expect(offer.interactionId).toBeUndefined();  // not a turn of the story

    beginRpgTurnUiSubmission({ sessionId: 'session:dice', submissionId: 'submit:2', command: 'I sneak past' });
    expect(getRpgTurnUiEntries('session:dice').map((entry) => entry.status)).toEqual(['optimistic', 'pending']);
  });

  it('shows the die, the bonus and what it must beat, and Roll sends it', () => {
    const onRoll = vi.fn();
    renderWithProviders(<RpgRollOfferCard offer={{ ...OFFER, command: 'I sneak past' }} onRoll={onRoll} />);
    const card = screen.getByRole('group', { name: 'Sneak: roll d20' });
    expect(within(card).getByText('+1')).toBeInTheDocument();
    expect(within(card).getByText('10')).toBeInTheDocument();
    fireEvent.click(within(card).getByRole('button', { name: 'Roll d20' }));
    expect(onRoll).toHaveBeenCalledWith({ ...OFFER, command: 'I sneak past' });
  });
});

describe('the dice on the turn (Q-123, Q-125)', () => {
  it('come first in the turn, and say their roll in words', () => {
    const entries = rpgTurnEntriesFromPayload('session:dice', 'submit:1', 'interaction:1', {
      visible_response: { narration: 'You slip, and a twig snaps.' },
      outcome: { presentation: { rolls: [SNEAK] } } as never,
    });
    expect(entries.map((entry) => entry.messageKind)).toEqual(['dice', 'narration']);
    expect(entries[0].dice).toEqual([SNEAK]);
    expect(diceLine(SNEAK)).toBe('Sneak: rolled 8, plus 1, 9 against 10, failure');
    expect(diceLine({ ...SNEAK, label: 'Initiative', bonus: 0, total: 8, against: null, result: '' })).toBe('Initiative: rolled 8');
  });

  it('say what a perk did to the roll, aloud too', () => {
    const helped = { ...SNEAK, result: 'cost', notes: ['Read the Room: turned a failure into a success at a cost'] };
    expect(diceLine(helped)).toBe(
      'Sneak: rolled 8, plus 1, 9 against 10, cost, Read the Room: turned a failure into a success at a cost');
    renderWithProviders(<RpgDiceTray id="t:perk" dice={[helped]} animate={false} />);
    expect(screen.getAllByText(/Read the Room: turned a failure/).length).toBeGreaterThan(0);
  });

  it('name what the bonus is made of, leaving out what adds nothing', () => {
    const terms = [{ label: 'Dexterity', value: 2 }, { label: 'Skill', value: 0 }, { label: 'Wounded', value: -1 }];
    renderWithProviders(<RpgDiceTray id="t:terms" dice={[{ ...SNEAK, terms }]} animate={false} />);
    const bonus = within(screen.getByRole('group', { name: 'Dice' })).getByRole('list', { name: 'Bonus' });
    expect(within(bonus).getAllByRole('listitem').map((item) => item.textContent)).toEqual(['Dexterity +2', 'Wounded −1']);
    renderWithProviders(<RpgRollOfferCard offer={{ ...OFFER, terms, command: 'I sneak past' }} />);
    const card = screen.getByRole('group', { name: 'Sneak: roll d20' });
    expect(within(card).getByRole('list', { name: 'Bonus' })).toHaveTextContent('Dexterity +2');
  });

  it('land at once with the animation off', () => {
    renderWithProviders(<RpgDiceTray id="t:1" dice={[SNEAK]} animate={false} />);
    const tray = screen.getByRole('group', { name: 'Dice' });
    expect(within(tray).getByText('8')).toBeInTheDocument();
    expect(within(tray).getByText('Failure')).toBeInTheDocument();
    expect(within(tray).getByText('vs Difficulty 10')).toBeInTheDocument();
    expect(within(tray).getByText('Sneak: rolled 8, plus 1, 9 against 10, failure')).toBeInTheDocument();
  });

  it('tumble, then land on the roll the game made', () => {
    vi.useFakeTimers();
    const landed = vi.fn();
    const damage = { label: 'Damage', low: 2, high: 7, natural: 5, bonus: 0, total: 5, against: null, result: '' };
    const { container } = renderWithProviders(<RpgDiceTray id="t:2" dice={[SNEAK, damage]} animate onLanded={landed} />);
    expect(container.querySelectorAll('.rpg-die.is-rolling')).toHaveLength(2);
    expect(screen.queryByText('Failure')).not.toBeVisible();
    act(() => {
      vi.advanceTimersByTime(DICE_TUMBLE_MS);
    });
    expect(landed).toHaveBeenCalledTimes(1);
    expect(container.querySelectorAll('.rpg-die.is-landed')).toHaveLength(2);
    expect(screen.getByText('Failure')).toBeVisible();
    expect(screen.getByText('2–7')).toBeInTheDocument();  // a damage die named by its range
  });

  it('hold the story back until they land', () => {
    vi.useFakeTimers();
    const messages: RpgStoryMessagePreview[] = [
      { id: 'i:1:player', interactionId: 'i:1', avatar: 'Y', speaker: 'You', text: 'I sneak past', tone: 'player' },
      { id: 'i:1:dice', interactionId: 'i:1', avatar: '⚄', speaker: 'Dice', text: diceLine(SNEAK), tone: 'narrator',
        messageKind: 'dice', dice: [SNEAK] },
      { id: 'i:1:narration', interactionId: 'i:1', avatar: 'O', speaker: 'Omnix (Narrator)', text: 'A twig snaps.',
        tone: 'narrator', messageKind: 'narration' },
    ];
    renderWithProviders(
      <RpgStoryScene recentEvents={[]} storyMessages={messages}
        selectedSessionSummary={{ ...previewSessionSummary, id: 'live-dice' }}>
        <span />
      </RpgStoryScene>,
    );
    expect(screen.getByText('I sneak past')).toBeInTheDocument();
    expect(screen.queryByText('A twig snaps.')).toBeNull();
    act(() => {
      vi.advanceTimersByTime(DICE_TUMBLE_MS);
    });
    expect(screen.getByText('A twig snaps.')).toBeInTheDocument();
  });

  it('show the story at once with the animation off', () => {
    setRpgDiceAnimation(false);
    renderWithProviders(
      <RpgStoryScene recentEvents={[]}
        selectedSessionSummary={{ ...previewSessionSummary, id: 'live-dice-still' }}
        storyMessages={[
          { id: 'i:2:dice', interactionId: 'i:2', avatar: '⚄', speaker: 'Dice', text: '', tone: 'narrator', messageKind: 'dice',
            dice: [SNEAK] },
          { id: 'i:2:narration', interactionId: 'i:2', avatar: 'O', speaker: 'Omnix (Narrator)', text: 'A twig snaps.',
            tone: 'narrator', messageKind: 'narration' },
        ]}>
        <span />
      </RpgStoryScene>,
    );
    expect(screen.getByText('A twig snaps.')).toBeInTheDocument();
  });
});
