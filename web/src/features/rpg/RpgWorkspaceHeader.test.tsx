import { fireEvent, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { OmnixModuleDefinition } from '../../app/modules';
import { RpgWorkspaceHeader } from './RpgWorkspaceHeader';
import { previewSessionSummary } from '../../test/rpgUiFixtures';
import { renderWithProviders, stubGateway } from '../../test/renderWithProviders';

const rpgModule: OmnixModuleDefinition = {
  id: 'rpg',
  label: 'RPG',
  route: '/rpg',
  summary: 'Run deterministic RPG campaigns.',
};

const headerProps = {
  isLiveDataExpanded: false,
  isPlayerRailCollapsed: false,
  module: rpgModule,
  onTitleScreen: () => undefined,
  onToggleLiveData: () => undefined,
  onTogglePlayerRail: () => undefined,
  selectedSessionSummary: previewSessionSummary,
  submitStatus: 'ready',
};

describe('RpgWorkspaceHeader', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('offers the campaign settings under More when a campaign is open, and opens them', () => {
    const onOpenSettings = vi.fn();
    const { unmount } = renderWithProviders(<RpgWorkspaceHeader {...headerProps} onOpenSettings={onOpenSettings} />);
    fireEvent.click(screen.getByRole('button', { name: 'More' }));
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    expect(onOpenSettings).toHaveBeenCalledTimes(1);
    unmount();

    renderWithProviders(<RpgWorkspaceHeader {...headerProps} />);  // no campaign: nothing to set
    fireEvent.click(screen.getByRole('button', { name: 'More' }));
    expect(screen.queryByRole('button', { name: 'Settings' })).not.toBeInTheDocument();
  });

  it('shows the number of the campaign\'s turn, and nothing while it is not known', () => {
    const at = (turnLabel: string) => ({ ...headerProps, selectedSessionSummary: { ...previewSessionSummary, turnLabel } });
    const { unmount } = renderWithProviders(<RpgWorkspaceHeader {...at('Turn 16')} />);
    expect(screen.getByText('Turn 16')).toBeInTheDocument();
    unmount();

    renderWithProviders(<RpgWorkspaceHeader {...at('Turn count pending')} />);
    expect(screen.queryByText(/^Turn/)).not.toBeInTheDocument();
  });

  it('offers Prompts under More only where the prompt inspector is on for this person', () => {
    const onOpenPrompts = vi.fn();
    const { unmount } = renderWithProviders(<RpgWorkspaceHeader {...headerProps} onOpenPrompts={onOpenPrompts} />);
    fireEvent.click(screen.getByRole('button', { name: 'More' }));
    fireEvent.click(screen.getByRole('button', { name: 'Prompts' }));
    expect(onOpenPrompts).toHaveBeenCalledTimes(1);
    unmount();

    renderWithProviders(<RpgWorkspaceHeader {...headerProps} />);
    fireEvent.click(screen.getByRole('button', { name: 'More' }));
    expect(screen.queryByRole('button', { name: 'Prompts' })).not.toBeInTheDocument();
  });

  it('replaces runtime status options with a full world lore view', () => {
    renderWithProviders(<RpgWorkspaceHeader {...headerProps} />);

    expect(screen.queryByLabelText('RPG runtime status')).not.toBeInTheDocument();
    expect(screen.queryByText('Replay-preserving')).not.toBeInTheDocument();
    expect(screen.queryByText('/rpg')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'More' }));
    expect(screen.getByRole('button', { name: 'World Lore' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Hide player rail' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Expand live data' })).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(screen.getByRole('button', { name: 'World Lore' }));

    const loreDialog = screen.getByRole('dialog', { name: previewSessionSummary.title });
    expect(within(loreDialog).getByRole('heading', { name: previewSessionSummary.title })).toBeInTheDocument();

    fireEvent.click(within(loreDialog).getByRole('button', { name: 'Back to Play' }));
    expect(screen.queryByRole('dialog', { name: previewSessionSummary.title })).not.toBeInTheDocument();
  });

  it('shows a world\'s lore without taking the address, which a reload reads', async () => {
    const section = { group: 'workspace', page_kind: 'document', topic_ids: [], dependencies: [], operational_status: 'complete', editorial_status: 'unreviewed', entity_count: 1 };
    const world = { id: 'world:one', title: 'One', description: '', status: 'published', genre: '', tone: '', draft_revision: 1, metadata: {} };
    stubGateway({
      '/api/rpg/world-library': () => ({ ok: true, worlds: [world] }),
      '/api/rpg/worlds/world%3Aone/authoring-manifest': () => ({
        ok: true, world, generation: {}, sections: [{ ...section, id: 'overview', label: 'Overview' }, { ...section, id: 'history', label: 'History' }],
      }),
    });
    renderWithProviders(<RpgWorkspaceHeader {...headerProps} selectedSessionSummary={{ ...previewSessionSummary, worldId: 'world:one' }} />);
    fireEvent.click(screen.getByRole('button', { name: 'More' }));
    fireEvent.click(screen.getByRole('button', { name: 'World Lore' }));
    fireEvent.click((await screen.findAllByRole('button', { name: /History/ }, { timeout: 10_000 }))[0]);
    expect(window.location.search).toBe('');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(window.location.search).toBe('');
  });

  it('leaves for the title screen', () => {
    const onTitleScreen = vi.fn();
    renderWithProviders(<RpgWorkspaceHeader {...headerProps} onTitleScreen={onTitleScreen} />);
    fireEvent.click(screen.getByRole('button', { name: 'Title screen' }));
    expect(onTitleScreen).toHaveBeenCalledTimes(1);
  });
});
