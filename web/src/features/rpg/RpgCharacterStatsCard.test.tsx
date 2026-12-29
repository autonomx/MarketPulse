import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { RpgCharacterStatsCard } from './RpgCharacterStatsCard';
import type { RpgAttributePreview } from './rpgUiTypes';

const attributes: RpgAttributePreview[] = [
  { id: 'strength', label: 'Strength', value: 12, modifier: '+1' },
  { id: 'constitution', label: 'Constitution', value: 9, modifier: '-1', growth: 'Health and stamina each level' },
];

describe('RpgCharacterStatsCard', () => {
  it('shows each attribute with its modifier and what it grows', () => {
    render(<RpgCharacterStatsCard hero={{ attributes, pointsWaiting: 0 }} />);

    expect(screen.getByLabelText('Strength 12, modifier +1')).toBeInTheDocument();
    expect(screen.getByText('Health and stamina each level')).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();  // no points wait
  });

  it('shows the totals fights and checks use, and where each comes from', () => {
    const gearSheet = {
      fights: [{ label: 'accuracy', total: '3', from: [{ name: 'Iron Dagger', amount: '+1' }, { name: 'dexterity', amount: '+2' }] }],
      checks: [{ label: 'sneak checks', total: '+1', from: [{ name: 'Cloak of the Owl', amount: '+2' }, { name: 'armour', amount: '-1' }] }],
    };
    render(<RpgCharacterStatsCard hero={{ attributes, pointsWaiting: 0, gearSheet }} />);

    expect(screen.getByLabelText('accuracy 3: Iron Dagger +1, dexterity +2')).toBeInTheDocument();
    expect(screen.getByLabelText("Gear's help with checks")).toHaveTextContent('sneak checks+1Cloak of the Owl +2, armour -1');
  });

  it('says where waiting points are spent', () => {
    render(<RpgCharacterStatsCard hero={{ attributes, pointsWaiting: 2 }} />);

    expect(screen.getByRole('status')).toHaveTextContent('2 points are waiting. Spend them on the Growth tab');
  });
});
