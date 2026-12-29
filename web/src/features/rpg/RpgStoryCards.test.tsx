import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RpgStoryCards, buildStoryCards } from './RpgStoryCards';

const SESSION = {
  stories: [
    {
      id: 'side-1', main: false, status: 'stalled', title: 'The Captain\'s Badge', record: [], choices: ['retry', 'let_go'],
    },
    {
      id: 'main-1', main: true, status: 'running', title: 'The Meridian Tithe', link: 'The carts go north.',
      premise: 'Carts vanish on the north road.', title_history: ['Carts to Nowhere'],
      force: { name: 'The Glass Synod', word: 'Stirring' },
      record: [
        { kind: 'act', title: 'The Missing Carter', ending: { title: 'Found out', told: 'Liora knows where the carts went.' } },
        { kind: 'move', rumour: 'A seller on the north road shuts his stall.' },
        { kind: 'person', name: 'Pell', line: 'Pell speaks for the carters now.' },
        { kind: 'unknown' },
      ],
      choices: ['begin', 'something-else'], offer: 'The carters of the March have not stopped refusing.',
    },
    { main: true, title: 'No id' },
    { id: 'side-2', main: false, status: 'waiting', waiting: true, title: '', record: [], choices: ['retry', 'let_go'] },
  ],
};

function serve(status = 200) {
  const posts: unknown[] = [];
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const isRequest = typeof input === 'object' && 'method' in input;
    const text = isRequest ? await (input as Request).clone().text() : String(init?.body ?? '');
    posts.push(JSON.parse(text));
    return new Response(JSON.stringify({}), { status });
  }));
  return posts;
}

describe('RpgStoryCards', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('reads the player view\'s stories: known choices only, the record as the hero saw it', () => {
    const cards = buildStoryCards(SESSION);
    expect(cards.map((card) => card.id)).toEqual(['side-1', 'main-1', 'side-2']);
    expect(cards[2]).toMatchObject({ title: 'A story waits on the Game Master', waiting: true, choices: ['retry', 'let_go'] });
    const main = cards[1];
    expect(main.choices).toEqual(['begin']);
    expect(main.offer).toBe('The carters of the March have not stopped refusing.');
    expect(main.record).toEqual([
      { kind: 'act', title: 'The Missing Carter', told: 'Liora knows where the carts went.' },
      { kind: 'move', told: 'A seller on the north road shuts his stall.' },
      { kind: 'person', title: 'Pell', told: 'Pell speaks for the carters now.' },
    ]);
    expect(buildStoryCards(undefined)).toEqual([]);
  });

  it('shows each card and takes a choice as a turn naming the thread', async () => {
    const posts = serve();
    const changed = vi.fn();
    render(<RpgStoryCards cards={buildStoryCards(SESSION).filter((card) => !card.waiting)} onChanged={changed} sessionId="campaign:test" />);

    expect(screen.getByRole('article', { name: 'The Meridian Tithe' })).toHaveTextContent('Main story');
    expect(screen.getByText('The Glass Synod: Stirring')).toBeInTheDocument();
    expect(screen.getByText('Once known as Carts to Nowhere')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Let it go' }));
    await waitFor(() => expect(changed).toHaveBeenCalled());
    expect(posts).toEqual([{ command: 'Let that story go.', story: { thread_id: 'side-1', choice: 'let_go' } }]);
  });

  it('says so when the choice is refused, and shows nothing without a revealed story', async () => {
    serve(409);
    render(<RpgStoryCards cards={buildStoryCards(SESSION).filter((card) => !card.waiting)} sessionId="campaign:test" />);
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('That story offers no such choice now.');
    const { container } = render(<RpgStoryCards cards={[]} sessionId="campaign:test" />);
    expect(container).toBeEmptyDOMElement();
  });
});
