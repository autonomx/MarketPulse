import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { RpgPlaySectionsDraft, RpgPlaySectionsReferences } from './api/rpgWorldPlaySectionsClient';
import { PlaySectionRows } from './RpgPlaySectionForm';
import { PLAY_SECTIONS, describeFinding } from './rpgPlaySectionFields';

const refs: RpgPlaySectionsReferences = {
  people: [], places: [{ id: 'loc:inn', name: 'The Inn' }], items: [{ id: 'item:cup', name: 'Silver Cup' }], creatures: [], regions: [],
  quests: [], shots: [], settlements: [], groups: [], trades: [], offices: [], making_trades: [], stations: [], goods_groups: [],
  ground_goods: [], grounds: [], gear_kinds: [], properties: [], spots: [], inscriptions: [], things: [],
};
const names = new Map(Object.values(refs).flat().map((row) => [row.id, row.name]));
const name = (id: unknown) => names.get(String(id)) ?? String(id);
const games = PLAY_SECTIONS.find((section) => section.id === 'games')!;

describe('the games section', () => {
  it('writes a game of skill, and takes what helps at it away from a game of chance', () => {
    let draft = { games: [] } as unknown as RpgPlaySectionsDraft;
    function Editor() {
      const [rows, setRows] = useState(games.read(draft));
      return <PlaySectionRows rows={rows} spec={games.rows} context={{ refs, name }}
        onChange={(next) => { draft = games.write(draft, next); setRows(next); }} />;
    }
    render(<Editor />);
    const kept = () => (draft as unknown as { games: unknown[] }).games;
    fireEvent.click(screen.getByRole('button', { name: 'Add game' }));
    expect(screen.queryByLabelText('What helps at it')).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('What its people call it'), { target: { value: 'archery' } });
    fireEvent.change(screen.getByLabelText('What decides it'), { target: { value: 'skill' } });
    fireEvent.change(screen.getByLabelText(/^The weapon/), { target: { value: 'bow' } });
    expect(kept()).toEqual([{ id: 'game_1', name: 'archery', kind: 'skill', attribute: 'dexterity', weapon: 'bow', places: [] }]);
    fireEvent.change(screen.getByLabelText('What decides it'), { target: { value: 'chance' } });
    expect(kept()).toEqual([{ id: 'game_1', name: 'archery', kind: 'chance', attribute: null, weapon: '', places: [] }]);
  });

  it('gives a new game an id of its own', () => {
    expect(games.rows.blank([{ id: 'game_1' }, { id: 'game_3' }]).id).toBe('game_4');
    expect(games.rows.blank([{ id: 'x' }, { id: 'game_3' }]).id).toBe('game_4');
  });

  it('says what is wrong in words', () => {
    expect(describeFinding('play_section_game_twice:games:dice', name)).toBe('Games: two games share the id or the name dice');
    expect(describeFinding('play_section_unknown_place:games:loc:gone', name)).toBe('Games names a place the world does not have: loc:gone');
    expect(describeFinding('play_section_contest_of_chance:belief:road.Founding Day:dice', name))
      .toBe('Belief: Founding Day: its contest is of dice, a game of chance; a contest needs a game of skill or of the body');
    expect(describeFinding('play_section_contest_prize:belief:road.Founding Day:item:cup', name)).toContain('prize Silver Cup is no thing');
    expect(describeFinding('play_section_invalid:games[0]:a_game_of_skill_or_of_the_body_needs_an_attribute', name))
      .toBe('Games: A game of skill or of the body needs the attribute that helps at it');
  });
});
