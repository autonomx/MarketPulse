import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../../test/renderWithProviders';
import { RpgWorksHere } from './RpgWorksHere';
import { buildWorksHere } from './rpgPlaces';

const card = { family: 'build', target_id: 'build:work:work:town:1' };
const session = { works_here: [
  { id: 'work:town:1', name: 'The repairs to the smithy', far: 'half done', waits: 'waiting for coin', pays: 'the council',
    coin: '3 silver', goods: 'timber and stone', offers: [{ label: 'Work on it', command: 'I work on the repairs.', card }] },
  { id: 'loc:barn', name: 'The Old Barn', far: 'nobody is mending it', pays: '', offers: [] },
  { name: 'without an id' },
] };

describe('the work to be done where the hero is', () => {
  it('says who pays and what is still lacking, and plays its button as a turn', () => {
    const onCardAction = vi.fn();
    renderWithProviders(<RpgWorksHere onCardAction={onCardAction} onSelectCommand={vi.fn()} works={buildWorksHere(session)} />);
    const group = screen.getByRole('region', { name: 'Work to be done here' });
    expect(group).toHaveTextContent('The repairs to the smithy: half done, waiting for coin.');
    expect(group).toHaveTextContent('Paid by the council.');
    expect(group).toHaveTextContent('Still lacks 3 silver, timber and stone.');
    expect(group).toHaveTextContent('The Old Barn: nobody is mending it.');
    expect(group).not.toHaveTextContent('without an id');
    fireEvent.click(screen.getByRole('button', { name: 'Work on it' }));
    expect(onCardAction).toHaveBeenCalledWith('I work on the repairs.', card);
  });

  it('puts the line in the composer where no turn can be played', () => {
    const onSelectCommand = vi.fn();
    renderWithProviders(<RpgWorksHere onSelectCommand={onSelectCommand} works={buildWorksHere(session)} />);
    fireEvent.click(screen.getByRole('button', { name: 'Work on it' }));
    expect(onSelectCommand).toHaveBeenCalledWith('I work on the repairs.');
  });

  it('shows nothing where there is no work', () => {
    renderWithProviders(<RpgWorksHere onSelectCommand={vi.fn()} works={buildWorksHere({})} />);
    expect(screen.queryByRole('region')).toBeNull();
  });
});
