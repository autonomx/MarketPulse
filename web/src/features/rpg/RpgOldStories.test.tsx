import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { RpgNarrativeTabs } from './RpgNarrativeTabs';
import { buildOldStories, buildStoriesToTell, RpgOldStories, RpgStoriesToTell } from './RpgOldStories';
import type { RpgSession } from './rpgUiTypes';

const session = { old_stories: [
  { key: 'story:2', name: 'The bell', place: 'The Mill', pieces: ['A rope, cut.'] },
  { key: 'story:1', name: 'The last miller', place: 'The Mill', pieces: ['A stone.', 'Eleven bowls.'], told: 'He gave it away.', quest: 'Quarry Row' },
  { name: 'has no key' },
] } as unknown as RpgSession;

describe('old stories', () => {
  it('lists what was found by place, then what happened, then what came of it', () => {
    render(<RpgOldStories stories={buildOldStories(session)} />);
    const place = within(screen.getByRole('region', { name: 'The Mill' }));
    expect(place.getAllByRole('article').map((row) => row.textContent)).toEqual([
      'The bellA rope, cut.', 'The last millerA stone.Eleven bowls.He gave it away.In your quests: Quarry Row',
    ]);
  });

  it('are a part of the journal, and an empty one names nothing', () => {
    render(<RpgNarrativeTabs journalDetail={{ title: 'Journal', detail: '', bullets: [], tags: [] }} journalEntries={[]} logEntries={[]} recentEvents={[]} oldStories={buildOldStories(undefined)} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Old stories' }));
    expect(screen.getByRole('tabpanel').textContent).toContain('Nothing yet.');
  });

  it('gives a person who can be told one a button that plays its card', () => {
    const card = { family: 'talk', slots: { topics: ['tell:story:1'] } };
    const tell = buildStoriesToTell([{ name: 'The last miller', command: 'I tell Bran what became of it.', card }, { name: 'no card' }]);
    const play = vi.fn();
    const { rerender } = render(<RpgStoriesToTell onCardAction={play} onSelectCommand={vi.fn()} person={{ id: 'bran', name: 'Bran', tell }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Tell Bran about: The last miller' }));
    expect(play).toHaveBeenCalledWith('I tell Bran what became of it.', card);
    rerender(<RpgStoriesToTell onSelectCommand={vi.fn()} person={{ id: 'bran', name: 'Bran' }} />);
    expect(screen.queryByRole('button')).toBeNull();
  });
});
