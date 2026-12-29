import { describe, expect, it } from 'vitest';

import { describeFinding } from './rpgPlaySectionFields';
import { leavesFields } from './rpgLeavingFields';

const name = (_kind: string, id: string) => id;

describe('what a finding about a ward says', () => {
  it('names the ward, whose id may hold colons, and what is wrong with it', () => {
    expect(describeFinding('play_section_bad_ward:ward:gate:strength', name as never)).toMatch(/^The ward ward:gate .*10.*22/);
  });

  it('says a ward with no other way past it is a note, not a refusal', () => {
    expect(describeFinding('play_section_ward_no_other_way:ward:gate', name as never)).toBe(
      'The ward ward:gate bars or holds something no one gets at another way (a note: it can be published)');
  });
});

describe('what World Forge says of a world it wrote', () => {
  const named = (id: unknown) => (id === 'ent:actors:001' ? 'Mara' : String(id));

  it('names whose choice was left out, whose id holds colons, and why', () => {
    expect(describeFinding('play_section_choice_dropped:ent:actors:001:debt_to_nobody', named)).toBe(
      'Mara was given a debt to someone who isn’t in the world (a note: it can be published)');
  });

  it('says what it drafted and what it left to the game', () => {
    expect(describeFinding('play_section_drafted:brokers', named)).toMatch(/^World Forge drafted who gives paid work from the lore/);
    expect(describeFinding('play_section_draft_left_out:watch', named)).toMatch(/couldn’t draft who keeps the peace/);
  });
});

describe('what a finding about how a creature fights says', () => {
  it.each(['play_section_creature_keeps_away_without_a_shot:bestiary:creature:wolf',
    'play_section_creature_power_leaves_a_barrier:bestiary:creature:ogre',
    'play_section_summon_unknown_creature:bestiary:creature:ogre',
    'play_section_summon_summons:bestiary:creature:ogre',
    'play_section_ability_summons_nobody:bestiary:creature:ogre',
    'play_section_ability_summons_a_summoner:bestiary:creature:ogre',
    'play_section_creature_too_big_for_its_sites:bestiary:creature:ogre'])('has a sentence of its own for %s', (code) => {
    expect(describeFinding(code, (id: unknown) => String(id))).toMatch(/creature:(wolf|ogre)/);
    expect(describeFinding(code, (id: unknown) => String(id))).not.toContain('play_section_');
  });
});

describe('what a power leaves on the ground (fight-tactics.md, 12)', () => {
  it('is a row inside the power, with its own fields, and nothing when it leaves nothing', () => {
    const fields = leavesFields([['heat', 'Heat'], ['cold', 'Cold']]);
    const [kind, ...rest] = fields;
    const shown = (row: Record<string, unknown>) => rest.filter((field) => field.shown?.(row)).length;
    const power = { name: 'Fire', leaves: null };
    expect([kind.read?.(power), shown(power)]).toEqual([null, 0]);
    const burning = kind.edit!(power, 'hazard');
    expect(burning).toEqual({ name: 'Fire', leaves: { kind: 'hazard', squares: 'one', turns: 3, harm: 'heat', damage_min: 1, damage_max: 4 } });
    expect([kind.read?.(burning), shown(burning)]).toEqual(['hazard', 5]);
    const harm = rest.find((field) => field.key === 'leaves_harm')!;
    expect(harm.read?.(harm.edit!(burning, 'cold'))).toBe('cold');
    expect(kind.edit!(burning, null)).toEqual(power);
  });

  it('may be a creature it calls instead, which the form asks for and nothing else', () => {
    const [kind, ...rest] = leavesFields([['heat', 'Heat']]);
    const calling = kind.edit!({ name: 'Call', leaves: null }, 'summon');
    const shown = rest.filter((field) => field.shown?.(calling));
    expect(shown.map((field) => field.key)).toEqual(['leaves_creature']);
    expect(shown[0]!.edit!(calling, 'creature:wolf')).toEqual({ name: 'Call', leaves: { kind: 'summon', creature: 'creature:wolf' } });
    expect(kind.read?.(calling)).toBe('summon');
  });
});
