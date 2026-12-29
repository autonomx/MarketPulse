/** The story's own record of its cast and world (ST-8): what each page changed, "now" lines, discovered facts. */
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { storyImportMarkerKey } from './storyImport';
import { change, character, now, page, project, renderStoryteller, storyServer } from '../../test/storytellerServer';

beforeEach(() => {
  window.localStorage.setItem(storyImportMarkerKey, now);
});

afterEach(() => {
  window.localStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function evolving() {
  return project('project-1', {
    mode: 'interactive',
    characters: [character('mara', 'Mara'), character('tobin', 'Tobin')],
    pages: [
      page('p1', 'The ford ran high.', { changes: [change('character', 'mara', 'At the ford.'), change('world', 'the-ford-inn', 'Open.', 'The Ford Inn')] }),
      page('p2', 'Night fell.', { parent: 'p1' }),
    ],
    state: {
      characters: [{ id: 'mara', now: 'At the ford.', page_id: 'p1', pinned: false }],
      facts: [{ id: 'the-ford-inn', title: 'The Ford Inn', text: 'Open.', page_id: 'p1', pinned: false }],
    },
  });
}

/** The newest correction the page sent. */
function lastEdit(server: ReturnType<typeof storyServer>): Record<string, unknown> | undefined {
  const call = server.calls('POST', /\/state$/).at(-1);
  return call ? JSON.parse(String(call[1]?.body)) as Record<string, unknown> : undefined;
}

describe('The story keeps a record of its cast and world', () => {
  it('lists what a page changed under it', async () => {
    storyServer({ projects: [evolving()] });
    renderStoryteller();
    const changed = await screen.findByRole('list', { name: 'What changed on page 1' });
    expect(within(changed).getByText('Mara').closest('li')).toHaveTextContent('Mara At the ford.');
    expect(within(changed).getByText('The Ford Inn').closest('li')).toHaveTextContent('The Ford Inn Open.');
    expect(screen.queryByRole('list', { name: 'What changed on page 2' })).not.toBeInTheDocument();
  });

  it("says so under the page when the story reveals a character's name", async () => {
    storyServer({ projects: [project('project-1', {
      mode: 'interactive',
      characters: [character('woman', 'Vera', { aliases: ['Woman in the Charcoal Coat'] })],
      pages: [page('p1', 'She told him her name.', { changes: [change('character', 'woman', 'In the alley.', '', 'Vera')] })],
    })] });
    renderStoryteller();
    const changed = await screen.findByRole('list', { name: 'What changed on page 1' });
    expect(within(changed).getByText('Vera').closest('li')).toHaveTextContent('Vera Revealed as Vera. In the alley.');
  });

  it("shows where a character stands now, and the writer's correction is sent and shown", async () => {
    const server = storyServer({ projects: [evolving()] });
    renderStoryteller();
    await screen.findByText('Night fell.');
    fireEvent.click(screen.getByRole('tab', { name: 'Characters' }));
    const cast = screen.getByRole('region', { name: 'Characters' });
    expect(within(cast).getByText('At the ford.').closest('.storyteller-state-now')).toHaveTextContent(/^Now\s*p\. 1.*At the ford\.$/);

    fireEvent.click(within(cast).getByRole('button', { name: 'Edit where Mara stands' }));
    fireEvent.change(within(cast).getByLabelText('Where Mara stands now'), { target: { value: 'Hiding in the mill.' } });
    fireEvent.click(within(cast).getByRole('button', { name: 'Save where Mara stands' }));
    await waitFor(() => expect(lastEdit(server)).toEqual({ kind: 'character', id: 'mara', text: 'Hiding in the mill.' }));
    expect((await within(cast).findByText('Hiding in the mill.')).closest('.storyteller-state-now')).toHaveTextContent('p. 2');
    // A character the story has no line for yet can be given one.
    fireEvent.click(within(cast).getByRole('button', { name: 'Set where Tobin stands' }));
    expect(within(cast).getByLabelText('Where Tobin stands now')).toHaveValue('');
  });

  it('pins and removes a fact the story discovered', async () => {
    const server = storyServer({ projects: [evolving()] });
    renderStoryteller();
    await screen.findByText('Night fell.');
    fireEvent.click(screen.getByRole('tab', { name: 'World' }));
    const discovered = screen.getByRole('region', { name: 'Discovered in the story' });
    expect(within(discovered).getByText('The Ford Inn')).toBeInTheDocument();

    fireEvent.click(within(discovered).getByRole('button', { name: 'Pin The Ford Inn' }));
    await waitFor(() => expect(lastEdit(server)).toEqual({ kind: 'world', id: 'the-ford-inn', pinned: true }));
    await waitFor(() => expect(within(discovered).getByRole('button', { name: 'Pin The Ford Inn' })).toHaveAttribute('aria-pressed', 'true'));

    fireEvent.click(within(discovered).getByRole('button', { name: 'Remove The Ford Inn' }));
    await waitFor(() => expect(lastEdit(server)).toEqual({ kind: 'world', id: 'the-ford-inn', removed: true }));
    expect(await within(discovered).findByText('Places, things and facts the story establishes as you play appear here.')).toBeInTheDocument();
  });
});
