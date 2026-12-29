import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RpgGrowthTree } from './RpgGrowthTree';
import { parseGrowthTree } from './rpgGrowthModel';
import { resetRpgGrowthViewForTests } from './rpgGrowthViewSetting';
import { constellations, twoLines } from './rpgStarLayout';

const ability = (ability_id: string, name: string, more: Record<string, unknown> = {}) => ({
  ability_id, name, icon: '✦', description: `${name}, told.`, kind: 'active', tier: 1, capstone: false, level_required: 1,
  points: 2, skill: { skill_id: 'blades', rank: 1 }, parents: [], cost: {}, cooldown: 0, state: 'locked', needs: [], ...more,
});

/** A path as the session read sends it (rules/player/growth_view.py): two styles on blades, one mastered. */
const payload = {
  growth: {
    level: 9, points: 2, path_id: 'warden', pools: {},
    paths: [{
      path_id: 'warden', name: 'Warden', summary: '', capability: 'combat', chosen: true,
      skills: [
        {
          skill_id: 'blades', name: 'Blades', role: 'weapon', description: '', rank: 2,
          practice: { waiting: 1, toward: 4, earned: 40, needed: 200, maxed: false, can_practise: true },
          ranks: [
            { rank: 1, state: 'owned', effects: '+1 to hit', needs: [] },
            { rank: 2, state: 'owned', effects: '+1 damage', needs: [] },
            { rank: 3, state: 'buy', effects: '+1 to hit', needs: [] },
            { rank: 4, state: 'locked', effects: 'a natural 19 is a critical', needs: [{ need: 'rank', words: 'rank 3 first' }],
              way: { steps: [], ranks: [{ name: 'Blades', rank: 4, practice: 180 }], level: 3, points: 2 } },
            { rank: 5, state: 'locked', effects: '+1 damage', needs: [{ need: 'rank', words: 'rank 4 first' }] },
          ],
          styles: [{ style_id: 'waiting', name: 'The Waiting Blade', summary: 'Let them miss.' }, { style_id: 'gate', name: 'The Gate Stands', summary: '' }],
        },
        {
          skill_id: 'lore', name: 'Lore', role: 'knowledge', description: '', rank: 0,
          practice: { waiting: 0, toward: 1, earned: 5, needed: 50, maxed: false, can_practise: true },
          ranks: [1, 2, 3, 4, 5].map((rank) => ({ rank, state: 'locked', effects: 'better checks', needs: [{ need: 'practice', words: 'practice (5/50)' }] })),
          styles: [],
        },
      ],
      abilities: [
        ability('feint', 'Patient Feint', { style: 'waiting', state: 'owned' }),
        ability('door', 'The Open Door', { style: 'waiting', parents: ['feint'], skill: { skill_id: 'blades', rank: 2 }, state: 'buy' }),
        ability('last', 'The Last Word', {
          style: 'waiting', mastery: true, parents: ['door'], skill: { skill_id: 'blades', rank: 4 }, needs: [{ need: 'level', words: 'level 10' }],
          way: { steps: ['The Open Door', 'The Last Word'], ranks: [{ name: 'Blades', rank: 4 }], level: 10, points: 7 },
        }),
        ability('stand', 'Stand Fast', { style: 'gate' }),
        ability('wall', 'The Wall', { style: 'gate', mastery: true, parents: ['stand'], state: 'closed', needs: [{ need: 'closed', words: 'closed by The Last Word until you retrain' }] }),
        ability('cut', 'Clean Cut'),
        ability('cut_two', 'Second Cut', { parents: ['cut'], skill: null }),
        ability('nerve', 'Nerve', { skill: null }),
      ],
    }],
    attributes: [], services: {}, trail: [],
  },
};

const tree = () => parseGrowthTree(payload)!;

function open(props: Partial<Parameters<typeof RpgGrowthTree>[0]> = {}) {
  const onApplyLoadoutAction = vi.fn();
  render(<RpgGrowthTree disabled={false} onApplyLoadoutAction={onApplyLoadoutAction} onSelectCommand={vi.fn()} selectedSessionId="live" tree={tree()} {...props} />);
  return { onApplyLoadoutAction };
}

describe('the star view', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetRpgGrowthViewForTests();
  });

  it('waits behind a button, is remembered, and goes back to the list', () => {
    open();
    expect(screen.getByRole('group', { name: 'Warden tree' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Show as stars' }));
    expect(screen.queryByRole('group', { name: 'Warden tree' })).not.toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Warden stars' })).toBeInTheDocument();
    expect(window.localStorage.getItem('omnix:rpg:growth-view')).toBe('stars');
    fireEvent.click(screen.getByRole('button', { name: 'Show as a list' }));
    expect(screen.getByRole('group', { name: 'Warden tree' })).toBeInTheDocument();
  });

  it('shows every node of the list, in the same state, with the same needs', () => {
    open();
    const nodes = () => screen.getAllByRole('button', { name: /: (Owned|Can buy|Locked|Closed)/ }).map((node) => node.getAttribute('aria-label')).sort();
    const detail = screen.getByRole('complementary', { name: 'Selected node' });
    const listed = nodes();
    const told = listed.map((name) => { fireEvent.click(screen.getByRole('button', { name: name! })); return detail.textContent; });
    fireEvent.click(screen.getByRole('button', { name: 'Show as stars' }));
    expect(nodes()).toEqual(listed);
    expect(listed).toHaveLength(18);
    expect(listed.map((name) => { fireEvent.click(screen.getByRole('button', { name: name! })); return detail.textContent; })).toEqual(told);
  });

  it('tells a star that is pointed at, with the whole way, and goes back to the chosen one', () => {
    const { onApplyLoadoutAction } = open();
    fireEvent.click(screen.getByRole('button', { name: 'Show as stars' }));
    const detail = screen.getByRole('complementary', { name: 'Selected node' });
    fireEvent.click(screen.getByRole('button', { name: 'The Open Door: Can buy' }));
    const last = screen.getByRole('button', { name: 'The Last Word: Locked, a mastery' });
    fireEvent.mouseEnter(last);
    expect(detail).toHaveTextContent('The whole way: Blades rank 4, The Open Door, The Last Word, from level 10: 7 points in all.');
    fireEvent.mouseLeave(last);
    expect(detail).toHaveTextContent('The Open Door');
    fireEvent.focus(screen.getByRole('button', { name: /^Blades rank 4/ }));
    expect(detail).toHaveTextContent('The whole way: Blades rank 4 (180 more practice), from level 3: 2 points in all.');
    fireEvent.keyDown(screen.getByRole('button', { name: /^Blades rank 3/ }), { key: 'Enter' });
    fireEvent.blur(screen.getByRole('button', { name: /^Blades rank 4/ }));
    fireEvent.click(within(detail).getByRole('button', { name: 'Buy rank 3 · 1 point' }));
    expect(onApplyLoadoutAction).toHaveBeenCalledWith({ action: 'grow', choice: 'skill:blades' });
  });

  it('keeps the practice bar in sight, and filters what is shown', () => {
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Show as stars' }));
    expect(screen.getByRole('progressbar', { name: 'Blades practice' })).toHaveAttribute('aria-valuenow', '40');
    expect(screen.getByText('Rank 3 ready for a point. Practice 40 / 200 toward rank 4')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'What I can buy now' }));
    expect(screen.queryByRole('region', { name: 'Lore, rank 0' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Patient Feint: Owned' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'The Open Door: Can buy' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'What I have' }));
    expect(screen.getByRole('button', { name: 'Patient Feint: Owned' })).toBeInTheDocument();
  });

  it('says so when the filter keeps nothing', () => {
    const poor = tree();
    poor.paths[0].skills.forEach((skill) => skill.ranks.forEach((rank) => { rank.state = 'locked'; }));
    poor.paths[0].abilities.forEach((row) => { row.state = 'locked'; });
    open({ tree: poor });
    fireEvent.click(screen.getByRole('button', { name: 'Show as stars' }));
    fireEvent.click(screen.getByRole('button', { name: 'What I can buy now' }));
    expect(screen.getByText('Nothing on this path can be bought now.')).toBeInTheDocument();
  });

  it('gives each style an arm, joins what the hero has, and puts no star on another', () => {
    const sky = constellations(tree().paths[0]);
    expect(sky.map((stars) => stars.name)).toEqual(['Blades', 'Lore', 'Path abilities']);
    const [blades] = sky;
    const short = (id: string, rank: number) => parseGrowthTree({ growth: { paths: [{ skills: [payload.growth.paths[0].skills[1]],
      abilities: [ability('low', 'Low', { skill: { skill_id: 'lore', rank: 1 } }), ability(id, id, { skill: { skill_id: 'lore', rank } })] }] } })!.paths[0];
    const column = (path: ReturnType<typeof short>) => constellations(path)[0].abilities.map((star) => star.x);
    expect(new Set(column(short('high', 4))).size).toBe(1); // room above: one column
    expect(new Set(column(short('beside', 1))).size).toBe(2);
    const at = (id: string) => blades.abilities.find((star) => star.ability.id === id)!;
    const middle = blades.ranks[0].x;
    expect(new Set(['feint', 'door', 'last'].map((id) => at(id).x)).size).toBe(1);
    expect(at('feint').x).toBeLessThan(middle);
    expect(at('stand').x).toBeGreaterThan(middle);
    expect(at('last').y).toBeLessThan(at('door').y);
    expect(at('last').y).toBeLessThanOrEqual(blades.ranks[3].y);
    expect(blades.lines.filter((line) => line.lit).map((line) => line.key)).toEqual(['rank-2', 'skill-feint']);
    const stars = [...blades.ranks, ...blades.abilities];
    for (const star of stars) {
      expect(star.x).toBeGreaterThan(0);
      expect(star.x).toBeLessThan(blades.width);
      expect(star.y).toBeGreaterThan(0);
      expect(star.y).toBeLessThan(blades.height);
      for (const other of stars) if (other !== star) expect(Math.hypot(star.x - other.x, star.y - other.y)).toBeGreaterThan(48);
    }
    expect(twoLines('Halfway to the Door')).toEqual(['Halfway to', 'the Door']);
  });
});
