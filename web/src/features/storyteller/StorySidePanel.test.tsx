import { fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { StoryLibrary } from './StoryLibrary';
import { type StorySideTab, StorySidePanel } from './StorySidePanel';
import type { StoryLibrarySection } from './storyModel';

function Panel() {
  const [active, setActive] = useState<StorySideTab>('write');
  return (
    <StorySidePanel
      active={active}
      onChange={setActive}
      panels={{ write: <p>Outline here</p>, characters: <p>Cast here</p>, world: <p>Notes here</p>, audio: <p>Voices here</p> }}
    />
  );
}

afterEach(() => window.localStorage.clear());

describe('StorySidePanel', () => {
  it('folds into a rail of its tabs, opens again on the tab chosen there, and remembers being folded', () => {
    const { unmount } = render(<Panel />);
    expect(screen.getByText('Outline here')).toBeVisible();

    fireEvent.click(screen.getByRole('button', { name: 'Hide the story panel' }));
    expect(screen.getByText('Outline here')).not.toBeVisible();
    expect(screen.getByRole('button', { name: 'Show the story panel' })).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByRole('tab', { name: 'Audio' })).toBeInTheDocument();

    unmount();
    render(<Panel />);
    expect(screen.getByText('Outline here')).not.toBeVisible();

    fireEvent.click(screen.getByRole('tab', { name: 'Audio' }));
    expect(screen.getByText('Voices here')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Hide the story panel' })).toHaveAttribute('aria-expanded', 'true');
  });

  it('opens from the rail on an arrow key too, and names the panels its fold button shows and hides', () => {
    render(<Panel />);
    const foldButton = screen.getByRole('button', { name: 'Hide the story panel' });
    const panelIds = screen.getAllByRole('tabpanel', { hidden: true }).map((panel) => panel.id);
    expect(foldButton.getAttribute('aria-controls')?.split(' ')).toEqual(panelIds);
    expect(screen.getByRole('region', { name: 'Story side panel' })).toBeInTheDocument();

    fireEvent.click(foldButton);
    fireEvent.keyDown(screen.getByRole('tab', { name: 'Write' }), { key: 'ArrowDown' });
    expect(screen.getByRole('tab', { name: 'Characters' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: 'Characters' })).toHaveFocus();
    expect(screen.getByText('Cast here')).toBeVisible();
  });
});

function Library({ onNewDraft = () => undefined }: { onNewDraft?: () => void }) {
  const [section, setSection] = useState<StoryLibrarySection>('stories');
  return (
    <StoryLibrary
      activeId={null}
      activeSection={section}
      entries={[{ id: 'p1', title: 'Foresight', subtitle: '2,844 words • story', mode: 'writing' }]}
      libraryView={{ open: false, show: () => undefined }}
      onNewDraft={onNewDraft}
      onPurge={() => undefined}
      onRestore={() => undefined}
      onSectionChange={setSection}
      onSelect={() => undefined}
      onShowTrash={() => setSection('trash')}
      trashEntries={[]}
    />
  );
}

describe('StoryLibrary', () => {
  it('folds into a rail of its sections, opens again on the section chosen there, and remembers being folded', () => {
    const onNewDraft = vi.fn();
    const { unmount } = render(<Library onNewDraft={onNewDraft} />);
    const library = () => screen.getByRole('complementary', { name: 'Story library' });
    expect(within(library()).getAllByText('Foresight')).not.toHaveLength(0);

    fireEvent.click(screen.getByRole('button', { name: 'Hide the story library' }));
    expect(within(library()).queryByText('Foresight')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Show the story library' })).toHaveAttribute('aria-expanded', 'false');
    // A new draft can still be started from the rail.
    fireEvent.click(within(library()).getByRole('button', { name: 'New story draft' }));
    expect(onNewDraft).toHaveBeenCalledOnce();

    unmount();
    render(<Library />);
    expect(screen.getByRole('button', { name: 'Show the story library' })).toBeInTheDocument();

    fireEvent.click(within(library()).getByRole('button', { name: 'Trash' }));
    expect(screen.getByRole('button', { name: 'Hide the story library' })).toHaveAttribute('aria-expanded', 'true');
    expect(within(library()).getByRole('region', { name: 'Trash library pane' })).toBeInTheDocument();
  });
});
