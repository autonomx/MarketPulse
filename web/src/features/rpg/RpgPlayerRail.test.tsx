import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { RpgPicturesValue } from './figures/pictures';
import { animalOf } from './rpgAnimal';
import { currentGoals, RpgPlayerRail } from './RpgPlayerRail';
import { activeQuests, heroStats as previewHeroStats, partyMembers, previewHeroSummary, previewSurvival } from '../../test/rpgUiFixtures';
import { renderWithProviders } from '../../test/renderWithProviders';


const baseRailProps = {
  activeQuests,
  heroStats: previewHeroStats,
  heroSummary: previewHeroSummary,
  partyMembers,
  survival: previewSurvival,
};

const pressing = {
  ...previewSurvival,
  status: 'Warning' as const,
  warnings: ['Hunger High'],
};

describe('RpgPlayerRail', () => {
  it('shows the hero at a glance and leaves the rest to the play bar', () => {
    renderWithProviders(<RpgPlayerRail {...baseRailProps} />);

    expect(screen.getByRole('complementary', { name: 'Player, party, and quests' })).toBeInTheDocument();
    expect(screen.getByText('Alyndra')).toBeInTheDocument();
    expect(screen.getByLabelText('HP 86 / 110')).toBeInTheDocument();
    expect(screen.getByLabelText('XP 7,450 / 12,000')).toBeInTheDocument();
    expect(screen.getByText('Thorin Ironfist')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /The Frostbound Relic/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Add companion/ })).not.toBeInTheDocument();
    expect(screen.queryByText('Longbow of the Boreal Wind')).not.toBeInTheDocument();
  });

  it('shows the guise under the name, a held companion on their line, and what waits beside the quests', () => {
    const [first, ...others] = partyMembers;
    const intrigue = { guise: { look: 'a hooded stranger', name: '', holds: '', wanted: [], seenThrough: [] },
      captives: [{ npcId: 'npc:held', name: first.name, companion: true, by: 'the Ash Band', where: 'the mill' }],
      help: { name: 'Mira', brought: 'a second key' } };
    renderWithProviders(<RpgPlayerRail {...baseRailProps} heroSummary={{ ...previewHeroSummary, intrigue }}
      partyMembers={[{ ...first, npcId: 'npc:held' }, ...others]} />);
    expect(screen.getByLabelText('Your guise')).toHaveTextContent('Going as a hooded stranger');
    expect(screen.getByRole('region', { name: 'Party members' })).toHaveTextContent('Held by the Ash Band at the mill');
    expect(screen.getByRole('region', { name: 'Waiting on you' })).toHaveTextContent('They brought you a second key.');
  });

  it('says when growth points wait and opens where they are spent', () => {
    const onOpenLevelChoice = vi.fn();
    const { rerender } = renderWithProviders(<RpgPlayerRail {...baseRailProps} onOpenLevelChoice={onOpenLevelChoice} />);
    expect(screen.queryByRole('button', { name: /to spend/ })).not.toBeInTheDocument();

    rerender(<RpgPlayerRail {...baseRailProps} heroSummary={{ ...previewHeroSummary, pointsWaiting: 2 }} onOpenLevelChoice={onOpenLevelChoice} />);
    fireEvent.click(screen.getByRole('button', { name: '2 points to spend' }));
    expect(onOpenLevelChoice).toHaveBeenCalledTimes(1);
  });

  it('shows survival only when the needs press', () => {
    const onSelectCommand = vi.fn();
    const { rerender } = renderWithProviders(<RpgPlayerRail {...baseRailProps} onSelectCommand={onSelectCommand} />);
    expect(screen.queryByRole('region', { name: 'Survival status' })).not.toBeInTheDocument();

    rerender(<RpgPlayerRail {...baseRailProps} onSelectCommand={onSelectCommand} survival={pressing} />);
    expect(screen.getByRole('region', { name: 'Survival status' })).toHaveTextContent('Hunger24 / 100');
    fireEvent.click(screen.getByRole('button', { name: 'Rest' }));
    expect(onSelectCommand).toHaveBeenCalledWith('I rest');
  });

  it('says what ails the hero and a companion, and a grave illness plainly (disease-and-medicine.md, 9)', () => {
    const { rerender } = renderWithProviders(<RpgPlayerRail {...baseRailProps} />);
    expect(screen.queryByRole('group', { name: /What ails/ })).toBeNull();

    rerender(<RpgPlayerRail {...baseRailProps} heroSummary={{ ...previewHeroSummary, conditions: [{ label: 'hurt with a broken arm, set' }] }}
      partyMembers={[{ ...partyMembers[0], conditions: [{ label: 'feverish and weak', grave: true }] }]} />);
    const hero = screen.getByRole('group', { name: `What ails ${previewHeroSummary.name}` });
    expect(hero).toHaveTextContent('hurt with a broken arm, set');
    expect(hero).not.toHaveTextContent('Gravely ill');
    const member = screen.getByRole('group', { name: `What ails ${partyMembers[0].name}` });
    expect(member).toHaveTextContent('Gravely ill');
    expect(member).toHaveTextContent('feverish and weak');

    rerender(<RpgPlayerRail {...baseRailProps} heroSummary={{ ...previewHeroSummary, conditions: [{ label: 'gravely ill with a fever', grave: true }] }} />);
    expect(screen.getByRole('group', { name: `What ails ${previewHeroSummary.name}` }).textContent).toBe('gravely ill with a fever');
  });

  it('shows the hero large: painted when ready, else drawn from their look, else their initial', () => {
    const look = { style: 'village', skin: 'tan', hair: 'tied', hairColour: 'auburn', beard: 'none', build: 'average', age: 'adult',
      outfit: 'rogue', colour: 'ink', trim: 'bone', headwear: 'hood', accessory: 'none' } as const;
    const hero = previewHeroSummary;
    const card = () => screen.getByRole('region', { name: 'Your hero' });
    const { rerender } = renderWithProviders(<RpgPlayerRail {...baseRailProps} heroSummary={hero} />);
    expect(card().querySelector('.rpg-hero-portrait')).toBeNull();
    expect(card().querySelector('.rpg-hero-avatar')).toHaveTextContent('A');

    rerender(<RpgPlayerRail {...baseRailProps} heroSummary={{ ...hero, look }} />);
    expect(card().querySelector('.rpg-hero-portrait svg')).not.toBeNull();
    expect(card().querySelector('.rpg-hero-avatar')).toBeNull();

    rerender(<RpgPicturesValue images={{ 'person:player': 'asset:hero' }}><RpgPlayerRail {...baseRailProps} heroSummary={{ ...hero, look }} /></RpgPicturesValue>);
    expect(card().querySelector('.rpg-hero-portrait img')).toHaveAttribute('src', '/api/assets/asset%3Ahero/file');
    expect(card().querySelector('.rpg-hero-portrait svg')).toBeNull();
  });

  it('draws a member by their look beside their name, and only the name without one', () => {
    const look = { style: 'village', skin: 'tan', hair: 'short', hairColour: 'brown', beard: 'full', build: 'broad', age: 'adult',
      outfit: 'guard', colour: 'red', trim: 'gold', headwear: 'helm', accessory: 'none' } as const;
    const members = [
      { avatar: 'D', name: 'Dov Hale', role: 'guide', hp: 'HP 20 / 20', percent: 100, look, npcId: 'npc:dov' },
      { avatar: 'I', name: 'Ines Okoro', role: 'scout', hp: 'HP 18 / 18', percent: 100 },
    ];
    renderWithProviders(<RpgPlayerRail {...baseRailProps} partyMembers={members} />);
    expect(screen.getByText('Dov Hale').querySelector('.rpg-person-badge svg')).not.toBeNull();
    expect(screen.getByText('Ines Okoro').querySelector('svg')).toBeNull();
  });

  it("shows the hero's animal with what it can be told, with no one else in the party too (living-nature.md, 8)", () => {
    const onCardAction = vi.fn();
    const card = { family: 'animal', target_id: 'animal:stay' };
    const animal = animalOf({ animal: { name: 'Ash', kind: 'Grey Wolf', where: 'at your side', manner: 'watchful', hp: 5, max_hp: 12,
      hurt: false, hungry: true, guards: true, orders: [{ label: 'Tell Ash to stay', command: 'I tell Ash to stay here.', card }] } });
    renderWithProviders(<RpgPlayerRail {...baseRailProps} heroSummary={{ ...previewHeroSummary, animal }} onCardAction={onCardAction}
      onSelectCommand={vi.fn()} partyMembers={[]} />);
    const shown = screen.getByRole('article', { name: 'Your animal, Ash' });
    expect(shown).toHaveTextContent('5 / 12');
    expect(shown).toHaveTextContent('Grey Wolf · watchful');
    expect(shown).toHaveTextContent('at your side · guards you · hungry');
    fireEvent.click(screen.getByRole('button', { name: /Tell Ash to stay/ }));
    expect(onCardAction).toHaveBeenCalledWith('I tell Ash to stay here.', card);
    expect(animalOf({ animal: {} })).toBeUndefined();
  });

  it('shows a hireling with their wage and a companion without one (party.md, 1)', () => {
    const members = [
      { avatar: 'D', name: 'Dov Hale', role: 'guide', hp: 'HP 20 / 20', percent: 100, wage: '3 silver a day' },
      { avatar: 'I', name: 'Ines Okoro', role: 'scout', hp: 'HP 18 / 18', percent: 100 },
    ];
    renderWithProviders(<RpgPlayerRail {...baseRailProps} partyMembers={members} />);
    expect(screen.getByLabelText('Hireling, paid 3 silver a day')).toHaveTextContent('Hireling · 3 silver a day');
    expect(screen.getAllByText(/Hireling/)).toHaveLength(1);
  });

  it("shows a member's bond in words and a hireling's offer to stay unpaid, taken up by the join line (party.md, 2)", () => {
    const onSelectCommand = vi.fn();
    const members = [
      { avatar: 'D', name: 'Dov Hale', role: 'guide', hp: 'HP 20 / 20', percent: 100, wage: '3 silver a day', bond: 'Friend', offer: true, romance: 'Drawn to you. They\'d want to be the only one.' },
      { avatar: 'I', name: 'Ines Okoro', role: 'scout', hp: 'HP 18 / 18', percent: 100, bond: 'Strained', waiting: 'Mill' },
      { avatar: 'K', name: 'Kit', role: 'scout', hp: 'HP 0 / 12', percent: 0, down: true, body: 'Starving' },
    ];
    renderWithProviders(<RpgPlayerRail {...baseRailProps} onSelectCommand={onSelectCommand} partyMembers={members} />);
    expect(screen.getByText('Waiting at Mill')).toBeInTheDocument();  // told to wait (party.md, 3)
    expect(screen.getByText('Unconscious')).toBeInTheDocument();  // brought to 0 (party.md, 4)
    expect(screen.getByText('Starving')).toBeInTheDocument();  // their needs in words
    expect(screen.getByText('Friend')).toBeInTheDocument();
    expect(screen.getByText('Strained')).toBeInTheDocument();
    expect(screen.getByText("Drawn to you. They'd want to be the only one.")).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /unpaid/ })).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Keep Dov Hale on, unpaid' }));
    expect(onSelectCommand).toHaveBeenCalledWith('I ask Dov Hale to join my party.');
  });

  it("offers a member's waiting path pick on their card, sent as a grow action (party.md, 5)", () => {
    const onApplyLoadoutAction = vi.fn();
    const members = [
      { avatar: 'D', name: 'Dace', role: 'Lv. 3 guard', hp: 'HP 22 / 22', percent: 100, npcId: 'npc:dace', learn: 1 },
      { avatar: 'I', name: 'Ines Okoro', role: 'scout', hp: 'HP 18 / 18', percent: 100, npcId: 'npc:ines' },
    ];
    renderWithProviders(<RpgPlayerRail {...baseRailProps} onApplyLoadoutAction={onApplyLoadoutAction} partyMembers={members} />);
    expect(screen.getAllByRole('group', { name: /has something to learn/ })).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: '+1 to hit' }));
    expect(onApplyLoadoutAction).toHaveBeenCalledWith({ action: 'grow', choice: 'member:npc:dace:hit', ability_name: 'Dace learns +1 to hit' });
    fireEvent.click(screen.getByRole('button', { name: 'Let them choose' }));
    expect(onApplyLoadoutAction).toHaveBeenLastCalledWith({ action: 'grow', choice: 'member:npc:dace:let', ability_name: 'I let Dace choose what to learn' });
  });

  it("shows a member's powers, and offers those they could take for a pick (powers.md, 8)", () => {
    const onApplyLoadoutAction = vi.fn();
    const members = [{ avatar: 'D', name: 'Dace', role: 'guard', hp: 'HP 22 / 22', percent: 100, npcId: 'npc:dace', learn: 1,
      powers: [{ id: 'mend', name: 'Mend', lines: ['Closes a wound.'], usedToday: true }],
      canLearn: [{ id: 'spark', name: 'Spark', lines: ['Magic · one foe'], usedToday: false }] }];
    renderWithProviders(<RpgPlayerRail {...baseRailProps} onApplyLoadoutAction={onApplyLoadoutAction} partyMembers={members} />);
    expect(screen.getByTitle('Closes a wound.')).toHaveTextContent('Mend (spent until dawn)');
    fireEvent.click(screen.getByRole('button', { name: 'Spark' }));
    expect(onApplyLoadoutAction).toHaveBeenCalledWith({ action: 'grow', choice: 'member:npc:dace:power:spark', ability_name: 'Dace learns Spark' });
  });

  it("shows what a member wears, and takes back what the hero lent them (party.md, 5)", () => {
    const onApplyLoadoutAction = vi.fn();
    const members = [{ avatar: 'D', name: 'Dace', role: 'guard', hp: 'HP 22 / 22', percent: 100, npcId: 'npc:dace',
      gear: [{ slot: 'armour', name: 'Old Coat', lent: false }, { slot: 'weapon', name: 'Iron Sword', lent: true }] }];
    renderWithProviders(<RpgPlayerRail {...baseRailProps} onApplyLoadoutAction={onApplyLoadoutAction} partyMembers={members} />);
    expect(screen.getByText('Old Coat')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Take back' })).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Take back' }));
    expect(onApplyLoadoutAction).toHaveBeenCalledWith({ action: 'take_back', item_name: 'Iron Sword', target: 'npc:dace' });
  });

  it('opens a goal in place to show the quest whole, then the quest log from it; no party card without a party', () => {
    const onOpenQuests = vi.fn();
    renderWithProviders(<RpgPlayerRail {...baseRailProps} onOpenQuests={onOpenQuests} partyMembers={[]} />);
    const goal = screen.getByRole('button', { name: /The Frostbound Relic/ });
    expect(goal).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(goal);
    expect(goal).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Open in quest log' }));
    expect(onOpenQuests).toHaveBeenCalledTimes(1);
    fireEvent.click(goal);
    expect(screen.queryByRole('button', { name: 'Open in quest log' })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Party members' })).not.toBeInTheDocument();
  });

  it('lists every quest under way as a goal, with who gave it, how far along it is and what it promises', () => {
    const quests = [
      { icon: '*', title: 'A Clean Signal', detail: 'Bring the frame back to Brother Static', status: 'active',
        id: 'q1', step: 3, steps: 3, done: ['Found the frame', 'Paid the toll'], giver: 'Brother Static', rewards: ['40 gold'] },
      { icon: '*', title: 'Borrowed Face', detail: 'Secure the body at Black Rain Station', status: 'active',
        id: 'q2', step: 2, steps: 4, done: ['Read the report'], places: ['Black Rain Station'] },
      { icon: '*', title: 'An Offer', detail: 'Hear the broker out', status: 'available', id: 'q3' },
    ];
    renderWithProviders(<RpgPlayerRail {...baseRailProps} activeQuests={quests} />);

    const card = screen.getByRole('region', { name: 'Current goals' });
    expect(card).toHaveTextContent('Goals · 2');
    expect(screen.queryByRole('button', { name: /An Offer/ })).not.toBeInTheDocument();  // on offer, not taken up

    fireEvent.click(screen.getByRole('button', { name: /A Clean Signal/ }));
    expect(card).toHaveTextContent('From Brother Static');
    expect(screen.getByRole('progressbar', { name: 'A Clean Signal: 2 of 3 steps done' })).toBeInTheDocument();
    expect(card).toHaveTextContent('Reward 40 gold');

    fireEvent.click(screen.getByRole('button', { name: /Borrowed Face/ }));  // one open at a time
    expect(screen.queryByRole('progressbar', { name: /A Clean Signal/ })).not.toBeInTheDocument();
    expect(card).toHaveTextContent('Black Rain Station');
  });

  it('names the quests under way as goals, else the first still open, never a finished one', () => {
    const quest = (title: string, status: string) => ({ icon: '*', title, detail: '', status });
    const titles = (quests: ReturnType<typeof quest>[]) => currentGoals(quests).map((goal) => goal.title);
    expect(titles([quest('Done', 'completed'), quest('Later', 'available'), quest('Now', 'active'), quest('Also', 'active')]))
      .toEqual(['Now', 'Also']);
    expect(titles([quest('Done', 'completed'), quest('Later', 'available'), quest('Then', 'available')])).toEqual(['Later']);
    expect(titles([quest('Done', 'completed'), quest('Aside', 'inactive')])).toEqual([]);
  });
});
