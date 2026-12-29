import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { RpgActionPoints } from './RpgActionPoints';
import { RpgSuggestionMenus } from './RpgSuggestionMenus';
import type { RpgQuickActionPreview } from './rpgUiTypes';

const strike: RpgQuickActionPreview = { label: 'Attack the Echo Wolf', icon: '⚔', command: 'I attack the Echo Wolf.', price: 4, refused: '' };
const charge: RpgQuickActionPreview = { label: 'Use Blink', icon: '◇', command: 'I use Blink.', price: 5,
  refused: 'That takes 5 points, and you have 4. You could do something smaller, or end your turn.' };

describe('RpgSuggestionMenus in a fight (action-points.md, 8)', () => {
  it('names each card’s price, and shows on the bar what it would take', () => {
    const onAction = vi.fn();
    const { container } = render(<><RpgActionPoints left={4} most={8} /><RpgSuggestionMenus actions={[strike, charge]} onAction={onAction} /></>);

    const card = screen.getByRole('button', { name: 'Attack the Echo Wolf, 4 points' });
    fireEvent.focus(card);
    expect(container.querySelectorAll('.is-taken')).toHaveLength(4);
    fireEvent.blur(card);
    expect(container.querySelectorAll('.is-taken')).toHaveLength(0);
    fireEvent.click(card);
    expect(onAction).toHaveBeenCalledWith(strike);
  });

  it('says what a shot uses up', () => {
    const shot = { ...strike, uses: 'Uses 1 arrow (14 left)' };
    render(<RpgSuggestionMenus actions={[shot]} onAction={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Attack the Echo Wolf, 4 points, Uses 1 arrow (14 left)' }))
      .toHaveAttribute('title', 'Attack the Echo Wolf. Uses 1 arrow (14 left).');
  });

  it('shows whom a power’s area catches', () => {
    const burst = { ...strike, label: 'Use Fireball on the wolf', catches: 'Catches the wolf, and the troll by half' };
    render(<RpgSuggestionMenus actions={[burst]} onAction={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Use Fireball on the wolf, 4 points, Catches the wolf, and the troll by half' }))
      .toHaveAttribute('title', 'Use Fireball on the wolf. Catches the wolf, and the troll by half.');
    expect(screen.getByText('Catches the wolf, and the troll by half')).toBeInTheDocument();
  });

  it('dims one the hero can’t pay for, and says why when it is pressed', () => {
    const onAction = vi.fn();
    render(<RpgSuggestionMenus actions={[strike, charge]} onAction={onAction} />);

    const card = screen.getByRole('button', { name: 'Use Blink, 5 points' });
    expect(card).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(card);
    expect(onAction).not.toHaveBeenCalled();
    expect(screen.getByRole('status')).toHaveTextContent('That takes 5 points, and you have 4.');
  });
});

describe('RpgSuggestionMenus, a story card the hero’s conduct opened (conduct-and-character.md, 5)', () => {
  it('says why it is there, and stays apart from one that reads alike and plays another way of the step', () => {
    const warned = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const onAction = vi.fn();
    const ask = (step: string): RpgQuickActionPreview => ({ label: 'Ask Juno about The Ledger', icon: '✦', group: 'story',
      command: 'I ask Juno about The Ledger.', quest: 'The Ledger', card: { family: 'talk', target_id: 'npc:juno', slots: { step } } });
    const marked = { ...ask('q|s1|0'), reason: 'Because you are merciful' };
    render(<RpgSuggestionMenus actions={[marked, ask('q|s1|1')]} onAction={onAction} />);
    fireEvent.click(screen.getByRole('button', { name: /Story/ }));

    const items = screen.getAllByRole('menuitem');
    expect(items.map((item) => item.textContent?.includes('Because you are merciful'))).toEqual([true, false]);
    fireEvent.click(items[0]);
    expect(onAction).toHaveBeenCalledWith(marked);
    expect(warned).not.toHaveBeenCalled(); // no two children with one key
    warned.mockRestore();
  });
});
