import { fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../../test/renderWithProviders';
import { rpgWorldProgressionClient, type RpgGrowthTreeDocument, type RpgWorldProgressionState } from './api/rpgWorldProgressionClient';
import { RpgWorldProgressionPanel, rankWords } from './RpgWorldProgressionPanel';

const tree: RpgGrowthTreeDocument = {
  pools: { stamina: { label: 'Stamina' }, power: { label: 'RAM' } },
  paths: [{ path_id: 'netrunner', name: 'Netrunner', summary: 'Into the net.', skills: ['netcraft'] }],
  skills: [{
    skill_id: 'netcraft', name: 'Netcraft', role: 'power', pool: 'power',
    ranks: [{ rank: 1, effects: [{ effect: 'pool', amount: 5 }] }, { rank: 2, effects: [{ effect: 'cost', amount: 2 }] }],
  }],
  abilities: [{
    ability_id: 'black_ice', name: 'Black Ice', icon: '❄', description: 'Their systems freeze.', path_id: 'netrunner',
    tier: 2, requires_skill: { skill_id: 'netcraft', rank: 2 }, requires_augment: 'ghosthand', resource_cost: { mana: 14 },
  }],
  augments: [{ augment_id: 'ghosthand', name: 'Ghosthand Rig', description: 'The net, by touch.' }],
  augment_rules: { installer: ['ripperdoc'] },
  respec: { service: ['fixer'] },
};

const perks = {
  answer: { words: 'You strike back, for half damage.', stronger: 'You strike back, for whole damage.' },
  try_again: { words: 'Trying again is no harder.', stronger: '' },
};

function state(overrides: Partial<RpgWorldProgressionState>): RpgWorldProgressionState {
  return { ok: true, world_id: 'world:1', adopted: null, proposal: null, generic: tree, perks, ...overrides } as RpgWorldProgressionState;
}

afterEach(() => vi.restoreAllMocks());

describe('the World Forge growth tree page', () => {
  it('says each rank in words with the world’s pool', () => {
    expect(rankWords([{ effect: 'pool', amount: 5 }], 'RAM')).toBe('+5 RAM maximum');
    expect(rankWords([{ effect: 'critical', amount: 1 }, { effect: 'hit', amount: 1 }], 'RAM')).toBe('critical on 19+, +1 to hit');
  });

  it('shows the tree in the world’s words, and adopts a valid draft', async () => {
    vi.spyOn(rpgWorldProgressionClient, 'state').mockResolvedValue(state({ proposal: { tree, findings: [], repairs: 1 } }));
    const adopt = vi.spyOn(rpgWorldProgressionClient, 'adopt').mockResolvedValue(state({ adopted: tree }));
    renderWithProviders(<RpgWorldProgressionPanel worldId="world:1" />);

    expect(await screen.findByRole('heading', { name: 'Netrunner' })).toBeInTheDocument();
    expect(screen.getByText('+5 RAM maximum')).toBeInTheDocument();
    expect(screen.getByText('14 RAM · needs Netcraft 2, Ghosthand Rig')).toBeInTheDocument();
    expect(screen.getByText('Installed by a ripperdoc:')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Adopt this tree' }));
    await waitFor(() => expect(adopt).toHaveBeenCalledWith('world:1'));
    expect(await screen.findByText('Adopted: campaigns made from now on grow on this tree.')).toBeInTheDocument();
  });

  it('shows a skill’s styles, their masteries and what each perk does', async () => {
    const step = { path_id: 'netrunner', description: 'A step.' };
    const styled: RpgGrowthTreeDocument = {
      ...tree,
      skills: [{ ...tree.skills![0]!, styles: [{ style_id: 'cold', name: 'The Cold Hand', summary: 'Wait for them.' }] }],
      abilities: [
        { ...step, ability_id: 'a', name: 'Reply', tier: 2, keeps: 'answer', style: 'cold', requires_skill: { skill_id: 'netcraft', rank: 2 } },
        { ...step, ability_id: 'b', name: 'Feint', tier: 3, style: 'cold', requires_skill: { skill_id: 'netcraft', rank: 3 }, prerequisites: ['a'] },
        { ...step, ability_id: 'c', name: 'Full Reply', tier: 4, keeps: 'answer', stronger: true, mastery: true, style: 'cold', requires_skill: { skill_id: 'netcraft', rank: 4 }, prerequisites: ['b'] },
      ],
    };
    vi.spyOn(rpgWorldProgressionClient, 'state').mockResolvedValue(state({ adopted: styled }));
    renderWithProviders(<RpgWorldProgressionPanel worldId="world:1" />);

    expect(await screen.findByRole('list', { name: 'Styles of Netcraft' })).toHaveTextContent('The Cold Hand Wait for them. Reply → Feint → Full Reply');
    expect(screen.getByText('tier 2 · perk · The Cold Hand')).toBeInTheDocument();
    expect(screen.getByText('mastery · perk · The Cold Hand')).toBeInTheDocument();
    expect(screen.getByText('You strike back, for half damage.')).toBeInTheDocument();
    expect(screen.getByText('You strike back, for whole damage.')).toBeInTheDocument();
    expect(screen.getByText('always at work · needs Netcraft 2')).toBeInTheDocument();
  });

  it('keeps a draft the checker still faults from being adopted, and says why', async () => {
    vi.spyOn(rpgWorldProgressionClient, 'state').mockResolvedValue(state({
      proposal: { tree, findings: ['paths: 3 to 4 paths'], repairs: 2 },
    }));
    renderWithProviders(<RpgWorldProgressionPanel worldId="world:1" />);

    expect(await screen.findByText('paths: 3 to 4 paths')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Adopt this tree' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Draft from the lore' })).toBeEnabled();
  });
});
