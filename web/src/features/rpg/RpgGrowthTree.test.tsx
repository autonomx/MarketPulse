import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { RpgGrowthTree } from './RpgGrowthTree';
import { abilityLastingLines, abilityPowerLines, layoutPath, parseGrowthTree, wayLine } from './rpgGrowthModel';

const owned = { state: 'owned', needs: [] };

/** A growth view as the session read sends it (rules/player/growth_view.py). */
const payload = {
  growth: {
    level: 3,
    points: 2,
    path_id: 'gunslinger',
    pools: { stamina: 'Stamina', power: 'RAM' },
    paths: [
      {
        path_id: 'face', name: 'Face', summary: 'Smiles and lies.', capability: 'influence', chosen: false,
        skills: [], abilities: [],
      },
      {
        path_id: 'gunslinger', name: 'Gunslinger', summary: 'Fast hands.', capability: 'combat', chosen: true,
        skills: [
          {
            skill_id: 'pistols', name: 'Pistols', role: 'weapon', description: 'Anything that fires.', rank: 1,
            practice: { waiting: 1, toward: 3, earned: 60, needed: 150, maxed: false, can_practise: true },
            ranks: [
              { rank: 1, effects: '+1 to hit', ...owned },
              { rank: 2, state: 'buy', effects: '+2 damage', needs: [] },
              { rank: 3, state: 'locked', effects: '+1 to hit', needs: [{ need: 'rank', words: 'rank 2 first' }] },
              { rank: 4, state: 'locked', effects: 'a natural 19 is a critical', needs: [{ need: 'rank', words: 'rank 3 first' }] },
              { rank: 5, state: 'locked', effects: '+1 to hit, +1 damage', needs: [{ need: 'rank', words: 'rank 4 first' }] },
            ],
          },
          {
            skill_id: 'reflexes', name: 'Reflexes', role: 'defense', description: '', rank: 0,
            practice: { waiting: 0, toward: 1, earned: 20, needed: 50, maxed: false, can_practise: true },
            ranks: [1, 2, 3, 4, 5].map((rank) => ({
              rank, state: 'locked', effects: '+1 defense',
              needs: [{ need: rank === 1 ? 'practice' : 'rank', words: rank === 1 ? 'practice (20/50)' : `rank ${rank - 1} first` }],
            })),
          },
        ],
        abilities: [
          {
            ability_id: 'quickdraw', name: 'Quickdraw', icon: '⁑', description: 'Two rounds.', kind: 'active', tier: 1,
            capstone: false, level_required: 1, points: 2, skill: { skill_id: 'pistols', rank: 1 }, parents: [],
            augment: null, cost: { Stamina: 6 }, cooldown: 1, hotbar_slot: '1', ...owned,
          },
          {
            ability_id: 'ricochet', name: 'Ricochet', icon: '↯', description: 'Off the wall.', kind: 'active', tier: 2,
            capstone: false, level_required: 3, points: 2, skill: null, parents: ['quickdraw'], augment: null,
            cost: { Stamina: 10 }, cooldown: 2, state: 'buy', needs: [], hotbar_slot: null,
          },
          {
            ability_id: 'dead_eye', name: 'Dead Eye', icon: '◎', description: 'The sight paints them.', kind: 'active',
            tier: 2, capstone: false, level_required: 3, points: 2, skill: { skill_id: 'pistols', rank: 2 }, parents: [],
            augment: 'smartlink', augment_name: 'Smartlink', cost: { Stamina: 12 }, cooldown: 2, state: 'locked',
            needs: [{ need: 'rank', words: 'Pistols 2' }, { need: 'augment', words: 'Smartlink installed' }], hotbar_slot: null,
          },
          {
            ability_id: 'steady', name: 'Steady', icon: '◇', description: 'Breathe.', kind: 'active', tier: 1,
            capstone: false, level_required: 1, points: 2, skill: null, parents: [], augment: null, cost: {},
            cooldown: 0, ...owned, hotbar_slot: null,
          },
        ],
      },
    ],
    attributes: [
      { attribute: 'strength', score: 10, raised: 0, state: 'buy', needs: [] },
      { attribute: 'charisma', score: 11, raised: 1, state: 'locked', needs: [{ need: 'level', words: 'a new level' }] },
    ],
    services: {
      installer: 'Doc', installer_words: ['ripperdoc'], trainer: null, trainer_words: ['fixer', 'trainer'], capacity: 4,
      augments: [{ augment_id: 'smartlink', name: 'Smartlink', description: 'A gun-sight.', installed: false, price: '20 gold', can_install: true, can_remove: false }],
      respec: { points: 3, price: '1 gold', offered: false },
    },
  },
};

function renderTree(props: Partial<Parameters<typeof RpgGrowthTree>[0]> = {}) {
  const onApplyLoadoutAction = vi.fn();
  const onSelectCommand = vi.fn();
  render(
    <RpgGrowthTree
      disabled={false}
      onApplyLoadoutAction={onApplyLoadoutAction}
      onSelectCommand={onSelectCommand}
      selectedSessionId="session-live"
      tree={parseGrowthTree(payload)}
      {...props}
    />,
  );
  return { onApplyLoadoutAction, onSelectCommand };
}

describe('the growth tree', () => {
  it('offers the lessons somebody here gives, for their price', () => {
    const teaches = [{ ability_id: 'veil', name: 'Veil', teacher: 'Orla', choice: 'learn:veil', price: '8 silver', hours: 4 }];
    const growth = { ...payload.growth, services: { ...payload.growth.services, teaches } };
    const { onApplyLoadoutAction } = renderTree({ tree: parseGrowthTree({ growth }) });
    const lessons = screen.getByRole('region', { name: 'Lessons' });
    expect(lessons).toHaveTextContent('Orla teaches it in 4 hours');
    fireEvent.click(within(lessons).getByRole('button', { name: 'Learn · 8 silver' }));
    expect(onApplyLoadoutAction).toHaveBeenLastCalledWith({ action: 'grow', choice: 'learn:veil' });
  });

  it('shows the traces left with whom and when each is gone, and nothing when there are none', () => {
    const trail = [{ who: 'You', owner: 'Orik', entries: [{ place: 'The smithy', power: 'Veil', gone: 'in 5 days' }] }];
    renderTree({ tree: parseGrowthTree({ growth: { ...payload.growth, trail } }) });
    expect(screen.getByRole('region', { name: 'Traces' })).toHaveTextContent('You · with OrikVeil, The smithy: gone in 5 days');
    expect(parseGrowthTree(payload)?.trail).toEqual([]);
  });

  it('says what a power asks for, what is left of it, and what it risks', () => {
    const power = { source: 'Magic', harm: 'fire', law: 'Forbidden here.', tool: 'focus', has_tool: false, supply: 'herb', takes: 2, supply_left: 3, uses_per: 'day', uses_most: 2, uses_left: 1, working: 'A ward, 4 hours', clash: 'Clashes with what guards the gate.', health: 6, had_by: ['Found and studied'], risks: 'It can turn back.' };
    const ability = parseGrowthTree({ growth: { paths: [{ abilities: [{ ability_id: 'a', power }] }] } })!.paths[0].abilities[0];
    expect(abilityPowerLines(ability).slice(-9)).toEqual([
      'Forbidden here.', 'Needs: focus (you have none).', 'Uses up 2 herb (3 left).', '1 of 2 uses left today.',
      'A ward, 4 hours.', 'Clashes with what guards the gate.',
      'Takes 6 of your health as things stand.', 'Found and studied.', 'It can turn back.',
    ]);
  });

  it('lays abilities off their skill rank, their parent, or the path', () => {
    const tree = parseGrowthTree(payload)!;
    const layout = layoutPath(tree.paths[1]);
    expect(layout.bySkill.get('pistols')?.map(({ rank, branch }) => [rank, branch.ability.id])).toEqual([[1, 'quickdraw'], [2, 'dead_eye']]);
    expect(layout.bySkill.get('pistols')?.[0].branch.children.map((child) => child.ability.id)).toEqual(['ricochet']);
    expect(layout.loose.map((branch) => branch.ability.id)).toEqual(['steady']);
  });

  it("opens on the hero's path with the points waiting, every node in its state, and practice on each skill", () => {
    renderTree();
    expect(screen.getByRole('heading', { name: 'Gunslinger' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Gunslinger/ })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('2', { selector: '.rpg-growth-points strong' })).toBeInTheDocument();
    const ranks = within(screen.getByRole('list', { name: 'Pistols ranks' })).getAllByRole('button');
    expect(ranks.map((button) => button.className.match(/rpg-growth-(owned|buy|locked)/)?.[1])).toEqual(['owned', 'buy', 'locked', 'locked', 'locked']);
    expect(screen.getByText('Rank 2 ready for a point. Practice 60 / 150 toward rank 3')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Reflexes practice' })).toHaveAttribute('aria-valuenow', '20');
    expect(screen.getByRole('button', { name: 'Dead Eye: Locked' })).toHaveTextContent('Needs Pistols 2, Smartlink installed');
    expect(screen.getByRole('button', { name: 'Quickdraw: Owned' })).toHaveTextContent('Owned · hotbar 1');
  });

  it('buys the next rank and learns an ability as loadout actions', () => {
    const { onApplyLoadoutAction } = renderTree();
    // The first thing a point can buy is selected: Pistols rank 2.
    const detail = screen.getByRole('complementary', { name: 'Selected node' });
    expect(detail).toHaveTextContent('+2 damage');
    expect(within(detail).getByRole('button', { name: 'Practise for an hour' })).toBeInTheDocument();
    fireEvent.click(within(detail).getByRole('button', { name: 'Buy rank 2 · 1 point' }));
    expect(onApplyLoadoutAction).toHaveBeenLastCalledWith({ action: 'grow', choice: 'skill:pistols' });

    fireEvent.click(screen.getByRole('button', { name: 'Ricochet: Can buy' }));
    fireEvent.click(within(detail).getByRole('button', { name: 'Learn · 2 points' }));
    expect(onApplyLoadoutAction).toHaveBeenLastCalledWith({ action: 'grow', choice: 'ability:ricochet' });
  });

  it('says how an ability lasts, what using it ends, and lets go of the one held', () => {
    const ability = (lasting: string, held = false, ends = '', story: string[] = []) =>
      parseGrowthTree({ growth: { paths: [{ abilities: [{ ability_id: 'a', lasting, held, ends, lasting_help: '+3 to persuading', story_effects: story }] }] } })!.paths[0].abilities[0];
    expect(abilityLastingLines(ability('readied'))).toEqual(['Readied: +3 to persuading, spent by your next try.']);
    expect(abilityLastingLines(ability('sustained', false, 'Blink', ['modify_relationship']))).toEqual([
      'Sustained: +3 to persuading while you hold it, one ability at a time.', 'The rest of what it does is story only.']);
    expect(abilityLastingLines(ability('story'))).toEqual(['Story only: it costs nothing, and no rule counts on it.']);
    expect(abilityLastingLines(ability(''))).toEqual([]);
    expect(ability('sustained', true)).toMatchObject({ held: true, lasting: 'sustained' });
  });

  it('says what a power is in the world’s words', () => {
    const ability = (power: unknown) => parseGrowthTree({ growth: { paths: [{ abilities: [{ ability_id: 'a', power }] }] } })!.paths[0].abilities[0];
    expect(abilityPowerLines(ability({ source: 'the Weave', shape: 'One target', reach: '6 squares', rolls_with: 'Weaving', harm: 'fire', harm_does: 'Burns.' })))
      .toEqual(['the Weave · One target · reach: 6 squares · rolled with Weaving', 'fire: Burns.']);
    expect(abilityPowerLines(ability({ source: 'the Weave', harm: 'fire', harm_does: 'Burns.', plain: true })).at(-1)).toContain('leaves no mark');
    expect(abilityPowerLines(ability({ source: 'Aether', leaves: 'pinned: can’t move, for a turn', finds: ['Finds what is hidden here'], opens: 'Opens any lock' })))
      .toEqual(['Aether', 'Whoever it hits is pinned: can’t move, for a turn.', 'Finds what is hidden here.', 'Opens any lock, without a check.']);
    // fight-tactics.md, scenario 47: what it puts down, and why it would do nothing where there is no fight.
    expect(abilityPowerLines(ability({ source: 'Aether', puts_down: 'Shuts up to 3 squares in a row for 3 rounds', pushes: 'Pushes whoever it hits back 2 squares', refused: 'There is no fight to use Wall of Ash in.' })))
      .toEqual(['Aether', 'Shuts up to 3 squares in a row for 3 rounds.', 'Pushes whoever it hits back 2 squares.', 'Not now: There is no fight to use Wall of Ash in.']);
    expect(abilityPowerLines(ability({ pushes: 'Pushes whoever it hits back 1 square' }))).toEqual(['Pushes whoever it hits back 1 square.']);  // a shove, no power
    expect(abilityPowerLines(ability({}))).toEqual([]);
  });

  it('says that a perk works by itself, what it does, and when it cannot now, and offers no way to use it', () => {
    const own = payload.growth.paths[1];
    const words = "The first two points of ordinary movement in each of your turns are free.";
    const perk = {
      ability_id: 'light_feet', name: 'Light Feet', icon: '◆', description: 'Never where they look.', kind: 'passive', tier: 2,
      capstone: false, level_required: 3, points: 2, skill: { skill_id: 'pistols', rank: 2 }, parents: [], augment: null,
      cost: {}, cooldown: 0, hotbar_slot: null, ...owned, perk: { keeps: 'first_steps', words, stronger: false, idle: true },
    };
    renderTree({ tree: parseGrowthTree({ growth: { ...payload.growth, paths: [{ ...own, abilities: [...own.abilities, perk] }] } }) });
    const node = screen.getByRole('button', { name: /Light Feet/ });
    expect(node).toHaveTextContent('Owned · works by itself');
    fireEvent.click(node);
    const detail = screen.getByRole('complementary', { name: 'Selected node' });
    expect(detail).toHaveTextContent(`Works by itself: ${words}`);
    expect(detail).toHaveTextContent('Not with what is in your hand now.');
    expect(within(detail).queryByRole('button', { name: /hotbar|^Use/i })).not.toBeInTheDocument();
  });

  it('shows a skill’s styles, the whole way to a step, and what another mastery has closed', () => {
    const own = payload.growth.paths[1];
    const step = (id: string, extra: object) => ({
      ability_id: id, name: id, icon: '◆', description: '', kind: 'active', tier: 4, capstone: true, level_required: 9,
      points: 3, skill: { skill_id: 'pistols', rank: 4 }, parents: [], augment: null, cost: {}, cooldown: 0,
      hotbar_slot: null, mastery: true, ...extra,
    });
    const way = { steps: ['Feint', 'Mastered'], ranks: [{ skill_id: 'pistols', name: 'Pistols', rank: 4, more: 3 }], level: 9, points: 8 };
    const closed = 'You are a master of Waiting. Retraining would open this.';
    const abilities = [
      ...own.abilities,
      step('Mastered', { state: 'locked', style: 'waiting', needs: [{ need: 'level', words: 'level 9' }], way }),
      step('Barred', { state: 'closed', style: 'striking', needs: [{ need: 'closed', words: closed }], way: null }),
    ];
    const styles = [{ style_id: 'waiting', name: 'Waiting', summary: 'Let them miss.' }, { style_id: 'striking', name: 'Striking', summary: '' }];
    const skills = own.skills.map((skill, index) => (index ? skill : { ...skill, styles }));
    renderTree({ tree: parseGrowthTree({ growth: { ...payload.growth, paths: [{ ...own, skills, abilities }] } }) });
    expect(screen.getByRole('list', { name: 'Pistols styles' })).toHaveTextContent('Waiting Let them miss.Striking');
    const detail = screen.getByRole('complementary', { name: 'Selected node' });
    fireEvent.click(screen.getByRole('button', { name: 'Mastered: Locked, a mastery' }));
    expect(detail).toHaveTextContent('Waiting · Mastery · 3 points');
    expect(detail).toHaveTextContent('The whole way: Pistols rank 4, Feint, Mastered, from level 9: 8 points in all.');
    fireEvent.click(screen.getByRole('button', { name: 'Barred: Closed, a mastery' }));
    expect(detail).toHaveTextContent(closed);
    expect(detail).not.toHaveTextContent('Needs');
    expect(within(detail).queryByRole('button')).not.toBeInTheDocument();
    expect(wayLine({ steps: ['Feint'], ranks: [], level: 1, points: 1 })).toBe('Feint: 1 point in all');
  });

  it('says what a locked node needs, and puts an owned ability on the hotbar', () => {
    const { onApplyLoadoutAction } = renderTree();
    fireEvent.click(screen.getByRole('button', { name: 'Dead Eye: Locked' }));
    const detail = screen.getByRole('complementary', { name: 'Selected node' });
    expect(detail).toHaveTextContent('Works only with Smartlink installed.');
    expect(within(detail).getByRole('list')).toHaveTextContent('Pistols 2Smartlink installed');
    expect(within(detail).queryByRole('button', { name: /Learn/ })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Steady: Owned' }));
    fireEvent.click(within(detail).getByRole('button', { name: 'Put on hotbar' }));
    expect(onApplyLoadoutAction).toHaveBeenLastCalledWith({ action: 'assign_hotbar', ability_id: 'steady', hotbar_slot: '2' });
  });

  it('raises an attribute, installs an augment, and offers retraining only with someone here', () => {
    const { onApplyLoadoutAction } = renderTree();
    fireEvent.click(screen.getByRole('button', { name: 'Raise strength by 1' }));
    expect(onApplyLoadoutAction).toHaveBeenLastCalledWith({ action: 'grow', choice: 'attribute:strength' });
    expect(screen.getByRole('button', { name: 'Raise charisma by 1' })).toBeDisabled();

    expect(screen.getByText('Doc can install or remove them here.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Install · 20 gold' }));
    expect(onApplyLoadoutAction).toHaveBeenLastCalledWith({ action: 'grow', choice: 'install:smartlink' });

    expect(screen.getByRole('region', { name: 'Retraining' })).toHaveTextContent('A fixer or trainer can give back all 3 points');
    expect(screen.getByRole('button', { name: 'Retrain · 1 gold' })).toBeDisabled();
  });

  it('shows another path, and without a campaign puts the words in the composer', () => {
    const { onSelectCommand, onApplyLoadoutAction } = renderTree({ selectedSessionId: null });
    fireEvent.click(screen.getByRole('button', { name: 'Ricochet: Can buy' }));
    fireEvent.click(screen.getByRole('button', { name: 'Learn · 2 points' }));
    expect(onSelectCommand).toHaveBeenLastCalledWith('learn Ricochet');
    expect(onApplyLoadoutAction).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('tab', { name: 'Face' }));
    expect(screen.getByRole('heading', { name: 'Face' })).toBeInTheDocument();
    expect(screen.getByText('Another path · level 3')).toBeInTheDocument();
  });
});
