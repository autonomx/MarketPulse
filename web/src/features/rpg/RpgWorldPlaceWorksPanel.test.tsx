import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../../test/renderWithProviders';
import { rpgWorldPlaySectionsClient } from './api/rpgWorldPlaySectionsClient';
import { RpgWorldPlaceWorksPanel } from './RpgWorldPlaceWorksPanel';
import { describeFinding } from './rpgPlaySectionFields';

const references = {
  people: [], items: [], creatures: [], regions: [], shots: [],
  quests: [{ id: 'quest:grain', name: 'The grain' }],
  places: [{ id: 'loc:town', name: 'Hollow' }, { id: 'loc:inn', name: 'The Inn' }, { id: 'loc:mill', name: 'The Mill' }],
  settlements: [{ id: 'loc:town', name: 'Hollow', size: 'town', plots: 4, buildings: ['loc:inn', 'loc:mill'],
    places: ['loc:inn', 'loc:mill'], works: ['granary', 'wall', 'bridge'], roads: [{ id: 'route:north', name: 'Hollow to the Pass' }] }],
};

function view(place_works: unknown, more: Record<string, unknown> = {}) {
  return {
    ok: true, world_id: 'world:1', content_hash: `hash:${JSON.stringify(place_works)}`, saved: true, unpublished: false,
    published_revision: 2, document: { routines: [{ npc_id: 'npc:a' }], place_works }, findings: [], notes: [],
    readiness: {}, references, ...more,
  };
}

function opened(first: unknown, saved: unknown = first) {
  vi.spyOn(rpgWorldPlaySectionsClient, 'read').mockResolvedValue(first as never);
  const save = vi.spyOn(rpgWorldPlaySectionsClient, 'save').mockResolvedValue(saved as never);
  renderWithProviders(<RpgWorldPlaceWorksPanel worldId="world:1" />);
  return save;
}

const SAVE = { name: 'Save buildings and works' };

afterEach(() => vi.restoreAllMocks());

describe('RpgWorldPlaceWorksPanel', () => {
  it('fills a settlement, a building, its outcome and a name, and saves them beside the rest of the draft', async () => {
    const save = opened(view(null));
    fireEvent.change(await screen.findByLabelText(/Plots the hero may build on/), { target: { value: '3' } });
    const works = screen.getByRole('group', { name: 'Public works that stand in Hollow' });
    fireEvent.click(within(works).getByRole('button', { name: 'Add a public work' }));
    fireEvent.change(within(works).getByLabelText('What stands'), { target: { value: 'bridge' } });
    fireEvent.change(within(works).getByLabelText('On the road'), { target: { value: 'route:north' } });

    const mill = screen.getByRole('group', { name: 'The Mill', hidden: true });
    fireEvent.change(within(mill).getByLabelText('When a campaign begins'), { target: { value: 'ruined' } });
    fireEvent.change(within(mill).getByLabelText(/What is said of it/), { target: { value: 'Only the wheel is left.' } });
    fireEvent.click(within(mill).getByLabelText(/Let stand as it is/));
    const inn = screen.getByRole('group', { name: 'The Inn', hidden: true });
    fireEvent.click(within(inn).getByLabelText(/Never worse than damaged/));
    fireEvent.click(within(inn).getByRole('button', { name: 'Add an outcome', hidden: true }));
    fireEvent.change(within(inn).getByLabelText('When these facts hold'), { target: { value: 'fire:set=true' } });
    fireEvent.change(within(within(inn).getByRole('group', { name: /What the hero is told/, hidden: true })).getByRole('textbox', { hidden: true }), { target: { value: 'The inn burned.' } });
    fireEvent.click(within(inn).getByLabelText('Once in a campaign'));
    fireEvent.change(screen.getByLabelText('Granary', { selector: 'input' }), { target: { value: 'grain vault' } });
    fireEvent.click(screen.getByRole('button', SAVE));

    await waitFor(() => expect(save).toHaveBeenCalled());
    expect(save.mock.calls[0].slice(0, 2)).toEqual(['world:1', 'hash:null']);
    expect(save.mock.calls[0][2]).toEqual({ routines: [{ npc_id: 'npc:a' }], place_works: {
      settlements: { 'loc:town': { plots: 3, public_works: [{ kind: 'bridge', road: 'route:north' }] } },
      names: { granary: 'grain vault' },
      places: { 'loc:mill': { condition: 'ruined', line: 'Only the wheel is left.', no_repair: true }, 'loc:inn': { keeps: true } },
      place_outcomes: [{ when: { 'fire:set': true }, place: 'loc:inn', condition: 'ruined', line: 'The inn burned.', once: false }],
    } });
  });

  it('clears what was written: it is left out of the draft and reads back empty', async () => {
    const held = { settlements: { 'loc:town': { plots: 1 } }, names: { wall: 'the ring' },
      places: { 'loc:mill': { condition: 'shut', line: 'Boarded up.' } } };
    const save = opened(view(held), view({}));
    fireEvent.change(await screen.findByLabelText(/Plots the hero may build on/), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('Wall', { selector: 'input' }), { target: { value: '' } });
    fireEvent.change(within(screen.getByRole('group', { name: 'The Mill' })).getByLabelText('When a campaign begins'), { target: { value: 'sound' } });
    fireEvent.click(screen.getByRole('button', SAVE));

    await waitFor(() => expect(save).toHaveBeenCalled());
    expect((save.mock.calls[0][2] as Record<string, unknown>).place_works).toEqual({});
    expect(await screen.findByRole('status')).toHaveTextContent('Saved with the world.');
    expect(screen.getByLabelText(/Plots the hero may build on/)).toHaveValue(null);
    expect(screen.getByLabelText('Wall', { selector: 'input' })).toHaveValue('');
  });

  it('says what its checks found, in words, and offers to take out a row that fits nothing', async () => {
    const save = opened(view({ places: { 'loc:gone': { keeps: true } } }, {
      findings: ['play_section_unknown_place:place_works:loc:gone', 'play_section_invalid:routines:x'],
      notes: ['play_section_last_lodging_falls:place_works:loc:inn'],
    }));
    const found = await screen.findByRole('list', { name: 'Findings about buildings and works' });
    expect(within(found).getAllByRole('listitem').map((row) => row.textContent)).toEqual([
      'Buildings and works: loc:gone names a place the world does not have',
      'Buildings and works: The Inn is the last place to sleep in its settlement, and it may fall out of use (a note: it can be published)',
    ]);
    fireEvent.click(screen.getByRole('button', { name: 'Take it out' }));
    fireEvent.click(screen.getByRole('button', SAVE));
    await waitFor(() => expect(save).toHaveBeenCalled());
    expect((save.mock.calls[0][2] as Record<string, unknown>).place_works).toEqual({});
  });

  it('has words for every code of the section', () => {
    const names: Record<string, string> = { 'loc:town': 'Hollow', 'loc:inn': 'The Inn', 'quest:grain': 'The grain' };
    const name = (id: unknown) => names[String(id)] ?? String(id);
    const codes = [
      'invalid:place_works:places:loc:inn:line', 'invalid:place_works:place_outcomes:0', 'invalid:place_works:place_outcomes:too_many',
      'unknown_place:place_works:loc:x', 'unknown_settlement:place_works:loc:x', 'not_a_building:place_works:loc:inn',
      'too_many_plots:place_works:loc:town', 'work_too_small:place_works:loc:town:market_hall',
      'work_elsewhere:place_works:loc:town:loc:inn', 'work_no_road:place_works:loc:town',
      'ruins_a_quest:place_works:loc:inn:quest:grain', 'outcome_no_line:place_works:loc:inn', 'no_buildings:place_works:loc:town',
      'last_lodging_falls:place_works:loc:inn', 'last_healing_falls:place_works:loc:inn', 'too_many_kept:place_works:loc:town',
      'work_twice:place_works:loc:town:granary',
    ].map((code) => describeFinding(`play_section_${code}`, name));
    for (const words of codes) expect(words).toMatch(/^Buildings and works: /);
    for (const words of codes) expect(words).not.toMatch(/play_section|place_works/);
    expect(codes[7]).toBe('Buildings and works: Hollow is too small for a public work of this kind: market hall');
    expect(codes[16]).toBe('Buildings and works: Hollow has the same public work twice: granary');
    expect(codes[10]).toBe('Buildings and works: The Inn would fall out of use while the quest “The grain” needs it; forbid the quest by the same fact');
  });
});
