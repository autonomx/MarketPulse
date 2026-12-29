import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { RpgMapDefinition } from './api/rpgMapClient';
import { RpgMapPoliticsLayer } from './RpgMapOverlayLayers';
import { buildPolitics } from './rpgPolitics';
import { RpgPoliticsCards } from './RpgPoliticsCards';
import { RpgWorldPanel } from './RpgWorldPanel';

vi.mock('./RpgLorePanel', () => ({ RpgLorePanel: () => <p>Lore</p> }));

const session = {
  politics: {
    here: {
      place: 'location:town', sovereign: 'the Town Council', form: 'a council', differs: [{ authority: 'law', holder: 'the Watch' }],
      holders: [{ office: 'reeve', name: 'Bran' }, { office: 'market seat', vacant: true }, { office: 'clerk' }],
      legitimacy: { word: 'mandate', tier: 'held' }, relations: [{ with: 'Frost Haven', state: 'rival' }],
      policies: { curfew: 'dusk', guards: 'large', ignored: { nested: true } },
      vassalages: [{ liege: 'the Town Council', vassal: 'the Ford' }],
      wars: ['Frost Haven'], sitting: { day: 9, matter: 'crime on its streets', proposals: ['a larger watch'] },
    },
    posts: [{ office: 'reeve', polity: 'the Town Council', duties: 'To decide what comes before its sittings.',
      lets: 'Leave your steward standing orders.', pay: 'It pays no wage.' }],
    courts: [{
      polity: 'the Town Council', office: 'reeve', treasury: 1200, due: 2, due_total: 300,
      forces: [{ strength: 4, at: 'Frostpine Hollow', orders: 'hold', commanded: true }],
      orders: { 'the shortage': 'relief for the households' },
      matter: { issue: 'crime on its streets', sitting: 9, proposals: ['a larger watch', 'a crackdown and a curfew'],
        blocs: [{ name: 'the traders', stance: 'firmly for' }] },
    }],
    wars: [{ sides: ['Frost Haven', 'the Town Council'], aim: 'conquest', score: [70, 30],
      forces: [{ side: 'Frost Haven', strength: 8, at: 'Frostpine Hollow' }], sieges: ['Frostpine Hollow'], occupied: [],
      captives: [{ name: 'someone of rank', held_by: 'Frost Haven' }] }],
    heard: ['Hear ye: the Council has decreed a larger watch.'],
  },
};

describe('RpgPoliticsCards', () => {
  it('shows who governs here, the court and the war, with unmet holders unnamed', () => {
    const politics = buildPolitics(session);
    expect(politics).toBeDefined();
    render(<RpgPoliticsCards politics={politics!} />);
    const here = screen.getByRole('region', { name: 'Who governs here' });
    expect(here).toHaveTextContent('the Town Council');
    expect(here).toHaveTextContent('Law kept by the Watch');
    expect(screen.getByRole('list', { name: 'Policies here' })).toHaveTextContent('curfew: dusk');
    expect(here).toHaveTextContent('the Ford, vassal of the Town Council');
    expect(here).not.toHaveTextContent('nested');
    expect(here).toHaveTextContent('reeve Bran');
    expect(here).toHaveTextContent('clerk someone you have not met');
    expect(here).toHaveTextContent('Sits next on day 9, on crime on its streets');
    const court = screen.getByRole('region', { name: 'Your court: the Town Council' });
    expect(court).toHaveTextContent('Decide it at court, or your steward will.');
    expect(court).toHaveTextContent('the traders: firmly for');
    expect(court).toHaveTextContent('On the shortage: relief for the households');
    expect(court).toHaveTextContent('(yours to command)');
    const post = screen.getByRole('region', { name: 'Your post: reeve' });
    expect(post).toHaveTextContent('DutiesTo decide what comes before its sittings.');
    expect(post).toHaveTextContent('What it lets you doLeave your steward standing orders.');
    expect(post).toHaveTextContent('PayIt pays no wage.');
    const war = screen.getByRole('region', { name: 'War: Frost Haven against the Town Council' });
    expect(war).toHaveTextContent('Under siege: Frostpine Hollow.');
    expect(screen.getByRole('region', { name: 'Heard in the street' })).toHaveTextContent('a larger watch');
  });

  it('is a World panel tab only in a world with politics', () => {
    const props = { npcRelationships: [], onSelectCommand: vi.fn(), partyMembers: [], worldStateRows: [] };
    const { rerender } = render(<RpgWorldPanel {...props} />);
    expect(screen.queryByRole('tab', { name: 'Politics' })).not.toBeInTheDocument();
    expect(buildPolitics({})).toBeUndefined();
    rerender(<RpgWorldPanel {...props} politics={buildPolitics(session)} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Politics' }));
    expect(screen.getByRole('tabpanel')).toHaveTextContent('the Town Council');
  });
});

describe('RpgMapPoliticsLayer', () => {
  it('rings each place in its sovereign\'s colour, hatches an occupier and flags known forces', () => {
    const definition = { bounds: { x: 0, y: 0, width: 1000, height: 1000 }, objects: [
      { location_id: 'location:town', x: 100, y: 100 }, { location_id: 'location:haven', x: 400, y: 100 }, { location_id: null, x: 0, y: 0 },
    ] } as unknown as RpgMapDefinition;
    render(
      <svg>
        <RpgMapPoliticsLayer
          definition={definition}
          politics={{
            sovereigns: { 'location:town': { polity: 'the Town Council', colour: 0 }, 'location:haven': { polity: 'Frost Haven', colour: 9 } },
            occupied: { 'location:town': { by: 'Frost Haven', colour: 1 } },
            fronts: ['location:town'],
            forces: [{ place: 'location:town', side: 'Frost Haven', colour: 1, strength: 8 }],
            embargoes: ['Frost Haven and the Town Council'],
          }}
        />
      </svg>,
    );
    expect(screen.getByRole('img', { name: 'Governed by the Town Council' })).toHaveClass('rpg-map-polity-0');
    expect(screen.getByRole('img', { name: 'Governed by Frost Haven' })).toHaveClass('rpg-map-polity-1');
    expect(screen.getByRole('img', { name: 'Occupied by Frost Haven' })).toHaveClass('is-occupied');
    expect(screen.getByRole('img', { name: 'Under siege' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Frost Haven: 8 bands' })).toHaveTextContent('8');
    expect(screen.getByText('Embargo: Frost Haven and the Town Council')).toBeInTheDocument();
  });
});
