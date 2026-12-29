import { useState } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { RpgPlaySectionsDraft, RpgPlaySectionsReferences } from './api/rpgWorldPlaySectionsClient';
import { PlaySectionRows } from './RpgPlaySectionForm';
import { PLAY_SECTIONS, describeFinding } from './rpgPlaySectionFields';
import { withDraftedFinds, withOldStory } from './rpgStorySectionFields';

const refs: RpgPlaySectionsReferences = {
  people: [{ id: 'npc:pavel', name: 'Pavel' }], places: [{ id: 'place:mill', name: 'The Mill' }], items: [], creatures: [], regions: [],
  quests: [], shots: [], settlements: [], groups: [], trades: [], offices: [], making_trades: [], stations: [], goods_groups: [],
  ground_goods: [], grounds: [], gear_kinds: [], properties: [], spots: [{ id: 'spot:hearth', name: 'the cold hearth (The Mill)' }],
  inscriptions: [], things: [{ id: 'thing:letter', name: 'a letter' }],
};
const names = new Map(Object.values(refs).flat().map((row) => [row.id, row.name]));
const name = (id: unknown) => names.get(String(id)) ?? String(id);

function edit(id: string, start: Record<string, unknown>) {
  const spec = PLAY_SECTIONS.find((section) => section.id === id)!;
  const held = { draft: start as unknown as RpgPlaySectionsDraft };
  function Editor() {
    const [draft, setDraft] = useState(held.draft);
    return <PlaySectionRows rows={spec.read(draft)} spec={spec.rows} context={{ refs, name }}
      onChange={(next) => { held.draft = spec.write(draft, next); setDraft(held.draft); }} />;
  }
  render(<Editor />);
  return () => (held.draft as unknown as Record<string, unknown>)[id];
}

const TEXTS = { 'text:letter': { form: 'letter', text: 'Come on the ninth.' }, 'text:stone': { form: 'inscription', text: 'Marta.' } };
const STORY = {
  id: 'story:boat', name: 'The boat', truth: 'He waited.', told: 'She set out.', about: ['npc:pavel'],
  pieces: [
    { id: 'letter', log: 'He asked her to come.', line: '', sources: [{ kind: 'thing', id: 'thing:letter' }] },
    { id: 'hearth', log: 'Nine marks.', line: '', sources: [{ kind: 'spot', id: 'spot:hearth', line: 'Nine cuts.' }] },
  ],
  enough: [['letter', 'hearth']], comes_of_it: [{ kind: 'tell', npc: 'npc:pavel', line: 'He sits down.', regard: 5 }],
};

describe('the texts section', () => {
  it('writes the words by their id, and never loses any to an id that is taken', () => {
    const kept = edit('texts', { texts: TEXTS });
    fireEvent.change(within(screen.getAllByRole('group', { name: /^Its words/ })[0]).getByRole('textbox'), { target: { value: 'Come on the tenth. ' } });
    expect(kept()).toEqual({ ...TEXTS, 'text:letter': { form: 'letter', text: 'Come on the tenth. ' } });
    fireEvent.change(screen.getAllByLabelText(/^Text id/)[1], { target: { value: 'text:letter' } });
    expect(kept()).toEqual({ 'text:letter': { form: 'letter', text: 'Come on the tenth. ' }, 'text:letter-2': { form: 'inscription', text: 'Marta.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add a text' }));
    expect(Object.keys(kept() as object)).toHaveLength(3);
  });
});

describe('the old stories section', () => {
  it('keeps a story as it was stored when only its name changes', () => {
    const kept = edit('old_stories', { old_stories: [STORY] });
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'The mended boat' } });
    expect(kept()).toEqual([{ ...STORY, name: 'The mended boat' }]);
  });

  it('asks of a way to find a piece only what its kind has, and stores nothing else', () => {
    const kept = edit('old_stories', { old_stories: [STORY] });
    const hearth = screen.getByText('hearth: Nine marks.').closest('details')!;
    fireEvent.change(within(hearth).getByLabelText('Found by'), { target: { value: 'person' } });
    expect(within(hearth).queryByLabelText('Spot')).not.toBeInTheDocument();
    fireEvent.change(within(hearth).getByLabelText('Person'), { target: { value: 'npc:pavel' } });
    fireEvent.change(within(hearth).getByLabelText(/^By the fact they tell/), { target: { value: 'fact:marks' } });
    expect((kept() as typeof STORY[])[0].pieces[1].sources).toEqual([{ kind: 'person', id: 'npc:pavel', fact: 'fact:marks' }]);
  });

  it('writes the sets that are enough and what comes of it', () => {
    const kept = edit('old_stories', { old_stories: [STORY] });
    fireEvent.change(screen.getByLabelText(/^Piece ids/), { target: { value: 'hearth, letter' } });
    fireEvent.change(screen.getByLabelText('What comes of it'), { target: { value: 'fact' } });
    fireEvent.change(screen.getByLabelText(/^The fact it sets/), { target: { value: 'boat_known' } });
    const [story] = kept() as typeof STORY[];
    expect(story.enough).toEqual([['hearth', 'letter']]);
    expect(story.comes_of_it).toEqual([{ kind: 'fact', fact: 'boat_known' }]);
  });
});

const FINDS = { id: 'place:mill', spots: [{ id: 'spot:beam', name: 'the beam', check_difficulty: 10, things: [] }], inscriptions: [] };

describe('what can be searched in a place', () => {
  it('adds a spot with a thing in it, and keeps the rest as it was', () => {
    const kept = edit('place_finds', { place_finds: [FINDS] });
    fireEvent.click(screen.getByRole('button', { name: 'Add a thing that lies there' }));
    fireEvent.change(screen.getByLabelText('What the hero sees'), { target: { value: 'a swollen ledger' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add an inscription' }));
    expect(kept()).toEqual([{ ...FINDS, spots: [{ ...FINDS.spots[0], things: [{ id: 'item:found-1', name: 'a swollen ledger', description: '', reads: '' }] }],
      inscriptions: [{ id: 'inscription:found-1', name: '', reads: '' }] }]);
  });

  it('gives what is added an id that no other place has, and leaves the older one its own', () => {
    const named = { id: 'place:yard', spots: [{ id: 'spot:found-1', name: 'the well', check_difficulty: 10, things: [{ id: 'item:found-1', name: 'a ring', description: '', reads: '' }] }], inscriptions: [] };
    const kept = edit('place_finds', { place_finds: [{ id: 'place:mill', spots: [], inscriptions: [] }, named] });
    fireEvent.click(screen.getAllByRole('button', { name: 'Add a spot' })[0]);
    fireEvent.click(screen.getAllByRole('button', { name: 'Add a thing that lies there' })[0]);
    const [mill, yard] = kept() as typeof named[];
    expect(yard).toEqual(named);
    expect(mill.spots).toHaveLength(1);
    expect(mill.spots[0].id).not.toBe('spot:found-1');
    expect(mill.spots[0].things[0].id).toMatch(/^item:found-[2-9]\d*$/);
  });

  it('takes in a story World Forge wrote, beside what the draft has', () => {
    const things = [{ id: 'item:x:1', name: 'a ledger', description: '', reads: 'text:x:1' }];
    const forged = { story: { ...STORY, id: 'story:x' }, texts: { 'text:x:1': { form: 'ledger', text: 'Four.' } },
      place_finds: [{ id: 'place:mill', spots: [{ id: 'spot:x:1', name: 'a loose board', check_difficulty: 13, things }], inscriptions: [] }] };
    const start = { old_stories: [STORY], texts: TEXTS, place_finds: [FINDS] } as unknown as RpgPlaySectionsDraft;
    const next = withOldStory(start, forged as never) as unknown as Record<string, unknown>;
    expect(next.old_stories).toEqual([STORY, forged.story]);
    expect(next.texts).toEqual({ ...TEXTS, ...forged.texts });
    expect(next.place_finds).toEqual([{ ...FINDS, spots: [...FINDS.spots, ...forged.place_finds[0].spots] }]);
    expect(start.place_finds).toEqual([FINDS]);
    const named = withDraftedFinds(refs, next as unknown as RpgPlaySectionsDraft);
    expect(named.spots.map((row) => row.id)).toEqual(['spot:hearth', 'spot:beam', 'spot:x:1']);
    expect(named.things.at(-1)).toEqual({ id: 'thing:x:1', name: 'a ledger' });
  });
});

it('says what the checks found, by name and in their own words', () => {
  expect(describeFinding('play_section_bad_text:texts:text:x is read by nothing', name)).toBe('A text: text:x is read by nothing');
  expect(describeFinding('play_section_bad_hidden_place:locations:place:mill: it has no roads: nobody could find it', name))
    .toBe('The hidden place The Mill: it has no roads: nobody could find it');
  expect(describeFinding('play_section_bad_story:old_stories:story:boat: it could be lost for good', name)).toBe('The old story story:boat: it could be lost for good');
  expect(describeFinding('play_section_bad_finds:place_finds:place:mill: it is written twice', name)).toBe('What can be found there: The Mill: it is written twice');
  expect(describeFinding('play_section_left_to_nobody:locations:place:mill', name)).toMatch(/^Somebody left The Mill, .*a note/);
});
