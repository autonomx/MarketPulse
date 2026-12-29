import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { RpgCombatSurface } from './RpgCombatSurface';
import type { RpgFightPreview } from './rpgCombatState';

const fight: RpgFightPreview = {
  round: 3,
  yourTurn: true,
  currentName: 'Wren',
  fighters: [
    { id: 'player', name: 'Wren', side: 'party', hp: 70, maxHp: 100, percent: 70, down: false, current: true, conditions: [] },
    { id: 'enemy:wolf:1', name: 'Echo Wolf', side: 'enemy', hp: 0, maxHp: 10, percent: 0, down: true, current: false, conditions: [] },
  ],
};

describe('RpgCombatSurface', () => {
  it('shows whose turn it is and how everyone stands, in turn order', () => {
    render(<RpgCombatSurface fight={fight} />);

    expect(screen.getByRole('heading', { name: 'Your turn' })).toBeInTheDocument();
    expect(screen.getByText('Fight · round 3')).toBeInTheDocument();
    const order = screen.getByRole('list', { name: 'Turn order' });
    const [hero, wolf] = within(order).getAllByRole('listitem');
    expect(hero).toHaveAttribute('aria-current', 'step');
    expect(within(hero).getByRole('img', { name: 'Wren: 70 of 100 health' })).toBeInTheDocument();
    expect(wolf).toHaveTextContent('Out of the fight');
  });

  it("draws a creature's card above its name and a person's badge beside theirs", () => {
    const drawn: RpgFightPreview = { ...fight, fighters: [
      { ...fight.fighters[0], figure: { kind: 'person', seed: 'player', look: { style: 'village', skin: 'fair', hair: 'short',
        hairColour: 'brown', beard: 'none', build: 'average', age: 'adult', outfit: 'hunter', colour: 'green', trim: 'gold',
        headwear: 'none', accessory: 'none' } } },
      { ...fight.fighters[1], figure: { kind: 'creature', seed: 'creature:wolf', look: { style: 'village', plan: 'quadruped',
        build: 'lean', size: 'medium', covering: 'fur', pattern: 'none', colours: { base: 'ash', accent: 'gold', eye: 'gold' },
        head: 'snout', legs: 'paw', tail: 'bushy', wings: 'none', horns: 'none', extras: [], glow: false } } },
    ] };
    render(<RpgCombatSurface fight={drawn} />);

    const [hero, wolf] = within(screen.getByRole('list', { name: 'Turn order' })).getAllByRole('listitem');
    expect(hero.querySelector('.rpg-person-badge svg')).not.toBeNull();
    expect(wolf.querySelector('.rpg-combatant-figure svg[data-plan="quadruped"]')).not.toBeNull();
    expect(within(wolf).queryByRole('img', { name: '' })).toBeNull(); // the drawings are hidden; the names say who
  });

  it('shows the points of the hero’s turn, and reads out how many are left', () => {
    const { container } = render(<RpgCombatSurface fight={{ ...fight, points: { left: 6, most: 9 } }} />);

    expect(screen.getByRole('status')).toHaveTextContent('6 of 9 points');
    expect(container.querySelectorAll('.rpg-action-points-bar i')).toHaveLength(9);
    expect(container.querySelectorAll('.rpg-action-points-bar i.is-spent')).toHaveLength(3);
  });

  it('is not shown outside a fight', () => {
    const { container } = render(<RpgCombatSurface fight={null} />);
    expect(container).toBeEmptyDOMElement();
  });
});
