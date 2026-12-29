import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { RpgHeldAbilities } from './RpgHeldAbilities';

describe('the abilities held and ready', () => {
  it('names what each helps, and lets go of the one held', () => {
    const apply = vi.fn();
    render(
      <RpgHeldAbilities
        abilities={[
          { id: 'blink', name: 'Blink', helps: '+3 to sneaking and stealing', timeLeft: '9 turns', held: true },
          { id: 'silver', name: 'Silver Tongue', helps: '+3 to persuading', timeLeft: '50 min', held: false },
        ]}
        onApplyLoadoutAction={apply}
      />,
    );
    expect(screen.getAllByRole('listitem').map((row) => row.textContent)).toEqual([
      'Holding Blink, +3 to sneaking and stealing9 turns leftLet go',
      'Ready Silver Tongue, +3 to persuading50 min left, for your next try',
    ]);
    fireEvent.click(screen.getByRole('button', { name: 'Let go of Blink' }));
    expect(apply).toHaveBeenCalledWith({ action: 'let_go', ability_id: 'blink', ability_name: 'Blink' });
  });

  it('shows nothing when nothing is held', () => {
    const { container } = render(<RpgHeldAbilities abilities={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});
