import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { RpgEntityPlayFields, withClearedFields } from './RpgEntityPlayFields';

describe('RpgEntityPlayFields', () => {
  it('writes what a thing has to read, and takes it out when it is emptied', () => {
    const onChange = vi.fn();
    render(<RpgEntityPlayFields entity={{ id: 'item:letter', kind: 'item', reads: 'text:letter' }} title="Letter" onChange={onChange} />);
    fireEvent.change(screen.getByLabelText(/^Marked as/), { target: { value: 'clue:letter' } });
    expect(onChange).toHaveBeenLastCalledWith({ id: 'item:letter', kind: 'item', reads: 'text:letter', clue: 'clue:letter' });
    fireEvent.change(screen.getByLabelText(/^Has these words/), { target: { value: '' } });
    expect(onChange).toHaveBeenLastCalledWith({ id: 'item:letter', kind: 'item' });
  });

  it('writes a place that has to be found, the ways into it, and whose room it was', () => {
    const start = { id: 'place:cellar', kind: 'location' };
    const kept: { entity: Record<string, unknown> } = { entity: start };
    const form = () => <RpgEntityPlayFields entity={kept.entity} title="Cellar" onChange={(next) => { kept.entity = next; }} />;
    const { rerender } = render(form());
    const after = (act: () => void) => { act(); rerender(form()); };
    expect(screen.queryByLabelText(/^How hard/)).not.toBeInTheDocument();
    after(() => fireEvent.click(screen.getByLabelText(/^Has to be found/)));
    after(() => fireEvent.change(screen.getByLabelText(/^How hard/), { target: { value: '14' } }));
    after(() => fireEvent.click(screen.getByRole('button', { name: 'Add a way in' })));
    after(() => fireEvent.change(screen.getByLabelText('From (a place id)'), { target: { value: 'place:mill' } }));
    after(() => fireEvent.change(screen.getByLabelText(/^How long/), { target: { value: '5 minutes' } }));
    expect(kept.entity).toEqual({ ...start, hidden: true, difficulty: 14, roads: [{ to: 'place:mill', travel_time: '5 minutes' }] });
    after(() => fireEvent.click(screen.getByLabelText(/^Has to be found/)));
    after(() => fireEvent.change(screen.getByLabelText(/^The room of somebody gone/), { target: { value: 'Old Ann' } }));
    after(() => fireEvent.change(screen.getByLabelText('Who may go in'), { target: { value: 'private' } }));
    after(() => fireEvent.click(screen.getByRole('button', { name: 'Add an inscription' })));
    after(() => fireEvent.change(screen.getByLabelText(/^On what/), { target: { value: 'a stone' } }));
    after(() => fireEvent.change(screen.getByLabelText(/^Its words/), { target: { value: 'text:stone' } }));
    expect(kept.entity).toEqual({ ...start, left_by: 'Old Ann', access: 'private',
      inscriptions: [{ id: 'place:cellar:inscription:1', name: 'a stone', reads: 'text:stone' }] });
    after(() => fireEvent.click(screen.getByRole('button', { name: 'Remove' })));
    expect(kept.entity).toEqual({ ...start, left_by: 'Old Ann', access: 'private' });
  });

  it("writes an item's gear: the slot it is worn in and its numbers", () => {
    const onChange = vi.fn();
    const { rerender } = render(<RpgEntityPlayFields entity={{ id: 'item:blade', kind: 'item' }} title="Blade" onChange={onChange} />);
    fireEvent.change(screen.getByLabelText('Worn as'), { target: { value: 'main_hand' } });
    expect(onChange).toHaveBeenLastCalledWith({ id: 'item:blade', kind: 'item', equipment: { slot: 'main_hand' } });
    rerender(<RpgEntityPlayFields entity={{ id: 'item:blade', kind: 'item', equipment: { slot: 'main_hand' } }} title="Blade" onChange={onChange} />);
    fireEvent.change(screen.getByLabelText('Damage to'), { target: { value: '6' } });
    expect(onChange).toHaveBeenLastCalledWith({ id: 'item:blade', kind: 'item', equipment: { slot: 'main_hand', stats: { damage_max: 6 } } });
  });

  it("writes a character's kin with an id the editor makes, and their age band", () => {
    const onChange = vi.fn();
    const { rerender } = render(<RpgEntityPlayFields entity={{ id: 'npc:orik', kind: 'npc' }} title="Orik" onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: 'Add kin' }));
    const added = { id: 'npc:orik', kind: 'npc', kin: [{ id: 'kin:npc:orik:1', tie: 'sibling', with: '' }] };
    expect(onChange).toHaveBeenLastCalledWith(added);
    rerender(<RpgEntityPlayFields entity={added} title="Orik" onChange={onChange} />);
    fireEvent.change(screen.getByLabelText('Is'), { target: { value: 'partner' } });
    expect(onChange).toHaveBeenLastCalledWith({ ...added, kin: [{ id: 'kin:npc:orik:1', tie: 'partner', with: '' }] });
    fireEvent.change(screen.getByLabelText('Age'), { target: { value: 'elder' } });
    expect(onChange).toHaveBeenLastCalledWith({ ...added, age_band: 'elder' });
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
    expect(onChange).toHaveBeenLastCalledWith({ id: 'npc:orik', kind: 'npc' });
  });

  it("writes a character's home, aliases and group", () => {
    const onChange = vi.fn();
    render(<RpgEntityPlayFields entity={{ id: 'npc:orik', kind: 'npc' }} title="Orik" onChange={onChange} />);
    const aliases = screen.getByLabelText('Aliases (comma separated)');
    fireEvent.change(aliases, { target: { value: 'the innkeeper, Old ' } });
    expect(aliases).toHaveValue('the innkeeper, Old ');  // typed as it is, spaces and commas kept
    fireEvent.change(aliases, { target: { value: 'the innkeeper, Old Orik' } });
    fireEvent.blur(aliases);
    expect(onChange).toHaveBeenLastCalledWith({ id: 'npc:orik', kind: 'npc', aliases: ['the innkeeper', 'Old Orik'] });
    fireEvent.change(screen.getByLabelText('Group (a group id)'), { target: { value: 'faction:wardens' } });
    expect(onChange).toHaveBeenLastCalledWith({ id: 'npc:orik', kind: 'npc', group_id: 'faction:wardens' });
  });

  it("writes whether a character tends the sick, as yes or no, and leaves it to their role again", () => {
    const onChange = vi.fn();
    const { rerender } = render(<RpgEntityPlayFields entity={{ id: 'npc:wen', kind: 'npc' }} title="Wen" onChange={onChange} />);
    fireEvent.change(screen.getByLabelText('Tends the sick and the wounded'), { target: { value: 'true' } });
    expect(onChange).toHaveBeenLastCalledWith({ id: 'npc:wen', kind: 'npc', heals: true });
    rerender(<RpgEntityPlayFields entity={{ id: 'npc:wen', kind: 'npc', heals: false }} title="Wen" onChange={onChange} />);
    expect(screen.getByLabelText('Tends the sick and the wounded')).toHaveValue('false');
    fireEvent.change(screen.getByLabelText('Tends the sick and the wounded'), { target: { value: '' } });
    expect(onChange).toHaveBeenLastCalledWith({ id: 'npc:wen', kind: 'npc' });
  });

  it("writes whether a character joins the party and their own story, and clears them back", () => {
    const onChange = vi.fn();
    const { rerender } = render(<RpgEntityPlayFields entity={{ id: 'npc:liora', kind: 'npc' }} title="Liora" onChange={onChange} />);
    fireEvent.change(screen.getByLabelText('Joins the party'), { target: { value: 'story' } });
    expect(onChange).toHaveBeenLastCalledWith({ id: 'npc:liora', kind: 'npc', recruitable: 'story' });
    fireEvent.change(screen.getByLabelText('Their own story (a quest id)'), { target: { value: 'quest:ferry-oath' } });
    expect(onChange).toHaveBeenLastCalledWith({ id: 'npc:liora', kind: 'npc', personal_story: 'quest:ferry-oath' });
    rerender(<RpgEntityPlayFields entity={{ id: 'npc:liora', kind: 'npc', recruitable: 'story' }} title="Liora" onChange={onChange} />);
    fireEvent.change(screen.getByLabelText('Joins the party'), { target: { value: '' } });
    expect(onChange).toHaveBeenLastCalledWith({ id: 'npc:liora', kind: 'npc' });
    expect(screen.getByText(/Leanings and romance are part of a written profile/)).toBeInTheDocument();
  });

  it("writes a written profile's leanings, at most three", () => {
    const onChange = vi.fn();
    const profile = { temperament: { warmth: 3 }, bio: 'A ferry hand.', leanings: { mercy: 'for', law: 'against', loyalty: 'for' } };
    render(<RpgEntityPlayFields entity={{ id: 'npc:liora', kind: 'npc', profile }} title="Liora" onChange={onChange} />);
    expect(screen.getByLabelText('Daring')).toBeDisabled();  // three are held
    fireEvent.change(screen.getByLabelText('Law'), { target: { value: '' } });
    expect(onChange).toHaveBeenLastCalledWith({ id: 'npc:liora', kind: 'npc', profile: { ...profile, leanings: { mercy: 'for', loyalty: 'for' } } });
  });

  it("writes whether a written profile is open to a romance and wants to be the only one", () => {
    const onChange = vi.fn();
    const profile = { temperament: { warmth: 3 }, bio: 'A ferry hand.' };
    const { rerender } = render(<RpgEntityPlayFields entity={{ id: 'npc:liora', kind: 'npc', profile }} title="Liora" onChange={onChange} />);
    fireEvent.change(screen.getByLabelText('Open to romance'), { target: { value: 'taken' } });
    expect(onChange).toHaveBeenLastCalledWith({ id: 'npc:liora', kind: 'npc', profile: { ...profile, romance: 'taken' } });
    fireEvent.change(screen.getByLabelText('Wants to be the only one'), { target: { value: 'no' } });
    expect(onChange).toHaveBeenLastCalledWith({ id: 'npc:liora', kind: 'npc', profile: { ...profile, exclusive: false } });
    rerender(<RpgEntityPlayFields entity={{ id: 'npc:liora', kind: 'npc', profile: { ...profile, romance: 'open', exclusive: false } }} title="Liora" onChange={onChange} />);
    fireEvent.change(screen.getByLabelText('Wants to be the only one'), { target: { value: '' } });
    expect(onChange).toHaveBeenLastCalledWith({ id: 'npc:liora', kind: 'npc', profile: { ...profile, romance: 'open' } });
  });

  it("writes a thing's part in a disguise, and who calls at a place", () => {
    const onChange = vi.fn();
    const { rerender } = render(<RpgEntityPlayFields entity={{ id: 'item:coat', kind: 'item' }} title="Coat" onChange={onChange} />);
    fireEvent.change(screen.getByLabelText(/Passes its wearer off as/), { target: { value: 'porter' } });
    expect(onChange).toHaveBeenLastCalledWith({ id: 'item:coat', kind: 'item', passes_for: 'porter' });
    fireEvent.click(screen.getByLabelText('Covers the face'));
    expect(onChange).toHaveBeenLastCalledWith({ id: 'item:coat', kind: 'item', covers: true });
    fireEvent.change(screen.getByLabelText(/Make-up and false hair/), { target: { value: '3' } });
    expect(onChange).toHaveBeenLastCalledWith({ id: 'item:coat', kind: 'item', disguise_kit: 3 });
    rerender(<RpgEntityPlayFields entity={{ id: 'loc:hall', kind: 'location' }} title="Hall" onChange={onChange} />);
    const callers = screen.getByLabelText(/Trades that come and go here/);
    fireEvent.change(callers, { target: { value: 'porter, baker' } });
    fireEvent.blur(callers);
    expect(onChange).toHaveBeenLastCalledWith({ id: 'loc:hall', kind: 'location', callers: ['porter', 'baker'] });
  });

  it('writes who is held when the story begins, and lets them go again', () => {
    const onChange = vi.fn();
    const ann = { id: 'npc:ann', kind: 'npc' };
    const { rerender } = render(<RpgEntityPlayFields entity={ann} title="Ann" onChange={onChange} />);
    fireEvent.click(screen.getByLabelText('Is held when the story begins'));
    expect(onChange).toHaveBeenLastCalledWith({ ...ann, captive: { by: '', at: '' } });
    const captive = { by: '', at: 'loc:cellar', until_day: 9 };
    rerender(<RpgEntityPlayFields entity={{ ...ann, captive }} title="Ann" onChange={onChange} />);
    fireEvent.change(screen.getByLabelText('And on that day'), { target: { value: 'dead' } });
    expect(onChange).toHaveBeenLastCalledWith({ ...ann, captive: { ...captive, then: 'dead' } });
    fireEvent.change(screen.getByLabelText(/^Moved to/), { target: { value: 'loc:mill' } });
    expect(onChange).toHaveBeenLastCalledWith({ ...ann, captive: { ...captive, then: { moved: 'loc:mill' } } });
    fireEvent.click(screen.getByLabelText('Is held when the story begins'));
    expect(onChange).toHaveBeenLastCalledWith(ann);
  });

  it('sends null for a play field that was cleared, and for no other', () => {
    const opened = { id: 'item:coat', kind: 'item', covers: true, points: 3, summary: 'A coat.' };
    expect(withClearedFields(opened, { id: 'item:coat', kind: 'item', points: 3 })).toEqual({
      id: 'item:coat', kind: 'item', points: 3, covers: null,
    });
    expect(withClearedFields(opened, opened)).toBe(opened);
  });
});
