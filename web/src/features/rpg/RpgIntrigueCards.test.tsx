import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { RpgGuiseCard, RpgHearingCard, RpgHeldMember, RpgIntrigueGoals, RpgIntrigueStatus, RpgToldName } from './RpgIntrigueCards';
import { intrigueOf } from './rpgIntrigue';

const guise = { look: 'a hooded stranger', name: 'Tam Reeve', holds: 'It holds from a distance.', wanted: ['theft at the square'], seen_through: ['Elara'] };
const hearing = { law: 'The Crown', place: 'the hall', when: 'tomorrow at 10:00', open: false, bail: 'Bail is 4 gold.',
  charges: [{ offence: 'theft at the square', evidence: ['Tomas saw it. Whether they will say so, you don’t know.'] }] };
const captives = [
  { npc_id: 'npc:mira', name: 'Mira', companion: true, by: 'the Ash Band', where: 'the old mill', price: '40 silver' },
  { npc_id: 'npc:juno', name: 'Juno', where: 'Millford' },
  { npc_id: 'npc:orik', name: 'Orik', by: 'the Crown', where: 'the cells', until: 'They let them go in the morning, at eight.' },
];

describe('RpgIntrigueCards', () => {
  it('has nothing to show of a hero who goes as themself', () => {
    expect(intrigueOf({ here: {} })).toBeUndefined();
    const { container } = render(<><RpgIntrigueStatus /><RpgGuiseCard /><RpgHearingCard /><RpgIntrigueGoals /><RpgHeldMember /><RpgToldName name="Elara" /></>);
    expect(container).toBeEmptyDOMElement();
  });

  it('says how the hero goes, and that nobody sees them, beside their name', () => {
    render(<RpgIntrigueStatus intrigue={intrigueOf({ guise, hidden: { how: 'Out of sight, if you keep still.' } })} />);
    expect(screen.getByLabelText('Your guise')).toHaveTextContent('Going as Tam Reeve, a hooded stranger');
    expect(screen.getByLabelText('Hidden')).toHaveTextContent('Hidden Out of sight, if you keep still.');
  });

  it('says of a false name on a bare face only the name', () => {
    render(<RpgIntrigueStatus intrigue={intrigueOf({ guise: { look: '', name: 'Tam' } })} />);
    expect(screen.getByLabelText('Your guise')).toHaveTextContent('Calling yourself Tam');
  });

  it('shows on the sheet how the guise holds, what is wanted under it and who sees through it', () => {
    render(<RpgGuiseCard intrigue={intrigueOf({ guise })} />);
    const card = screen.getByRole('region', { name: 'Your guise' });
    expect(card).toHaveTextContent('It holds from a distance.');
    expect(card).toHaveTextContent('The watch here looks for this look: theft at the square.');
    expect(card).toHaveTextContent('Elara knows who you are.');
  });

  it('shows the hearing before it opens: the hour, the charges, what is known, the bail', () => {
    render(<RpgHearingCard intrigue={intrigueOf({ hearing })} />);
    const card = screen.getByRole('region', { name: 'Your hearing' });
    expect(card).toHaveTextContent('The Crown Tomorrow at 10:00, at the hall.');
    expect(within(card).getByRole('list', { name: 'The charges' })).toHaveTextContent('Tomas saw it.');
    expect(card).toHaveTextContent('Bail is 4 gold.');
    expect(card).not.toHaveTextContent('before the finding');
  });

  it('shows an open hearing with where each charge stands and what can still be done', () => {
    render(<RpgHearingCard intrigue={intrigueOf({ hearing: { ...hearing, open: true, when: 'now', moves_left: 1,
      charges: [{ ...hearing.charges[0], stands: 'It could go either way.' }] } })} />);
    const card = screen.getByRole('region', { name: 'Your hearing' });
    expect(card).toHaveTextContent('The court sits at the hall.');
    expect(card).toHaveTextContent('It could go either way.');
    expect(card).toHaveTextContent('You can still do 1 thing before the finding.');
  });

  it('puts a held companion on their own card and the others beside the quests', () => {
    const intrigue = intrigueOf({ captives, hearing });
    render(<RpgHeldMember captive={intrigue?.captives?.[0]} />);
    expect(screen.getByText('Held by the Ash Band at the old mill · 40 silver to let them go')).toBeInTheDocument();
    render(<RpgIntrigueGoals intrigue={intrigue} />);
    const goals = screen.getByRole('region', { name: 'Waiting on you' });
    expect(goals).toHaveTextContent('Your hearing');
    expect(goals).toHaveTextContent('Held somewhere around Millford');
    expect(goals).toHaveTextContent('Held by the Crown at the cells');
    expect(goals).toHaveTextContent('in the morning, at eight');
    expect(goals).not.toHaveTextContent('Mira');
  });

  it('says who came by the cells and what they brought', () => {
    render(<RpgIntrigueGoals intrigue={intrigueOf({ help: { name: 'Mira', brought: 'a second key to the cell' } })} />);
    expect(screen.getByRole('region', { name: 'Waiting on you' })).toHaveTextContent('Mira came byThey brought you a second key to the cell.');
  });

  it('says a told name in the same words whoever believes it', () => {
    render(<RpgToldName name="Elara" told="Tam" />);
    expect(screen.getByText('You have told Elara you are Tam.')).toBeInTheDocument();
  });
});
