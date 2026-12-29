import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { RpgFamilyCard } from './RpgFamilyCard';
import { buildFamilyCard } from './rpgFamily';

describe('the family card', () => {
  it('reads the view and sends a family act as a command', () => {
    const family = buildFamilyCard({
      family_card: {
        home: { place: 'Mill House', keeper: 'Fay' },
        children: [{ name: 'your child', stage: 'infant', care: 'cared for at home', unnamed: true }],
        tree: { partner: ['Fay'], parents: ['Mara'] },
        bond: 'married to Fay',
        acts: [{ label: 'Name your child', command: 'I name my child ' }, { label: 'broken' }],
      },
    });
    expect(family?.acts).toEqual([{ label: 'Name your child', command: 'I name my child ' }]);
    const onSelectCommand = vi.fn();
    render(<RpgFamilyCard family={family!} onSelectCommand={onSelectCommand} />);
    expect(screen.getByText('Your child, not yet named')).toBeTruthy();
    expect(screen.getByText(/kept by Fay/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Name your child' }));
    expect(onSelectCommand).toHaveBeenCalledWith('I name my child ');
  });

  it('is absent with no household', () => {
    expect(buildFamilyCard({})).toBeUndefined();
  });
});
