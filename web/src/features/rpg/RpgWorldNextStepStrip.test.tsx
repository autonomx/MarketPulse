import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { RpgWorldGenerationRun, RpgWorldSummary } from './api/rpgWorldLibraryClient';
import { RpgWorldNextStepStrip } from './RpgWorldNextStepStrip';
import { createTestQueryClient } from '../../test/renderWithProviders';

const world = {
  id: 'world:hollowmere', title: 'Hollowmere', status: 'draft', source_mode: 'generated', metadata: {},
} as unknown as RpgWorldSummary;
const run = {
  run_id: 'run:one', world_id: world.id, status: 'review', plan: {}, graph: {}, context: {}, settings: {}, error: {},
  progress: { target_topic_ids: ['regions'], total_topics: 1, completed_topics: 1, accepted_topics: 1 },
} as unknown as RpgWorldGenerationRun;
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const extras = (published: boolean, status = 'missing') => ({
  ok: true, world_id: world.id, published, running: status === 'making', items: [{ id: 'maps', label: 'Maps', status, reason: '' }],
});

function show(answer: (url: string, init?: RequestInit) => Response, props: Partial<Parameters<typeof RpgWorldNextStepStrip>[0]> = {}) {
  const requests: Array<{ url: string; method: string; body: string }> = [];
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : undefined;
    const url = request?.url ?? String(input);
    const method = init?.method ?? request?.method ?? 'GET';
    requests.push({ url, method, body: init?.body ? String(init.body) : request ? await request.clone().text() : '' });
    return answer(url, { method });
  }));
  const handlers = { onOpen: vi.fn(), onPlay: vi.fn(), onReview: vi.fn() };
  render(
    <QueryClientProvider client={createTestQueryClient()}>
      <RpgWorldNextStepStrip
        loaded profileShown={false} profileUnsaved={false} run={run} sections={[]} world={world} {...handlers} {...props}
      />
    </QueryClientProvider>,
  );
  return { ...handlers, requests };
}

describe('RpgWorldNextStepStrip', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('publishes a finished world, and marks where it stands', async () => {
    const { requests } = show((url) => json(url.includes('/extras') ? extras(false) : { ok: true, review: { status: 'approved' } }));
    expect(screen.getByRole('listitem', { current: 'step' })).toHaveTextContent('Publish');
    fireEvent.click(await screen.findByRole('button', { name: 'Publish world' }));
    await waitFor(() => expect(requests.some((row) => row.method === 'POST' && row.url.includes('run%3Aone') && row.url.includes('publish'))).toBe(true));
  });

  it('keeps a refusal on the page and opens the entry it names', async () => {
    const { onOpen } = show((url, init) => {
      if (init?.method === 'POST') {
        return json({ detail: { ok: false, error: 'objective_named_claim_integrity_failed:unresolved_objective_named_claim:ent:networks:002:historical_context:Drowned Gallery' } }, 409);
      }
      return json(url.includes('/extras') ? extras(false) : { ok: true, review: { status: 'approved' } });
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Publish world' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Networks 002 mentions “Drowned Gallery”, but nothing');
    fireEvent.click(screen.getByRole('button', { name: 'Open it' }));
    expect(onOpen).toHaveBeenCalledWith('networks', 'ent:networks:002');
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  const refused = () => json({ detail: { ok: false, error: 'objective_named_claim_integrity_failed:unresolved_objective_named_claim:ent:networks:002:historical_context:Drowned Gallery' } }, 409);
  const fixes = (rest: object) => ({ ok: true, run_id: run.run_id, running: false, step: '', found: 0, left: 0, result: null, ...rest });
  const rest = (url: string) => json(url.includes('/extras') ? extras(false) : { ok: true, review: { status: 'approved' } });

  it('fixes what publication refused in one press, and shows each change', async () => {
    let state = fixes({});
    const { onOpen, requests } = show((url, init) => {
      if (url.includes('/fixes')) {
        if (init?.method === 'POST') state = fixes({ running: true, step: 'fixing', found: 4, left: 3 });
        else if (state.running) {
          state = fixes({ result: { status: 'fixed', reason: '', problems: [], finished_at: '2026-12-27', changes: [{
            topic_id: 'networks', entity_id: 'ent:networks:002', name: 'The Vigil Chain', label: 'History', before: 'the disasters', after: 'the Years',
          }] } });
        }
        return json(state);
      }
      return init?.method === 'POST' ? refused() : rest(url);
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Publish world' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Fix it for me' }));
    expect(await screen.findByText('Fixing your world…')).toBeInTheDocument();
    expect(screen.getByText(/3 of 4 problems left/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Publish world' })).not.toBeInTheDocument();

    expect(await screen.findByText(/Look over what was changed/, {}, { timeout: 4000 })).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'What was changed' })).toHaveTextContent('The Vigil Chain · Historythe disasters → the Years');
    fireEvent.click(screen.getByRole('button', { name: 'Open it' }));
    expect(onOpen).toHaveBeenCalledWith('networks', 'ent:networks:002');
    fireEvent.click(screen.getByRole('button', { name: 'Publish world' }));
    await waitFor(() => expect(screen.queryByText(/Look over what was changed/)).not.toBeInTheDocument());
    expect(requests.filter((row) => row.method === 'POST' && row.url.includes('/publish'))).toHaveLength(2);
  });

  it('says what a fix could not settle, and tries again', async () => {
    const { requests } = show((url) => url.includes('/fixes') ? json(fixes({ result: {
      status: 'stuck', reason: 'model_unavailable', changes: [], finished_at: '2026-12-27',
      problems: [{ code: 'x', message: 'It needs an effect.', entity_name: 'The Schism', named_entity_id: 'ent:history:004' }],
    } })) : rest(url));
    expect(await screen.findByRole('alert')).toHaveTextContent('The Schism: It needs an effect.');
    expect(screen.getByRole('link', { name: 'Open Settings' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(requests.some((row) => row.method === 'POST' && row.url.includes('/fixes'))).toBe(true));
  });

  it('keeps the problems on the page when no model can fix them', async () => {
    show((url, init) => {
      if (url.includes('/fixes')) return init?.method === 'POST' ? json({ detail: { ok: false, error: 'no_model' } }, 503) : json(fixes({}));
      return init?.method === 'POST' ? refused() : rest(url);
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Publish world' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Fix it for me' }));
    expect(await screen.findByText(/Fixing needs an AI model/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Open it' })).toBeInTheDocument();
  });

  it('writes topics again that no longer match, from the refusal', async () => {
    const { requests } = show((url, init) => {
      if (url.includes('/fixes')) return json(fixes({}));
      if (init?.method === 'POST' && url.includes('/publish')) {
        return json({ detail: 'world_generation_requires_review:{"dependency_hash_mismatches":[{"topic_id":"regions"}]}' }, 409);
      }
      return init?.method === 'POST' ? json({ ok: true, run }) : rest(url);
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Publish world' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Write it again' }));
    await waitFor(() => expect(requests.filter((row) => row.method === 'POST')).toHaveLength(2));
    expect(JSON.parse(requests.filter((row) => row.method === 'POST')[1].body)).toMatchObject({
      strategy: 'force', scope: { mode: 'selected', topic_ids: ['regions'] },
    });
  });

  it('makes a published world’s extras in one press, or plays without them', async () => {
    const { onPlay, requests } = show(
      (url) => json(url.includes('/extras') ? extras(true) : { ok: true, review: { status: 'approved' } }),
      { run: { ...run, status: 'ready' } },
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Skip and play' }));
    expect(onPlay).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Add extras' }));
    await waitFor(() => expect(requests.some((row) => row.method === 'POST' && row.url.includes('/extras'))).toBe(true));
  });

  it('starts a new run when the world was edited since the one that stopped', async () => {
    const { requests } = show((url, init) => {
      if (init?.method === 'POST' && url.includes('run%3Aone')) return json({ detail: 'world_generation_retry_revision_conflict:run=2:current=3' }, 409);
      if (init?.method === 'POST') return json({ ok: true, run: { ...run, run_id: 'run:two', status: 'running' } });
      return json(url.includes('/extras') ? extras(false) : { ok: true, review: { status: 'approved' } });
    }, { run: { ...run, status: 'failed' } });
    fireEvent.click(await screen.findByRole('button', { name: 'Continue writing' }));
    await waitFor(() => expect(requests.filter((row) => row.method === 'POST')).toHaveLength(2));
    const started = requests.filter((row) => row.method === 'POST')[1];
    expect(started.url).toContain('world%3Ahollowmere/generation');
    expect(JSON.parse(started.body)).toMatchObject({ scope: { mode: 'full' }, strategy: 'reuse_unchanged' });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('takes nobody anywhere while it is still loading', () => {
    show(() => json(extras(false)), { loaded: false, run: undefined });
    expect(screen.getByText('Loading…')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
