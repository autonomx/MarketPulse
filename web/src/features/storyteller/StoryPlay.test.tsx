/** Playing a character in an interactive story (ST-7): reply length, stepping in, line/action/note, "narrate on". */
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { storyImportMarkerKey } from './storyImport';
import { character, move, now, page, project, renderStoryteller, storyServer } from '../../test/storytellerServer';

beforeEach(() => {
  window.localStorage.setItem(storyImportMarkerKey, now);
});

afterEach(() => {
  window.localStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const cast = [character('c-mara', 'Mara'), character('c-tobin', 'Tobin'), character('c-ghost', 'Ghost')];

function interactive(overrides: Parameters<typeof project>[1] = {}) {
  return project('project-1', { mode: 'interactive', characters: cast, pages: [page('p1', 'The ford ran high and brown.')], ...overrides });
}

/** The input of the newest story job the page queued. */
function lastJob(server: ReturnType<typeof storyServer>): Record<string, unknown> | undefined {
  const call = server.calls('POST', /^\/api\/jobs$/).at(-1);
  return call ? (JSON.parse(String(call[1]?.body)) as { input_payload: Record<string, unknown> }).input_payload : undefined;
}

const controls = () => screen.getByRole('complementary', { name: 'Interactive story mode controls' });
/** The story's own column, not the controls beside it. */
const reader = () => screen.getByRole('region', { name: 'Interactive story mode' }).querySelector<HTMLElement>('.story-mode-reader')!;

describe('Playing a character in an interactive story', () => {
  it('says a line as a character, sends a note to the narrator, and narrates on', async () => {
    const server = storyServer({ projects: [interactive()] });
    renderStoryteller();
    await screen.findByText('The ford ran high and brown.');

    fireEvent.change(within(controls()).getByLabelText('Reply length'), { target: { value: 'line' } });
    // Every character of the story can be played, those the story brought in too.
    const stepIn = within(controls()).getByLabelText('Step in as');
    expect(within(stepIn).getByRole('option', { name: 'Ghost' })).toBeInTheDocument();
    fireEvent.change(stepIn, { target: { value: 'c-mara' } });
    expect(within(controls()).getByText('Mara', { selector: 'strong' })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Interactive story mode response'), { target: { value: "I won't cross." } });
    fireEvent.click(within(controls()).getByRole('button', { name: 'Say it as Mara' }));

    const said = await within(reader()).findByRole('region', { name: 'Conversation, page 2' });
    expect(within(said).getByText('“I won\'t cross.”')).toBeInTheDocument();
    // The line is the page's own first line, so the move is not shown again above it.
    expect(within(said).queryByText('Your move')).not.toBeInTheDocument();
    expect(lastJob(server)).toMatchObject({
      interaction_mode: 'story', user_response: "I won't cross.", move_kind: 'say', as_character_id: 'c-mara', reply_length: 'line',
    });

    fireEvent.click(within(controls()).getByRole('button', { name: 'Direct' }));
    fireEvent.change(screen.getByLabelText('Interactive story mode response'), { target: { value: 'Tobin loses his temper.' } });
    fireEvent.click(within(controls()).getByRole('button', { name: 'Send the note' }));

    const notes = await within(controls()).findByRole('region', { name: "Director's notes" });
    expect(within(notes).getByText('Tobin loses his temper.')).toBeInTheDocument();
    expect(lastJob(server)).toMatchObject({ move_kind: 'direct', as_character_id: 'c-mara', reply_length: 'line' });
    // The note stays beside the story, never in it; the two in-character pages read as one conversation.
    expect(within(reader()).queryByText('Tobin loses his temper.')).not.toBeInTheDocument();
    const conversation = within(reader()).getByRole('region', { name: 'Conversation, pages 2 to 3' });
    expect(within(conversation).getAllByRole('article')).toHaveLength(2);

    fireEvent.click(within(controls()).getByRole('button', { name: 'Narrate on' }));
    const narrated = await within(reader()).findByRole('article', { name: 'Page 4' });
    expect(within(narrated).getByText('Narrated on')).toBeInTheDocument();
    expect(narrated.closest('.story-mode-conversation')).toBeNull();
    expect(lastJob(server)).toMatchObject({
      move_kind: 'narrate', user_response: null, chosen_suggestion: null, as_character_id: 'c-mara', reply_length: 'scene',
    });
    const pagesOfRun = within(screen.getByRole('navigation', { name: 'Pages of this run' }));
    expect(pagesOfRun.getByRole('button', { name: '4. Narrate on' })).toBeInTheDocument();
    // A note is listed as a note, not as something said in the story.
    expect(pagesOfRun.getByRole('button', { name: '3. Note: Tobin loses his temper.' })).toBeInTheDocument();
    // The reply length is kept for the next visit.
    expect(window.localStorage.getItem('omnix:story:reply-length')).toBe('line');
  });

  it('sends a suggested line in quotation marks as said and any other suggestion as done', async () => {
    const server = storyServer({
      projects: [interactive({ pages: [page('p1', 'The ford ran high.', { moves: ['“Why now?”', 'Step back from the bank'] })] })],
    });
    renderStoryteller();
    await screen.findByText('The ford ran high.');
    fireEvent.change(within(controls()).getByLabelText('Step in as'), { target: { value: 'c-tobin' } });
    expect(within(controls()).getByText('Suggested lines')).toBeInTheDocument();

    fireEvent.click(within(controls()).getByRole('button', { name: '“Why now?”' }));
    await waitFor(() => expect(lastJob(server)).toMatchObject({
      move_kind: 'say', as_character_id: 'c-tobin', user_response: '“Why now?”', chosen_suggestion: '“Why now?”', reply_length: 'auto',
    }));
  });

  it('shows an action with the name of the character who did it', async () => {
    const server = storyServer({ projects: [interactive()] });
    renderStoryteller();
    await screen.findByText('The ford ran high and brown.');
    fireEvent.change(within(controls()).getByLabelText('Step in as'), { target: { value: 'c-tobin' } });
    fireEvent.click(within(controls()).getByRole('button', { name: 'Do' }));
    fireEvent.change(screen.getByLabelText('Interactive story mode response'), { target: { value: 'I wade in.' } });
    fireEvent.click(within(controls()).getByRole('button', { name: 'Do it as Tobin' }));

    const done = await within(reader()).findByRole('article', { name: 'Page 2' });
    expect(within(done).getByText('Tobin')).toBeInTheDocument();
    expect(within(done).getByText('I wade in.')).toBeInTheDocument();
    expect(lastJob(server)).toMatchObject({ move_kind: 'do', as_character_id: 'c-tobin' });
  });

  it('shows a short action above its page and folds a long one, which the page tells as the story', async () => {
    const long = `I set the lamp down on the stones, ${'watching the water climb the far bank, '.repeat(4)}and ask Tobin why he came.`;
    storyServer({
      projects: [interactive({
        pages: [page('p1', 'The ford ran high.'), page('p2', 'Tobin shrugged.', { parent: 'p1' }),
          page('p3', 'Mara set the lamp down. Tobin looked away.', { parent: 'p2' })],
        moves: [move('m1', 'p2', 'I look away.', { kind: 'do', characterId: 'c-mara' }),
          move('m2', 'p3', long, { kind: 'do', characterId: 'c-mara' })],
      })],
    });
    renderStoryteller();
    await screen.findByText('Tobin shrugged.');
    const short = within(reader()).getByRole('article', { name: 'Page 2' });
    expect(within(short).getByText('I look away.')).toBeInTheDocument();
    const folded = within(reader()).getByRole('article', { name: 'Page 3' }).querySelector<HTMLElement>('details.story-mode-move')!;
    expect(folded).not.toHaveAttribute('open');
    expect(folded.querySelector('summary')).toHaveTextContent(/^Mara I set the lamp down on the stones, .*…$/);
    expect(folded.querySelector('summary')!.textContent!.length).toBeLessThan(long.length);
    expect(within(folded).getByText(long)).toBeInTheDocument();
  });

  it('plays on as the character of the newest move made in character, until the player steps out', async () => {
    const server = storyServer({
      projects: [interactive({
        pages: [page('p1', 'The ford ran high.'), page('p2', 'Tobin shrugged.', { parent: 'p1' })],
        moves: [move('m1', 'p2', 'I look away.', { kind: 'do', characterId: 'c-mara' })],
      })],
    });
    renderStoryteller();
    await screen.findByText('Tobin shrugged.');
    expect(within(controls()).getByLabelText('Step in as')).toHaveValue('c-mara');

    fireEvent.click(within(controls()).getByRole('button', { name: 'Step out' }));
    expect(within(controls()).getByLabelText('Step in as')).toHaveValue('');
    expect(window.localStorage.getItem('omnix:story:playing-as:project-1')).toBe('');
    fireEvent.change(screen.getByLabelText('Interactive story mode response'), { target: { value: 'The river rises.' } });
    fireEvent.click(within(controls()).getByRole('button', { name: 'Continue with my response' }));
    await waitFor(() => expect(lastJob(server)).toMatchObject({
      user_response: 'The river rises.', move_kind: null, as_character_id: null, reply_length: 'auto',
    }));
  });

  it('does not step back in when the newest move was made as the player', async () => {
    storyServer({
      projects: [interactive({
        pages: [page('p1', 'The ford ran high.'), page('p2', 'Tobin shrugged.', { parent: 'p1' }),
          page('p3', 'The river rose.', { parent: 'p2' })],
        moves: [move('m1', 'p2', 'I look away.', { kind: 'do', characterId: 'c-mara' }), move('m2', 'p3', 'Rain comes.')],
      })],
    });
    renderStoryteller();
    await screen.findByText('The river rose.');
    expect(within(controls()).getByLabelText('Step in as')).toHaveValue('');
    expect(within(controls()).getByRole('button', { name: 'Continue with my response' })).toBeInTheDocument();
  });
});

describe('Chapters in the interactive reader', () => {
  it('has a tab for each chapter of the run, a heading where each starts, and follows the scroll', async () => {
    storyServer({
      projects: [interactive({
        pages: [page('p1', 'The ford ran high.'), page('p2', 'They crossed at dawn.', { parent: 'p1', chapter: 2, title: 'The Far Bank' }),
          page('p3', 'Tobin lit a fire.', { parent: 'p2', chapter: 2 })],
      })],
    });
    renderStoryteller();
    await screen.findByText('Tobin lit a fire.');
    const tabs = within(reader()).getByRole('navigation', { name: 'Chapters' });
    const tab = (name: string) => within(tabs).getByRole('button', { name });
    expect(within(tabs).getAllByRole('button').map((button) => button.textContent)).toEqual(['Chapter 1', 'Chapter 2']);
    // The reader opens at the newest page, so its chapter is the one shown.
    expect(tab('Chapter 2')).toHaveAttribute('aria-current', 'true');
    expect(within(reader()).getByText('2 of 3 pages')).toBeInTheDocument();
    expect(within(reader()).getByRole('heading', { name: 'Chapter 1' })).toBeInTheDocument();
    expect(within(reader()).getByRole('heading', { name: 'Chapter 2: The Far Bank' })).toBeInTheDocument();

    const scrollTo = vi.fn();
    reader().scrollTo = scrollTo;
    fireEvent.click(tab('Chapter 1'));
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 0, behavior: 'smooth' });
    expect(tab('Chapter 1')).toHaveAttribute('aria-current', 'true');
    expect(within(reader()).getByText('1 of 3 pages')).toBeInTheDocument();

    // Scrolling past the start of chapter 2 shows chapter 2 again.
    Object.defineProperty(within(reader()).getByRole('article', { name: 'Page 2' }), 'offsetTop', { configurable: true, value: 600 });
    reader().scrollTop = 700;
    fireEvent.scroll(reader());
    expect(tab('Chapter 2')).toHaveAttribute('aria-current', 'true');
    reader().scrollTop = 100;
    fireEvent.scroll(reader());
    expect(tab('Chapter 1')).toHaveAttribute('aria-current', 'true');
  });

  it('has no tabs or chapter headings for a run of one chapter', async () => {
    storyServer({ projects: [interactive()] });
    renderStoryteller();
    await screen.findByText('The ford ran high and brown.');
    expect(within(reader()).queryByRole('navigation', { name: 'Chapters' })).not.toBeInTheDocument();
    expect(within(reader()).queryByRole('heading', { level: 3 })).not.toBeInTheDocument();
    expect(within(reader()).getByText('1 page')).toBeInTheDocument();
  });
});
