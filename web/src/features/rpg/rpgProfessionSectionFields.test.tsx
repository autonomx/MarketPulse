import { useState } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { RpgPlaySectionsDraft, RpgPlaySectionsReferences } from './api/rpgWorldPlaySectionsClient';
import { RpgTaughtPatterns } from './RpgTaughtPatterns';
import { PlaySectionRows } from './RpgPlaySectionForm';
import { PLAY_SECTIONS, describeFinding } from './rpgPlaySectionFields';

const refs: RpgPlaySectionsReferences = {
  people: [], places: [{ id: 'loc:mine', name: 'The Mine' }], items: [{ id: 'item:blade', name: 'Oath Blade' }, { id: 'item:ore', name: 'Star Ore' }],
  creatures: [], regions: [], quests: [], shots: [], settlements: [], groups: [], trades: [], offices: [],
  making_trades: [{ id: 'smithing', name: 'Smithing' }], stations: [{ id: 'forge', name: 'Forge' }],
  goods_groups: [{ id: 'materials', name: 'Materials' }, { id: 'arms', name: 'Arms' }], ground_goods: [{ id: 'metal', name: 'Metal' }],
  grounds: [{ id: 'hills', name: 'Hills' }], gear_kinds: [{ id: 'sword', name: 'Sword' }], properties: [{ id: 'keen', name: 'Keen' }], spots: [], inscriptions: [], things: [],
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
  return () => (held.draft as unknown as { professions: Record<string, unknown> }).professions;
}

describe('the professions section', () => {
  it('writes a recipe, and leaves to the game what is left out', () => {
    const kept = edit('recipes', { professions: { trade_words: { smithing: 'ironcraft' } } });
    fireEvent.click(screen.getByRole('button', { name: 'Add recipe' }));
    fireEvent.change(screen.getByLabelText(/^Makes/), { target: { value: 'item:blade' } });
    fireEvent.change(screen.getByLabelText('Trade'), { target: { value: 'smithing' } });
    fireEvent.change(screen.getByLabelText('Made by'), { target: { value: 'anybody' } });
    fireEvent.change(screen.getByLabelText(/^Goods$/), { target: { value: 'materials' } });
    expect(kept()).toEqual({ trade_words: { smithing: 'ironcraft' }, recipes: [{
      makes: { item_id: 'item:blade', quantity: 1 }, trade: 'smithing', level: '', station: null, hours: null,
      goods: [{ group: 'materials', share: 1000 }], items: [], known: false, note: '' }] });
    fireEvent.change(screen.getByLabelText('Trade'), { target: { value: '' } });
    expect((kept().recipes as Array<{ trade: unknown }>)[0].trade).toBeNull();
  });

  it('keeps finds to a place or to a kind of ground', () => {
    const kept = edit('finds', { professions: { finds: [{ place: '', ground: 'hills', things: [{ item_id: 'item:ore', weight: 1, once: true }] }] } });
    fireEvent.change(screen.getByLabelText('At a place'), { target: { value: 'loc:mine' } });
    expect(kept().finds).toEqual([{ place: 'loc:mine', ground: '', things: [{ item_id: 'item:ore', weight: 1, once: true }] }]);
    expect(screen.queryByLabelText('On any ground of a kind')).not.toBeInTheDocument();
  });

  it('gives a trade one word', () => {
    const kept = edit('trade_words', { professions: { trade_words: { smithing: 'ironcraft' } } });
    fireEvent.click(screen.getByRole('button', { name: 'Add a word' }));
    expect(kept().trade_words).toEqual({ smithing: 'ironcraft', carpentry: 'carpentry' });
    fireEvent.change(screen.getAllByLabelText('Trade').at(-1)!, { target: { value: 'smithing' } });
    expect(kept().trade_words).toEqual({ smithing: 'ironcraft', carpentry: 'carpentry' });
  });

  it('says what is wrong, and what would mend it', () => {
    const say = (finding: string) => describeFinding(`play_section_${finding}`, name);
    expect(say('recipe_needs_itself:professions:item:blade')).toMatch(/^Professions: Oath Blade needs itself/);
    expect(say('recipe_loses:professions:item:blade:7-12')).toBe(
      'Professions: at level 7-12, Oath Blade is worth less than what it is made of (a note: it can be published)');
    expect(say('trade_nothing_finer:professions:smithing')).toMatch(/^Smithing: it ends at “able”.*Add an uncommon thing/);
    expect(say('station_nobody:professions:table')).toMatch(/nobody keeps an apothecary’s table/);
    expect(say('invalid:professions:recipes.0:Value error, recipe_shares_not_1000')).toMatch(/don’t add up to 1000/);
    expect(say('making_dropped:professions:item:blade:recipe_one_too_many')).toMatch(
      /^Professions: World Forge’s own way to make Oath Blade was left out: .*\(a note: it can be published\)$/);
    expect(say('teaches_no_pattern:professions:item:blade')).toMatch(/nobody has to learn it or nobody can make it/);
    expect(say('unknown_item:professions:item:gone')).not.toBe('play_section_unknown_item:professions:item:gone');
  });
});

describe('what a person teaches the making of', () => {
  it('keeps a plain id, a price of their own, and takes the field out with the last row', () => {
    let entity: Record<string, unknown> = { id: 'npc:orik', teaches_patterns: ['item:blade'] };
    function Editor() {
      const [now, setNow] = useState(entity);
      return <RpgTaughtPatterns entity={now} person onChange={(next) => { entity = next; setNow(next); }} />;
    }
    render(<Editor />);
    const box = screen.getByRole('group', { name: 'Teaches how to make' });
    fireEvent.change(within(box).getByLabelText(/^Price/), { target: { value: '40' } });
    expect(entity.teaches_patterns).toEqual([{ item_id: 'item:blade', price: 40 }]);
    fireEvent.change(within(box).getByLabelText(/^Price/), { target: { value: '' } });
    expect(entity.teaches_patterns).toEqual([{ item_id: 'item:blade' }]);
    fireEvent.click(within(box).getByRole('button', { name: 'Remove' }));
    expect(entity).toEqual({ id: 'npc:orik' });
  });
});
