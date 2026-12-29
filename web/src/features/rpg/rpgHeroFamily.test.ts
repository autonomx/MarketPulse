import { describe, expect, it } from 'vitest';
import { heroFamilyFromProposal, heroFamilyProblem, heroFamilyRequest } from './rpgHeroFamily';

describe('the wizard family step', () => {
  it('sends nothing for an adult hero with no kin', () => {
    expect(heroFamilyRequest(undefined)).toEqual({});
    expect(heroFamilyRequest({ band: 'adult', relatives: [{ who: 'parent', name: '  ' }] })).toEqual({});
  });

  it('sends the relatives with their slots, a young child living with the spouse', () => {
    const sent = heroFamilyRequest({
      band: 'adult',
      parents: 'separated',
      relatives: [
        { who: 'parent', name: ' Mara ' },
        { who: 'spouse', name: 'Tam' },
        { who: 'child', name: 'Pip' },
      ],
    });
    expect(sent).toEqual({
      hero_band: 'adult',
      hero_family: [
        { who: 'parent', name: 'Mara', parents: 'separated' },
        { who: 'spouse', name: 'Tam' },
        { who: 'child', name: 'Pip', lives_with: 2 },
      ],
    });
  });

  it('ties a step-parent to the first parent chosen, and an elder may have a grown child', () => {
    const sent = heroFamilyRequest({
      band: 'elder',
      relatives: [{ who: 'parent', name: 'Ilse' }, { who: 'step_parent', name: 'Bram', raised: true }, { who: 'child', name: 'Ada', grown: true }],
    });
    expect(sent.hero_family?.[1]).toEqual({ who: 'step_parent', name: 'Bram', partner_of: 1, raised: true, state: 'wed' });
    expect(sent.hero_family?.[2]).toEqual({ who: 'child', name: 'Ada', grown: true });
    expect(sent.hero_band).toBe('elder');
  });

  it('names what the server would refuse', () => {
    expect(heroFamilyProblem({ band: 'adult', relatives: [{ who: 'child', name: 'Ada', grown: true }] })).toMatch(/elder/);
    expect(heroFamilyProblem({ band: 'adult', relatives: [{ who: 'step_parent', name: 'Bram' }] })).toMatch(/parent/);
    expect(heroFamilyProblem({ band: 'adult', relatives: [{ who: 'child', name: 'Pip' }] })).toMatch(/lives with/);
    expect(heroFamilyProblem({ band: 'adult', relatives: [{ who: 'spouse', name: 'Tam' }, { who: 'child', name: 'Pip' }] })).toBe('');
    const three = [{ who: 'parent' as const, name: 'Ilse' }, { who: 'parent' as const, name: 'Odo' }, { who: 'step_parent' as const, name: 'Bram' }];
    expect(heroFamilyProblem({ band: 'adult', relatives: three })).toMatch(/parted or separated/);
    expect(heroFamilyProblem({ band: 'adult', parents: 'separated', relatives: three })).toMatch(/partner instead/);
    expect(heroFamilyProblem({ band: 'adult', parents: 'ended', relatives: three })).toBe('');
    // a grown child is no one for a young child to live with (review 2026-12-17)
    const children = [{ who: 'child' as const, name: 'Ada', grown: true }, { who: 'child' as const, name: 'Pip' }];
    expect(heroFamilyProblem({ band: 'elder', relatives: children })).toMatch(/lives with/);
  });

  it('reads a proposed family into the form, dropping what the form cannot hold', () => {
    expect(heroFamilyFromProposal(null)).toBeNull();
    expect(heroFamilyFromProposal({ band: 'ancient', parents: 'feuding', relatives: [
      { who: 'cousin', name: 'Ada' }, { who: 'parent', name: '  ' }, { who: 'step_parent', name: 'Wen' }, 'x',
    ] })).toEqual({ band: 'adult', relatives: [{ who: 'step_parent', name: 'Wen', state: 'wed', raised: true }] });
  });
});
