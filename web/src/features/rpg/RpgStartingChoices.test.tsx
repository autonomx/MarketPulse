import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { RpgHeroPathField, chosenPath, creedChoicesFor } from './RpgStartingChoices';

const revisions = [{
  revision: 2,
  creeds: [
    { id: 'ash', name: 'the Ashen Oath', description: '', held_at: ['loc:cinderhold'] },
    { id: 'glass', name: 'the Choir of the Glass', description: '', held_at: ['loc:valecourt', 'loc:grove'] },
  ],
}];

describe('creedChoicesFor', () => {
  it('offers only the creeds held where the opening starts, as the launch accepts them', () => {
    expect(creedChoicesFor(revisions, 2, 'loc:grove').map((creed) => creed.id)).toEqual(['glass']);
    expect(creedChoicesFor(revisions, 2, 'loc:nowhere')).toEqual([]);
  });

  it('offers every creed of the revision when the start is unknown, and none for another revision', () => {
    expect(creedChoicesFor(revisions, 2).map((creed) => creed.id)).toEqual(['ash', 'glass']);
    expect(creedChoicesFor(revisions, 3, 'loc:grove')).toEqual([]);
  });
});

describe('RpgHeroPathField', () => {
  const paths = [
    { id: 'warrior', name: 'Warrior', summary: 'Steel and nerve.', capability: 'combat', skills: ['Swords'] },
    { id: 'mage', name: 'Mage', summary: 'The old words.', capability: 'knowledge', skills: ['Lore', 'Fire'] },
  ];

  it('offers the world\'s own paths, the first one chosen until another is picked', () => {
    const onChange = vi.fn();
    render(<RpgHeroPathField paths={paths} value="" onChange={onChange} />);
    const field = screen.getByRole('combobox', { name: 'Path' });
    expect(field).toHaveValue('warrior');
    expect(screen.getByText('Steel and nerve. Skills: Swords.')).toBeInTheDocument();
    fireEvent.change(field, { target: { value: 'mage' } });
    expect(onChange).toHaveBeenCalledWith('mage');
  });

  it('drops a pick another world made, and shows nothing without paths', () => {
    expect(chosenPath(paths, 'mage')?.id).toBe('mage');
    expect(chosenPath(paths, 'netrunner')?.id).toBe('warrior');
    expect(chosenPath(undefined, 'mage')).toBeUndefined();
    const { container } = render(<RpgHeroPathField paths={[]} value="" onChange={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });
});
