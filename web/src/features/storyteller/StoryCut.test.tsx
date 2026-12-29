/** Continuing the story from a line: what goes is said first, and it is kept as a version or a branch. */
import { fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { storyImportMarkerKey } from './storyImport';
import { move, now, page, project, renderStoryteller, storyServer } from '../../test/storytellerServer';

beforeEach(() => {
  window.localStorage.setItem(storyImportMarkerKey, now);
});

afterEach(() => {
  window.localStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** Selects some of a line's text, as a drag would, and lets go of the mouse over it. */
function selectIn(line: HTMLElement) {
  const range = document.createRange();
  range.setStart(line.firstChild as Node, 1);
  range.setEnd(line.firstChild as Node, 4);
  window.getSelection()?.removeAllRanges();
  window.getSelection()?.addRange(range);
  fireEvent.mouseUp(line);
}

/** The body of the newest cut the page asked for. */
function lastCut(server: ReturnType<typeof storyServer>): { url: string; body: Record<string, unknown> } | undefined {
  const call = server.calls('POST', /\/pages\/[^/]+\/cut$/).at(-1);
  return call ? { url: String(call[0]), body: JSON.parse(String(call[1]?.body)) as Record<string, unknown> } : undefined;
}

describe('Continuing the story from a line', () => {
  it('in writing mode, says what goes, keeps the story as a version, and ends the manuscript at the line', async () => {
    const server = storyServer({
      projects: [project('project-1', {
        pages: [page('p1', 'The orchard rang.\n\nEach branch remembered a name.\n\nMira listened.'),
          page('p2', 'Night came to the orchard.', { position: 2, parent: 'p1' })],
      })],
    });
    renderStoryteller();
    const manuscript = await screen.findByRole('region', { name: 'Story manuscript' });
    selectIn(await within(manuscript).findByText('Each branch remembered a name.'));
    const toolbar = await screen.findByRole('toolbar', { name: 'Selection' });

    fireEvent.click(within(toolbar).getByRole('button', { name: 'Continue from here' }));
    const asking = within(toolbar).getByRole('group', { name: 'Continue from this line' });
    expect(asking).toHaveTextContent('Sets aside the rest of page 1 (1 line) and page 2. The story as it is now is saved as a version first.');
    // Keeping everything asks nothing of the server.
    fireEvent.click(within(asking).getByRole('button', { name: 'Keep everything' }));
    expect(lastCut(server)).toBeUndefined();

    fireEvent.click(within(toolbar).getByRole('button', { name: 'Continue from here' }));
    fireEvent.click(within(toolbar).getByRole('button', { name: 'Set aside and continue' }));
    expect(await screen.findByText('Continuing from that line. The whole story as it was is kept as version 1.')).toBeInTheDocument();
    expect(lastCut(server)).toMatchObject({ body: { block: 1, text: 'Each branch remembered a name.' } });
    expect(lastCut(server)?.url).toContain('/pages/p1/cut');
    expect(within(manuscript).queryByText('Mira listened.')).not.toBeInTheDocument();
    expect(within(manuscript).queryByText('Night came to the orchard.')).not.toBeInTheDocument();
    expect(within(manuscript).getByText('Each branch remembered a name.')).toBeInTheDocument();
    expect(screen.queryByRole('toolbar', { name: 'Selection' })).not.toBeInTheDocument();
  });

  it('in an interactive run, keeps what came after as a branch, and says when nothing comes after the line', async () => {
    storyServer({
      projects: [project('project-1', {
        mode: 'interactive',
        pages: [page('p1', 'The ford ran high.'), page('p2', 'Tobin laughed.\n\nThe rain came.', { parent: 'p1' })],
        moves: [move('m1', 'p2', 'I wait.')],
      })],
    });
    renderStoryteller();
    const reader = await screen.findByRole('region', { name: 'Interactive story mode' });
    selectIn(await within(reader).findByText('Tobin laughed.'));
    const toolbar = await within(reader).findByRole('toolbar', { name: 'Selection' });
    expect(within(toolbar).getByText('Selected on page 2')).toBeInTheDocument();
    fireEvent.click(within(toolbar).getByRole('button', { name: 'Continue from here' }));
    expect(within(toolbar).getByRole('group', { name: 'Continue from this line' })).toHaveTextContent(
      'Sets aside the rest of page 2 (1 line). It stays under Other branches, where you can open it again.');
    fireEvent.click(within(toolbar).getByRole('button', { name: 'Set aside and continue' }));

    expect(await screen.findByText('Continuing from that line. What came after is kept under Other branches.')).toBeInTheDocument();
    expect(within(reader).queryByText('The rain came.')).not.toBeInTheDocument();
    // The move that led to the page leads to its copy, and the page as it was is a branch.
    expect(within(reader).getByRole('article', { name: 'Page 2' })).toHaveTextContent('I wait.');
    expect(screen.getByRole('region', { name: 'Other branches' })).toHaveTextContent('After page 1: I wait.');

    // The line is now the run's last: there is nothing after it to set aside.
    selectIn(within(reader).getByText('Tobin laughed.'));
    const again = await within(reader).findByRole('toolbar', { name: 'Selection' });
    expect(within(again).getByRole('button', { name: 'Continue from here' })).toBeDisabled();
  });
});
