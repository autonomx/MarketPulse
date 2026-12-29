import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { rpgItemGatewayClient } from './rpgItemApi';
import { rpgSessionClient } from './api/rpgSessionClient';
import { RpgLoadoutTabs } from './RpgLoadoutTabs';
import { hotbarAbilities, inventoryItems } from '../../test/rpgUiFixtures';
import { createTestQueryClient } from '../../test/renderWithProviders';

type LoadoutTabsProps = Parameters<typeof RpgLoadoutTabs>[0];

function renderLoadoutTabs({ section = 'pack', ...props }: Omit<LoadoutTabsProps, 'section'> & { section?: LoadoutTabsProps['section'] }) {
  const queryClient = createTestQueryClient();

  return render(
    <QueryClientProvider client={queryClient}>
      <RpgLoadoutTabs {...props} section={section} />
    </QueryClientProvider>,
  );
}

function mockLiveItemApis(sessionPayload: Record<string, unknown> = { ok: true }) {
  const getRpgSession = vi.spyOn(rpgSessionClient, 'getRpgSession').mockResolvedValue(sessionPayload as never);
  const post = vi.spyOn(rpgItemGatewayClient, 'post').mockImplementation(async (_path: `/api/${string}`, body: unknown) => {
    const payload = body as Record<string, unknown>;
    if (payload.action === 'ability_detail') {
      return {
        ok: true,
        ability_detail: {
          ability_id: payload.ability_id,
          name: payload.ability_name,
          summary: `LLM ability detail: ${payload.ability_name} is grounded in the current campaign.`,
          resource_cost: { stamina: 10 },
          cooldown_turns: 1,
          source: 'llm',
        },
      } as never;
    }
    return { ok: true } as never;
  });
  return { getRpgSession, post };
}

function liveAbilitySession() {
  return {
    ok: true,
    session: {
      state: {
        player: { level: 2 },
        ability_tree: {
          tree_id: 'warden-tree',
          class_name: 'Warden',
          categories: [
            { category_id: 'traits', name: 'Traits', capability: 'resolve', dimensions: ['relationships'], abilities: ['steady_hand'] },
          ],
          abilities: [
            {
              ability_id: 'steady_hand',
              name: 'Steady Hand',
              kind: 'narrative_trait',
              purpose: 'support',
              dimensions: ['relationships'],
              influence_tags: ['calm'],
              icon: '◇',
              description: 'Keeps the party steady under pressure.',
            },
          ],
        },
        ability_state: {
          unlocked: ['steady_hand'],
          ranks: { steady_hand: 1 },
          active_effects: [{ name: 'Calm Focus', purpose: 'steady aim', dimensions: ['resources'], remaining_turns: 2 }],
        },
      },
    },
    growth: {
      level: 2, points: 1, path_id: 'warden', pools: { stamina: 'Stamina', power: 'Focus' },
      paths: [{ path_id: 'warden', name: 'Warden', summary: 'Holds the line.', capability: 'combat', chosen: true, skills: [], abilities: [] }],
      attributes: [],
      services: { installer_words: [], trainer_words: ['mentor'], capacity: 3, augments: [], respec: { points: 0, price: '', offered: false } },
    },
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('RpgLoadoutTabs', () => {
  it('shows the pack on its own, each action saying what it does', () => {
    renderLoadoutTabs({ hotbarAbilities, inventoryItems, onSelectCommand: vi.fn() });

    expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Carried items' })).toHaveTextContent('12');
    expect(screen.getByRole('button', { name: 'Healing potion' })).toBeInTheDocument();
    expect(screen.getByLabelText('Selected item details: Healing potion')).toHaveTextContent('Nothing more is known of it.');
    expect(screen.getByRole('button', { name: 'Use' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Use' })).toHaveTextContent('Use');
  });

  it('marks what the hero is wearing in the pack', () => {
    renderLoadoutTabs({
      hotbarAbilities,
      inventoryItems: [{ icon: 'x', count: '1', label: 'Travel Cloak', worn: true }, { icon: 'x', count: '1', label: 'Torch', worn: false }],
      onSelectCommand: vi.fn(),
    });
    expect(screen.getByRole('button', { name: 'Travel Cloak' })).toHaveTextContent('Worn');
    expect(screen.getByRole('button', { name: 'Torch' })).not.toHaveTextContent('Worn');
  });

  it('draws an item by its look, and keeps the letter mark for one without', () => {
    renderLoadoutTabs({
      hotbarAbilities,
      inventoryItems: [
        { icon: 'S', count: '1', label: 'Short Sword', look: { style: 'village', kind: 'blade', material: 'steel', colour: 'brown', glow: 'none' } },
        { icon: 'T', count: '1', label: 'Torch' },
      ],
      onSelectCommand: vi.fn(),
    });
    expect(screen.getByRole('button', { name: 'Short Sword' }).querySelector('.rpg-item-slot-figure')).not.toBeNull();
    const torch = screen.getByRole('button', { name: 'Torch' });
    expect(torch.querySelector('svg')).toBeNull();
    expect(torch.querySelector('.rpg-item-slot-icon')).toHaveTextContent('T');
  });

  it('opens the character on how the hero stands and switches to growth and hotbar', () => {
    renderLoadoutTabs({ hotbarAbilities, inventoryItems, onSelectCommand: vi.fn(), section: 'character', statusPanel: <p>Level 14 Ranger</p> });

    expect(screen.getByRole('tab', { name: 'Status' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel', { name: 'Status' })).toHaveTextContent('Level 14 Ranger');
    expect(screen.queryByRole('tab', { name: 'Inventory' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Growth' }));

    expect(screen.getByRole('tab', { name: 'Growth' })).toHaveAttribute('aria-selected', 'true');
    // No campaign: no tree to show, and no coverage summary, Skills, Traits or Coverage tabs (one tree view, Q-45).
    expect(screen.getByRole('tabpanel', { name: 'Growth' })).toHaveTextContent('No growth tree yet');
    expect(screen.queryByRole('tab', { name: 'Skills' })).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Coverage' })).not.toBeInTheDocument();
    expect(screen.queryByText(/dimension coverage/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Hotbar' }));

    expect(screen.getByRole('tab', { name: 'Hotbar' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel', { name: 'Hotbar' })).toHaveTextContent('Frost Arrow');
    expect(screen.getByRole('button', { name: /Aimed Shot/ })).toBeInTheDocument();
  });

  it('turns hotbar interactions into replay-preserving commands without a live session', () => {
    const onSelectCommand = vi.fn();
    renderLoadoutTabs({ hotbarAbilities, inventoryItems, onSelectCommand, section: 'character' });

    fireEvent.click(screen.getByRole('tab', { name: 'Hotbar' }));
    fireEvent.click(screen.getByRole('button', { name: /Frost Arrow/ }));

    expect(onSelectCommand).toHaveBeenLastCalledWith('Use Frost Arrow from hotbar slot 2 on the best available target.');
  });

  it('wires the empty inventory slot to a pickup/search command', () => {
    const onSelectCommand = vi.fn();
    renderLoadoutTabs({ hotbarAbilities, inventoryItems, onSelectCommand });

    fireEvent.click(screen.getByRole('button', { name: 'Search for inventory supplies' }));

    expect(onSelectCommand).toHaveBeenLastCalledWith('Search the area for useful supplies I can pick up and add to my inventory.');
  });

  it('shows the item as the world describes it, with only the actions the game offers', () => {
    const cloak = { icon: '◇', count: '1', label: 'Travel Cloak', actions: ['unequip', 'drop', 'sell'], category: 'clothing', description: 'keeps the rain off', worn: true };
    renderLoadoutTabs({ hotbarAbilities, inventoryItems: [cloak], onSelectCommand: vi.fn(), selectedSessionId: 'session-live' });

    const details = screen.getByLabelText('Selected item details: Travel Cloak');
    expect(details).toHaveTextContent('Keeps the rain off.');
    expect(details).toHaveTextContent('StatusWorn');
    const toolbar = screen.getByRole('toolbar', { name: 'Selected item contextual actions' });
    expect(within(toolbar).getAllByRole('button').map((button) => button.getAttribute('aria-label'))).toEqual(['Unequip', 'Drop', 'Sell']);
  });

  it('takes each pack action as a turn: the loadout one, or a typed sale', () => {
    const onApplyLoadoutAction = vi.fn();
    const onSubmitCommand = vi.fn();
    const potion = { icon: '◇', count: '2', label: 'Healing Potion', actions: ['use', 'drop', 'sell'] };
    renderLoadoutTabs({ hotbarAbilities, inventoryItems: [potion], onApplyLoadoutAction, onSelectCommand: vi.fn(), onSubmitCommand, selectedSessionId: 'session-live' });

    fireEvent.click(screen.getByRole('button', { name: 'Use' }));
    expect(onApplyLoadoutAction).toHaveBeenCalledWith({ action: 'use', item_name: 'Healing Potion' });
    fireEvent.click(screen.getByRole('button', { name: 'Sell' }));
    expect(onSubmitCommand).toHaveBeenCalledWith('I sell the Healing Potion.');
  });

  it('describes an ability on hover from its own detail', async () => {
    mockLiveItemApis();
    renderLoadoutTabs({ hotbarAbilities, inventoryItems, onSelectCommand: vi.fn(), selectedSessionId: 'session-live' });

    fireEvent.mouseEnter(screen.getByRole('button', { name: 'Aimed Shot' }));
    const abilityDescription = await screen.findByText('LLM ability detail: Aimed Shot is grounded in the current campaign.');
    const abilityTooltip = abilityDescription.closest('[role="tooltip"]');
    expect(abilityTooltip).toHaveTextContent('10 Stamina');
    expect(abilityTooltip).toHaveTextContent('1-turn cooldown');
  });

  it("shows the campaign's growth tree and its active effects", async () => {
    const onSelectCommand = vi.fn();
    mockLiveItemApis(liveAbilitySession());

    renderLoadoutTabs({ hotbarAbilities, inventoryItems, onSelectCommand, section: 'character', selectedSessionId: 'session-live' });

    fireEvent.click(screen.getByRole('tab', { name: 'Growth' }));
    expect(await screen.findByRole('heading', { name: 'Warden' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('1 point waiting');

    fireEvent.click(screen.getByRole('tab', { name: 'Effects' }));
    expect(await screen.findByText('Calm Focus')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Use effect' }));
    expect(onSelectCommand).toHaveBeenLastCalledWith('Act while taking advantage of the active effect Calm Focus.');
  });

  it('opens on the tab it is asked to', () => {
    renderLoadoutTabs({
      hotbarAbilities, inventoryItems, initialTab: 'stats', onSelectCommand: vi.fn(), section: 'character',
      statsPanel: <p>The hero's attributes</p>, statusPanel: <p>How the hero stands</p>,
    });

    expect(screen.getByRole('tab', { name: 'Stats' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel')).toHaveTextContent("The hero's attributes");
    fireEvent.click(screen.getByRole('tab', { name: 'Status' }));
    expect(screen.getByRole('tabpanel')).toHaveTextContent('How the hero stands');
  });
});
