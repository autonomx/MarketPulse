import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RpgWorldMainStory } from './RpgWorldMainStory';

const PAGE = (main_story: unknown = null, problem = '') => ({
  ok: true, world_id: 'world:test', published: true, main_story, problem,
  choices: {
    forces: [{ id: 'faction:glass-synod', name: 'The Glass Synod', kind: 'group' }],
    quests: [{ id: 'quest:first-night', title: 'First Night' }],
    facts: [{ id: 'gate_fate' }],
  },
});

function serve(put: { status: number; body: unknown } = { status: 200, body: PAGE() }) {
  const sent: Array<{ method: string; body: unknown }> = [];
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const isRequest = typeof input === 'object' && 'method' in input;
    const method = (isRequest ? (input as Request).method : init?.method) ?? 'GET';
    if (method === 'PUT') {
      const text = isRequest ? await (input as Request).clone().text() : String(init?.body ?? '');
      sent.push({ method, body: JSON.parse(text) });
      return new Response(JSON.stringify(put.body), { status: put.status });
    }
    return new Response(JSON.stringify(PAGE()), { status: 200 });
  }));
  return sent;
}

function renderForm() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><RpgWorldMainStory worldId="world:test" /></QueryClientProvider>);
}

describe('RpgWorldMainStory', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('saves the main story the author wrote, naming the world\'s own force, opening and epic facts', async () => {
    const sent = serve();
    renderForm();
    fireEvent.change(await screen.findByLabelText('Title'), { target: { value: 'The Meridian Tithe' } });
    fireEvent.change(screen.getByLabelText('Premise'), { target: { value: 'The Gate is waking.' } });
    fireEvent.change(screen.getByLabelText('Question'), { target: { value: 'Who decides?' } });
    fireEvent.change(screen.getByLabelText('The force behind it'), { target: { value: 'faction:glass-synod' } });
    fireEvent.change(screen.getByLabelText('What it hides (its hidden aims)'), { target: { value: 'Open the Gate for the Archon alone' } });
    fireEvent.click(screen.getByLabelText('First Night'));
    fireEvent.click(screen.getByLabelText('gate_fate'));
    fireEvent.click(screen.getByRole('button', { name: 'Save the main story' }));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0].body).toEqual({
      title: 'The Meridian Tithe', premise: 'The Gate is waking.', question: 'Who decides?',
      force: { id: 'faction:glass-synod', aims: '', hidden_aims: 'Open the Gate for the Archon alone' },
      opening: ['quest:first-night'], epic_facts: ['gate_fate'], tone: '',
    });
    expect(await screen.findByRole('status')).toHaveTextContent('Campaigns started from now on');
  });

  it('says why a main story was refused', async () => {
    serve({ status: 409, body: { detail: { ok: false, error: 'main_story_refused:an opening quest is none of the world\'s quests' } } });
    renderForm();
    fireEvent.change(await screen.findByLabelText('Title'), { target: { value: 'T' } });
    fireEvent.change(screen.getByLabelText('Premise'), { target: { value: 'P' } });
    fireEvent.change(screen.getByLabelText('Question'), { target: { value: 'Q' } });
    fireEvent.change(screen.getByLabelText('The force behind it'), { target: { value: 'faction:glass-synod' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save the main story' }));
    expect(await screen.findByRole('status')).toHaveTextContent("an opening quest is none of the world's quests");
  });

  it('says so when the main story cannot be read', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ detail: 'boom' }), { status: 500 })));
    renderForm();
    expect(await screen.findByRole('alert')).toHaveTextContent('The main story could not be read.');
  });

  it('says so when removing the main story fails', async () => {
    const saved = { title: 'T', premise: 'P', question: 'Q', force: { id: 'faction:glass-synod' }, opening: [], epic_facts: [] };
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const isRequest = typeof input === 'object' && 'method' in input;
      const method = (isRequest ? (input as Request).method : init?.method) ?? 'GET';
      if (method === 'DELETE') return new Response(JSON.stringify({ detail: 'boom' }), { status: 500 });
      return new Response(JSON.stringify(PAGE(saved)), { status: 200 });
    }));
    renderForm();
    fireEvent.click(await screen.findByRole('button', { name: 'Remove it' }));
    expect(await screen.findByRole('status')).toHaveTextContent('The main story could not be removed.');
  });

  it('fills the form with a story drafted from the lore, unsaved, for the author to accept or edit', async () => {
    const proposal = { title: 'The Waking Gate', premise: 'The Gate stirs.', question: 'Who holds it?',
      force: { id: 'faction:glass-synod', aims: 'Hold the Gate', hidden_aims: '' }, opening: ['quest:first-night'], epic_facts: [] };
    const methods: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const isRequest = typeof input === 'object' && 'method' in input;
      const method = (isRequest ? (input as Request).method : init?.method) ?? 'GET';
      methods.push(method);
      return new Response(JSON.stringify(method === 'POST' ? { ...PAGE(), proposal, refused: '' } : PAGE()), { status: 200 });
    }));
    renderForm();
    fireEvent.click(await screen.findByRole('button', { name: 'Draft it from the lore' }));
    expect(await screen.findByRole('status')).toHaveTextContent('A draft from the world\'s lore');
    expect(screen.getByLabelText('Title')).toHaveValue('The Waking Gate');
    expect(screen.getByLabelText('The force behind it')).toHaveValue('faction:glass-synod');
    expect(screen.getByLabelText('First Night')).toBeChecked();
    expect(methods).not.toContain('PUT'); // the author saves it, or not
  });

  it('says why no drafted story fit the world', async () => {
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const isRequest = typeof input === 'object' && 'method' in input;
      const method = (isRequest ? (input as Request).method : init?.method) ?? 'GET';
      return new Response(JSON.stringify(method === 'POST' ? { ...PAGE(), proposal: null, refused: 'the force is none of the world\'s' } : PAGE()), { status: 200 });
    }));
    renderForm();
    fireEvent.click(await screen.findByRole('button', { name: 'Draft it from the lore' }));
    expect(await screen.findByRole('status')).toHaveTextContent("No draft fit the world: the force is none of the world's");
    expect(screen.getByLabelText('Title')).toHaveValue('');
  });

  it('lets at most ten opening quests be picked', async () => {
    const quests = Array.from({ length: 11 }, (_, index) => ({ id: `quest:q${index}`, title: `Quest ${index}` }));
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ ...PAGE(), choices: { ...PAGE().choices, quests } }), { status: 200 })));
    renderForm();
    await screen.findByLabelText('Quest 0');
    for (let index = 0; index < 10; index += 1) fireEvent.click(screen.getByLabelText(`Quest ${index}`));
    expect(screen.getByLabelText('Quest 10')).toBeDisabled();
    expect(screen.getByLabelText('Quest 9')).not.toBeDisabled();
  });
});
