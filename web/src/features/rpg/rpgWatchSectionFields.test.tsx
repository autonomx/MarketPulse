import { useState } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { RpgPlaySectionsDraft, RpgPlaySectionsReferences } from './api/rpgWorldPlaySectionsClient';
import { PlaySectionRows } from './RpgPlaySectionForm';
import { conditionText, CONDITIONS } from './rpgPlaySectionBasics';
import { PLAY_SECTIONS, describeFinding, effectRow, storedEffect, type PlayRow } from './rpgPlaySectionFields';

const refs: RpgPlaySectionsReferences = {
  people: [{ id: 'npc:bram', name: 'Bram' }, { id: 'npc:orik', name: 'Orik' }],
  places: [{ id: 'loc:square', name: 'The Square' }, { id: 'loc:cells', name: 'The Cells' }],
  items: [], creatures: [], regions: [], quests: [], shots: [], settlements: [], making_trades: [], stations: [], goods_groups: [],
  ground_goods: [], grounds: [], gear_kinds: [], properties: [], spots: [], inscriptions: [], things: [],
  groups: [{ id: 'faction:crown', name: 'The Crown' }], trades: [{ id: 'courier', name: 'courier' }], offices: [{ id: 'magistrate', name: 'Magistrate' }],
};
const names = new Map(Object.values(refs).flat().map((row) => [row.id, row.name]));
const name = (id: unknown) => names.get(String(id)) ?? String(id);
const watch = PLAY_SECTIONS.find((section) => section.id === 'watch')!;
const effects = PLAY_SECTIONS.find((section) => section.id === 'fact_effects')!;

describe('the watch section', () => {
  it('writes who keeps the peace, by name, and the court once there is one', () => {
    let draft = { watch: [{ location_id: 'loc:square', npc_ids: ['npc:bram'], licence: 'none' }] } as unknown as RpgPlaySectionsDraft;
    function Editor() {
      const [rows, setRows] = useState(watch.read(draft));
      return <PlaySectionRows rows={rows} spec={watch.rows} context={{ refs, name }}
        onChange={(next) => { setRows(next); draft = watch.write(draft, next); }} />;
    }
    render(<Editor />);
    const people = screen.getByRole('group', { name: /^Who answers a call/ });
    fireEvent.change(within(people).getByRole('combobox', { name: 'Add one' }), { target: { value: 'npc:orik' } });
    fireEvent.click(within(people).getByRole('button', { name: 'Take out Bram' }));
    fireEvent.change(screen.getByLabelText(/^Their group/), { target: { value: 'faction:crown' } });
    fireEvent.change(screen.getByLabelText('Its cells'), { target: { value: 'loc:cells' } });
    expect(screen.queryByLabelText('Who judges')).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/^Its court/), { target: { value: 'loc:square' } });
    fireEvent.change(screen.getByLabelText(/^Or the office that judges/), { target: { value: 'magistrate' } });
    fireEvent.click(screen.getByLabelText(/take bribes/));
    expect((draft as unknown as { watch: PlayRow[] }).watch).toEqual([{ location_id: 'loc:square', npc_ids: ['npc:orik'], licence: 'none',
      group_id: 'faction:crown', jail_id: 'loc:cells', strictness: 'normal', corrupt: true, forbids: [], court_id: 'loc:square',
      judge_id: '', judge_office: 'magistrate', court_name: '' }]);
  });
});

describe('what a quest and a fact may ask of disguises and prisoners', () => {
  it('offers groups and trades for a guise and people for someone to free, and says them in words', () => {
    let rows: PlayRow[] = [{ kind: 'guise', subject: '', target: '' }];
    const { rerender } = render(<PlaySectionRows rows={rows} spec={CONDITIONS} context={{ refs, name }} onChange={(next) => { rows = next; }} />);
    const of = screen.getByRole('combobox', { name: 'Of' });
    expect(within(of).getByRole('option', { name: 'The Crown' })).toBeInTheDocument();
    fireEvent.change(of, { target: { value: 'courier' } });
    expect(rows[0].subject).toBe('courier');
    rerender(<PlaySectionRows rows={[{ kind: 'freed', subject: '' }]} spec={CONDITIONS} context={{ refs, name }} onChange={() => undefined} />);
    expect(within(screen.getByRole('combobox', { name: 'Of' })).getByRole('option', { name: 'Orik' })).toBeInTheDocument();
    expect(conditionText({ kind: 'guise', subject: 'faction:crown', target: 'npc:orik' }, name)).toBe('Be taken for one of The Crown by Orik');
    expect(conditionText({ kind: 'freed', subject: 'npc:orik' }, name)).toBe('Free Orik');
  });

  it('keeps someone taken and held as the server stores it, there and back', () => {
    const stored = { when: { storm: true }, captive: { npc: 'npc:orik', at: 'loc:cells', by: 'faction:crown', ransom: 400 }, told: 'They took Orik.' };
    const row = effectRow(stored);
    expect(row).toMatchObject({ effect: 'captive', npc: 'npc:orik', location: 'loc:cells', group: 'faction:crown', ransom: 400 });
    expect(storedEffect(row)).toEqual(stored);
    expect(storedEffect({ ...row, group: '', ransom: null })).toEqual({ ...stored, captive: { npc: 'npc:orik', at: 'loc:cells' } });
    expect(effects.write({} as RpgPlaySectionsDraft, effects.read({ fact_effects: [stored] } as unknown as RpgPlaySectionsDraft)))
      .toEqual({ fact_effects: [stored] });
    expect(storedEffect(effectRow({ when: {}, quest: { closes: 'quest:gate' }, told: '' }))).toEqual({ when: {}, quest: { closes: 'quest:gate' }, told: '' });
  });
});

describe('what the checks of disguises, courts and prisoners say', () => {
  it.each([
    ['unknown_trade:places:courier', 'Places names a trade the world does not have: courier'],
    ['court_without_jail:watch:loc:square', 'Watch has a court whose law has no cells to hold anyone in until the hearing: The Square'],
    ['no_court:watch:faction:crown', 'Watch has a law with cells and no court, so nobody it holds is ever heard (a note: it can be published): The Crown'],
    ['not_a_captive:quests:npc:orik', 'Quests waits for someone to be free whom no one holds: Orik'],
    ['nothing_shared:knowledge:world', 'Knowledge: no two people know the same thing, so there is nothing to overhear (a note: it can be published)'],
  ])('%s', (code, words) => expect(describeFinding(`play_section_${code}`, name)).toBe(words));

  it('has words for every code', () => {
    for (const code of ['unknown_group', 'unknown_trade', 'no_guise_for', 'unknown_person', 'unknown_place', 'no_dress_for', 'never_heard',
      'nothing_shared', 'court_without_jail', 'unknown_office', 'judge_is_a_guard', 'judge_is_dead', 'no_court', 'court_outside_its_law',
      'jail_outside_its_law', 'not_a_captive', 'bad_captive', 'unreachable_captive', 'captive_dies_unnamed']) {
      expect(describeFinding(`play_section_${code}:watch:x`, name)).not.toContain('play_section_');
    }
  });
});
