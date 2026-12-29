import { MantineProvider } from '@mantine/core';
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { omnixModules } from '../../app/modules';
import { omnixTheme } from '../../design/theme';
import { RpgWorkspace, type RpgWorkspaceProps } from './RpgWorkspace';
import { buildSubmittedTurnStoryMessages } from './rpgWorkspaceSupport';
import { createTestQueryClient, stubGateway } from '../../test/renderWithProviders';
import { rpgWorkspaceProps } from '../../test/rpgWorkspaceProps';

type RenderOptions = Partial<RpgWorkspaceProps> & { queryClient?: QueryClient };

/** The campaign being played, as the turn form holds it. */
function sessionField() {
  return document.querySelector('input[name="sessionId"]');
}

function renderRpg(sessionId = 'rpg-session-1', { queryClient = createTestQueryClient(), ...overrides }: RenderOptions = {}) {
  const module = omnixModules.find((entry) => entry.id === 'rpg');

  if (!module) {
    throw new Error('RPG module is missing');
  }

  return render(
    <MantineProvider theme={omnixTheme} defaultColorScheme="dark">
      <QueryClientProvider client={queryClient}>
        <RpgWorkspace module={module} {...rpgWorkspaceProps(sessionId)} {...overrides} />
      </QueryClientProvider>
    </MantineProvider>,
  );
}

function requestPath(input: RequestInfo | URL): string {
  return typeof input === 'string' ? new URL(input, 'http://localhost').pathname : new URL(input.toString()).pathname;
}

const emptyWorkspaceResponses = {
  inventory: {
    sessions: [{ session_id: 'rpg-session-1', updated_at: '2026-06-14T00:00:00Z' }],
    diagnostics: [],
  },
  jobs: { jobs: [] },
  assets: {
    assets: [
      {
        id: 'asset:checkpoint',
        module: 'rpg',
        type: 'rpg_checkpoint',
        mime_type: 'application/json',
        file_name: 'session.json',
        created_at: '2026-06-14T00:00:00Z',
      },
    ],
  },
  reports: {
    reports: [{ id: 'rpg/autoplay.json', kind: 'rpg_autoplay', path: 'reports/rpg/autoplay.json', size_bytes: 32 }],
  },
};

function stubEmptyWorkspaceFetch() {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = requestPath(input);

    if (path === '/api/rpg/sessions') {
      return Response.json(emptyWorkspaceResponses.inventory);
    }

    if (path === '/api/jobs') {
      return Response.json(emptyWorkspaceResponses.jobs);
    }

    if (path === '/api/assets') {
      return Response.json(emptyWorkspaceResponses.assets);
    }

    if (path === '/api/reports') {
      return Response.json(emptyWorkspaceResponses.reports);
    }

    return new Response(init?.method ?? 'not found', { status: 404 });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

/** The workspace measured wide enough for the docked layout (play-screen-look.md, 5.1). */
function dockedWidth() {
  const real = HTMLElement.prototype.getBoundingClientRect;
  return vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    return this.classList.contains('rpg-workstation') ? DOMRect.fromRect({ width: 1440, height: 900 }) : real.call(this);
  });
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  window.localStorage.clear();
  vi.unstubAllGlobals();
  document.documentElement.classList.remove('rpg-play-focus-mode');
});

describe('RpgWorkspace', () => {
  it('does not render foreground-record job content as a second story response', () => {
    const job = {
      type: 'rpg.turn.foreground_record',
      status: 'completed',
      output_refs: [{ content: 'Stale combined fallback response.' }],
    } as unknown as Parameters<typeof buildSubmittedTurnStoryMessages>[0];

    expect(buildSubmittedTurnStoryMessages(job, 'Alyndra', 'A', 'session:bran')).toEqual([]);
  });

  it('reads the campaign it was given and no other, whichever is the newest', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const path = requestPath(input);

      if (path === '/api/rpg/sessions') {
        return Response.json({
          sessions: [
            {
              session_id: 'demo-session',
              title: 'Demo Session',
              location: 'Glimmerdeep Pass',
              updated_at: '2026-06-24T02:00:00Z',
            },
            {
              session_id: 'ongoing-session',
              title: 'Ongoing Campaign',
              location: 'Rusty Flagon Tavern',
              updated_at: '2026-06-23T02:00:00Z',
            },
          ],
          diagnostics: [],
        });
      }

      if (path === '/api/rpg/sessions/ongoing-session') {
        return Response.json({
          ok: true,
          session_id: 'ongoing-session',
          session: {
            session_id: 'ongoing-session',
            title: 'Ongoing Campaign',
            location: 'Rusty Flagon Tavern',
            updated_at: '2026-06-23T02:00:00Z',
            turn_count: 4,
          },
        });
      }

      if (path === '/api/rpg/sessions/demo-session') {
        return Response.json({
          ok: true,
          session_id: 'demo-session',
          session: {
            session_id: 'demo-session',
            title: 'Demo Session',
            location: 'Glimmerdeep Pass',
            updated_at: '2026-06-24T02:00:00Z',
            turn_count: 12,
          },
        });
      }

      if (path === '/api/jobs') return Response.json(emptyWorkspaceResponses.jobs);
      if (path === '/api/assets') return Response.json({ assets: [] });
      if (path === '/api/reports') return Response.json({ reports: [] });

      return new Response('not found', { status: 404 });
    });
    vi.stubGlobal('fetch', fetchMock);

    renderRpg('ongoing-session');

    await waitFor(() => expect(sessionField()).toHaveValue('ongoing-session'));

    await waitFor(() => {
      const sessionPaths = fetchMock.mock.calls
        .map(([input]) => requestPath(input as RequestInfo | URL))
        .filter((path) => path.startsWith('/api/rpg/sessions/'));
      expect(sessionPaths).toContain('/api/rpg/sessions/ongoing-session');
      expect(sessionPaths).not.toContain('/api/rpg/sessions/demo-session');
    });
  });

  it('says once that its campaign has been read, or why it could not be, and keeps nothing in the browser', async () => {
    const answers = { ok: true, session_id: 'rpg-far-down', session: { session_id: 'rpg-far-down', title: 'Beyond the first hundred', location: 'North Road' } };
    stubGateway({
      '/api/rpg/sessions': () => ({ sessions: [], diagnostics: [] }),  // the list doesn't hold it, and needn't
      '/api/rpg/sessions/rpg-far-down': () => answers,
      '/api/jobs': () => ({ jobs: [] }),
      '/api/assets': () => ({ assets: [] }),
      '/api/reports': () => ({ reports: [] }),
    });
    const onReady = vi.fn();
    const onFailed = vi.fn();
    const view = renderRpg('rpg-far-down', { onReady, onFailed });
    await waitFor(() => expect(onReady).toHaveBeenCalledTimes(1));
    expect(await screen.findByRole('heading', { level: 1, name: 'North Road' })).toBeInTheDocument();
    expect(onFailed).not.toHaveBeenCalled();
    view.unmount();

    onReady.mockClear();
    renderRpg('rpg-gone', { onReady, onFailed });
    await waitFor(() => expect(onFailed).toHaveBeenCalledTimes(1));
    expect(onReady).not.toHaveBeenCalled();
    expect(window.localStorage.getItem('omnix:rpg:selected-session-id')).toBeNull();
  });

  it('uses replay inventory and queues RPG turns through shared jobs', async () => {
    let turnQueued = false;
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = requestPath(input);

      if (path === '/api/rpg/sessions') {
        return Response.json(emptyWorkspaceResponses.inventory);
      }

      if (path === '/api/jobs' && init?.method === 'POST') {
        turnQueued = true;
        return Response.json({
          id: 'job:rpg',
          module: 'rpg',
          type: 'rpg.turn',
          status: 'queued',
          resource_class: 'gpu:llm',
          created_at: '2026-06-14T00:00:01Z',
          updated_at: '2026-06-14T00:00:01Z',
          priority: 0,
        });
      }

      if (path === '/api/jobs') {
        if (turnQueued) {
          return new Promise<Response>(() => undefined);
        }
        return Response.json(emptyWorkspaceResponses.jobs);
      }

      if (path === '/api/assets') {
        return Response.json(emptyWorkspaceResponses.assets);
      }

      if (path === '/api/reports') {
        return Response.json(emptyWorkspaceResponses.reports);
      }

      return new Response('not found', { status: 404 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const queryClient = createTestQueryClient();
    const games = ['feature', 'rpg', 'games', 'rpg-session-1']; // an open games menu: its cards are of the turn it was read in
    queryClient.setQueryData(games, { people: [] });
    renderRpg('rpg-session-1', { queryClient });

    expect(await screen.findByRole('heading', { name: 'Your turn' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'rpg_checkpoint / rpg' })).not.toBeInTheDocument(); // a developer panel
    await waitFor(() => expect(sessionField()).toHaveValue('rpg-session-1'));

    fireEvent.change(screen.getByLabelText('Command'), { target: { value: 'Look around the tavern.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Submit RPG turn' }));

    await waitFor(() => expect(screen.getByRole('button', { name: 'Submit RPG turn' })).toBeEnabled());
    await waitFor(() => expect(queryClient.getQueryState(games)?.isInvalidated).toBe(true));
    // Players never see job ids; Developer tools shows them.
    expect(screen.queryByText(/job:rpg/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'More' }));
    fireEvent.click(screen.getByRole('button', { name: 'Developer tools' }));
    expect(await screen.findByText('Turn job: job:rpg')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Developer tools' })).toBeInTheDocument();

    await waitFor(() => {
      const createCall = fetchMock.mock.calls.find(
        ([input, init]) => requestPath(input as RequestInfo | URL) === '/api/jobs' && init?.method === 'POST',
      );
      expect(createCall?.[1]?.body).toContain('"module":"rpg"');
      expect(createCall?.[1]?.body).toContain('"type":"rpg.turn"');
      expect(createCall?.[1]?.body).toContain('"determinism_policy":"replay_preserving"');
      expect(createCall?.[1]?.body).toContain('"session_id":"rpg-session-1"');
    });
  });

  it('surfaces a timeout when the RPG turn queue request is not acknowledged', async () => {
    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const path = requestPath(input);

      if (path === '/api/rpg/sessions') {
        return Promise.resolve(Response.json(emptyWorkspaceResponses.inventory));
      }

      if (path === '/api/jobs' && init?.method === 'POST') {
        return new Promise<Response>((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => reject(new Error('aborted')), { once: true });
        });
      }

      if (path === '/api/jobs') {
        return Promise.resolve(Response.json(emptyWorkspaceResponses.jobs));
      }

      if (path === '/api/assets') {
        return Promise.resolve(Response.json(emptyWorkspaceResponses.assets));
      }

      if (path === '/api/reports') {
        return Promise.resolve(Response.json(emptyWorkspaceResponses.reports));
      }

      return Promise.resolve(new Response('not found', { status: 404 }));
    });
    vi.stubGlobal('fetch', fetchMock);

    renderRpg();

    expect(await screen.findByRole('heading', { name: 'Your turn' })).toBeInTheDocument();

    vi.useFakeTimers();
    fireEvent.change(screen.getByLabelText('Command'), { target: { value: 'Look around the tavern.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Submit RPG turn' }));

    await vi.waitFor(() => {
      expect(screen.getByRole('button', { name: 'Sending your turn' })).toBeDisabled();
    });

    await vi.advanceTimersByTimeAsync(45_000);

    await vi.waitFor(() => {
      expect(screen.getByText('Still checking on your turn…')).toBeInTheDocument();
    });
    expect(screen.queryByText(/Gateway did not acknowledge/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sending your turn' })).toBeDisabled();
  });

  it('recovers a timed out RPG turn queue request from the matching polled job', async () => {
    const failedJob = {
      id: 'job:rpg-recovered-failed',
      module: 'rpg',
      type: 'rpg.turn',
      status: 'failed',
      resource_class: 'gpu:llm',
      created_at: '',
      updated_at: '',
      completed_at: '',
      priority: 0,
      input_ref: { session_id: 'rpg-session-1' },
      input_payload: {
        command: 'Ask Bran how business is going.',
        determinism_policy: 'replay_preserving',
      },
      output_refs: [],
      error: {
        code: 'inline_job_failed',
        message: 'Authoritative RPG turn did not produce a visible response',
        retryable: true,
      },
    };
    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const path = requestPath(input);

      if (path === '/api/rpg/sessions') {
        return Promise.resolve(Response.json(emptyWorkspaceResponses.inventory));
      }

      if (path === '/api/jobs' && init?.method === 'POST') {
        return Promise.reject(
          new Error(
            'The RPG turn queue request is taking longer than expected. The workspace will keep checking the RPG job queue for this turn.',
          ),
        );
      }

      if (path === '/api/jobs') {
        return Promise.resolve(Response.json({ jobs: [failedJob] }));
      }

      if (path === '/api/assets') {
        return Promise.resolve(Response.json(emptyWorkspaceResponses.assets));
      }

      if (path === '/api/reports') {
        return Promise.resolve(Response.json(emptyWorkspaceResponses.reports));
      }

      return Promise.resolve(new Response('not found', { status: 404 }));
    });
    vi.stubGlobal('fetch', fetchMock);

    renderRpg();

    expect(await screen.findByRole('heading', { name: 'Your turn' })).toBeInTheDocument();
    await waitFor(() => expect(sessionField()).toHaveValue('rpg-session-1'));

    fireEvent.change(screen.getByLabelText('Command'), { target: { value: 'Ask Bran how business is going.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Submit RPG turn' }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        'RPG turn failed: Authoritative RPG turn did not produce a visible response',
      );
    });
    expect(screen.queryByText(/Gateway did not acknowledge/)).not.toBeInTheDocument();
  });

  it('keeps a newly submitted RPG turn at the end of the conversation while pending', async () => {
    const previousTurnJob = {
      id: 'job:rpg-previous-turn',
      module: 'rpg',
      type: 'rpg.turn',
      status: 'completed',
      resource_class: 'gpu:llm',
      priority: 0,
      stages: [],
      input_ref: { session_id: 'rpg-session-1' },
      input_payload: { command: 'Ask Bran about yesterday.' },
      output_refs: [{
        type: 'rpg_turn_response',
        content: 'Bran nods at the ledger.',
      }],
      created_at: '2026-06-14T00:00:01Z',
      updated_at: '2026-06-14T00:00:04Z',
      completed_at: '2026-06-14T00:00:04Z',
    };
    const pendingTurnJob = {
      id: 'job:rpg-new-pending',
      module: 'rpg',
      type: 'rpg.turn',
      status: 'queued',
      resource_class: 'gpu:llm',
      priority: 0,
      stages: [],
      input_ref: { session_id: 'rpg-session-1' },
      input_payload: { command: 'Ask Bran how business is going.' },
      output_refs: [],
      created_at: '2026-06-14T00:00:05Z',
      updated_at: '2026-06-14T00:00:05Z',
      completed_at: null,
    };
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = requestPath(input);
      if (path === '/api/rpg/sessions') return Response.json(emptyWorkspaceResponses.inventory);
      if (path === '/api/jobs' && init?.method === 'POST') return Response.json(pendingTurnJob);
      if (path === '/api/jobs') return Response.json({ jobs: [previousTurnJob] });
      if (path.startsWith('/api/jobs/job%3Arpg-new-pending')) return Response.json(pendingTurnJob);
      if (path === '/api/assets') return Response.json(emptyWorkspaceResponses.assets);
      if (path === '/api/reports') return Response.json(emptyWorkspaceResponses.reports);
      return new Response('not found', { status: 404 });
    });
    vi.stubGlobal('fetch', fetchMock);

    renderRpg();
    await waitFor(() => expect(sessionField()).toHaveValue('rpg-session-1'));

    const conversation = screen.getByLabelText('Conversation');
    const previousResponse = await within(conversation).findByText('Bran nods at the ledger.');

    fireEvent.change(screen.getByLabelText('Command'), { target: { value: 'Ask Bran how business is going.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Submit RPG turn' }));

    const pendingCommand = await within(conversation).findByText('Ask Bran how business is going.');
    expect(previousResponse.compareDocumentPosition(pendingCommand) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('renders the submitted RPG turn from the direct job poll when the job list is stale', async () => {
    let turnQueued = false;
    const completedJob = {
      id: 'job:rpg-direct-completed',
      module: 'rpg',
      type: 'rpg.turn',
      status: 'completed',
      resource_class: 'gpu:llm',
      priority: 0,
      stages: [],
      input_ref: { session_id: 'rpg-session-1' },
      input_payload: { command: 'Ask Bran how business is going.' },
      output_refs: [{
        type: 'rpg_turn_response',
        content: 'Bran glances toward the hearth.\n\nBran: "Business is steady enough tonight."',
      }],
      created_at: '2026-06-14T00:00:01Z',
      updated_at: '2026-06-14T00:00:04Z',
      completed_at: '2026-06-14T00:00:04Z',
    };
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = requestPath(input);
      if (path === '/api/rpg/sessions') return Response.json(emptyWorkspaceResponses.inventory);
      if (path === '/api/jobs' && init?.method === 'POST') {
        turnQueued = true;
        return Response.json({ ...completedJob, status: 'queued', output_refs: [] });
      }
      if (path === '/api/jobs') return Response.json({ jobs: [] });
      if (path.startsWith('/api/jobs/job%3Arpg-direct-completed') && turnQueued) {
        return Response.json(completedJob);
      }
      if (path === '/api/assets') return Response.json(emptyWorkspaceResponses.assets);
      if (path === '/api/reports') return Response.json(emptyWorkspaceResponses.reports);
      return new Response('not found', { status: 404 });
    });
    vi.stubGlobal('fetch', fetchMock);

    renderRpg();
    await waitFor(() => expect(sessionField()).toHaveValue('rpg-session-1'));
    fireEvent.change(screen.getByLabelText('Command'), { target: { value: 'Ask Bran how business is going.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Submit RPG turn' }));

    expect(await screen.findByText('Ask Bran how business is going.')).toBeInTheDocument();
    expect(await screen.findByText(/Business is steady enough tonight/)).toBeInTheDocument();
  });

  it('does not render empty array submitted RPG responses as narrator text', async () => {
    let turnQueued = false;
    const completedJob = {
      id: 'job:rpg-empty-response',
      module: 'rpg',
      type: 'rpg.turn',
      status: 'completed',
      resource_class: 'gpu:llm',
      priority: 0,
      stages: [],
      input_ref: { session_id: 'rpg-session-1' },
      input_payload: { command: 'Listen to the hearth-side conversation' },
      output_refs: [{
        type: 'rpg_turn_response',
        content: '[]',
      }],
      created_at: '2026-06-14T00:00:01Z',
      updated_at: '2026-06-14T00:00:04Z',
      completed_at: '2026-06-14T00:00:04Z',
    };
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = requestPath(input);
      if (path === '/api/rpg/sessions') return Response.json(emptyWorkspaceResponses.inventory);
      if (path === '/api/jobs' && init?.method === 'POST') {
        turnQueued = true;
        return Response.json({ ...completedJob, status: 'queued', output_refs: [] });
      }
      if (path === '/api/jobs') return Response.json({ jobs: [] });
      if (path.startsWith('/api/jobs/job%3Arpg-empty-response') && turnQueued) {
        return Response.json(completedJob);
      }
      if (path === '/api/assets') return Response.json(emptyWorkspaceResponses.assets);
      if (path === '/api/reports') return Response.json(emptyWorkspaceResponses.reports);
      return new Response('not found', { status: 404 });
    });
    vi.stubGlobal('fetch', fetchMock);

    renderRpg();
    await waitFor(() => expect(sessionField()).toHaveValue('rpg-session-1'));
    fireEvent.change(screen.getByLabelText('Command'), { target: { value: 'Listen to the hearth-side conversation' } });
    fireEvent.click(screen.getByRole('button', { name: 'Submit RPG turn' }));

    const conversation = screen.getByLabelText('Conversation');
    expect(await within(conversation).findByText('Listen to the hearth-side conversation')).toBeInTheDocument();
    expect(within(conversation).queryByText('[]')).not.toBeInTheDocument();
    expect(within(conversation).queryByText('Omnix (Narrator)')).not.toBeInTheDocument();
  });

  it('surfaces a terminal RPG turn job failure', async () => {
    let turnQueued = false;
    const failedJob = {
      id: 'job:rpg-failed',
      module: 'rpg',
      type: 'rpg.turn',
      status: 'failed',
      resource_class: 'gpu:llm',
      created_at: '2026-06-14T00:00:01Z',
      updated_at: '2026-06-14T00:00:02Z',
      completed_at: '2026-06-14T00:00:02Z',
      priority: 0,
      input_ref: { session_id: 'rpg-session-1' },
      input_payload: { command: 'Ask Bran about business.' },
      error: {
        code: 'inline_job_failed',
        message: 'Progression state is invalid',
        retryable: false,
      },
    };
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = requestPath(input);
      if (path === '/api/rpg/sessions') return Response.json(emptyWorkspaceResponses.inventory);
      if (path === '/api/jobs' && init?.method === 'POST') {
        turnQueued = true;
        return Response.json({ ...failedJob, status: 'queued', error: null, completed_at: null });
      }
      if (path === '/api/jobs') return Response.json({ jobs: turnQueued ? [failedJob] : [] });
      if (path === '/api/assets') return Response.json(emptyWorkspaceResponses.assets);
      if (path === '/api/reports') return Response.json(emptyWorkspaceResponses.reports);
      return new Response('not found', { status: 404 });
    });
    vi.stubGlobal('fetch', fetchMock);

    renderRpg();
    await waitFor(() => expect(sessionField()).toHaveValue('rpg-session-1'));
    fireEvent.change(screen.getByLabelText('Command'), { target: { value: 'Ask Bran about business.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Submit RPG turn' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'RPG turn failed: Progression state is invalid',
    );
    expect(screen.queryByText('Turn job: job:rpg-failed')).not.toBeInTheDocument();
  });

  it('wires autoplay through replay-safe APIs, and saves only as save points', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = requestPath(input);

      if (path === '/api/rpg/sessions') {
        return Response.json({
          sessions: [
            {
              session_id: 'rpg-session-2',
              title: 'North Road Campaign',
              location: 'North Road',
              summary: 'The party waits near the northern milestone.',
              turn_count: 8,
              checkpoint_id: 'checkpoint:last',
              updated_at: '2026-06-14T00:05:00Z',
            },
          ],
          diagnostics: [],
        });
      }

      if (path === '/api/jobs' && init?.method === 'POST') {
        return Response.json({
          id: 'job:autoplay',
          module: 'rpg',
          type: 'rpg.autoplay',
          status: 'queued',
          resource_class: 'gpu:llm',
          created_at: '2026-06-14T00:05:01Z',
          updated_at: '2026-06-14T00:05:01Z',
          priority: 0,
        });
      }

      if (path === '/api/jobs') {
        return Response.json(emptyWorkspaceResponses.jobs);
      }

      if (path === '/api/assets') {
        return Response.json({ assets: [] });
      }

      if (path === '/api/reports') {
        return Response.json({ reports: [] });
      }

      return new Response('not found', { status: 404 });
    });
    vi.stubGlobal('fetch', fetchMock);
    dockedWidth();  // the map beside the story: the World view the docked panel column starts on

    renderRpg('rpg-session-2');

    expect(await screen.findByRole('heading', { level: 1, name: 'North Road' })).toBeInTheDocument();
    expect(within(await screen.findByRole('region', { name: 'Map' })).getByRole('heading', { name: 'North Road' })).toBeInTheDocument();

    // Saving is the campaign's own save points (their button in the header), not a platform checkpoint.
    expect(screen.queryByRole('button', { name: 'Create checkpoint' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'More' }));
    fireEvent.click(screen.getByRole('button', { name: 'Developer tools' })); // autoplay is a developer's tool
    fireEvent.click(await screen.findByRole('button', { name: 'Start autoplay' }));

    await waitFor(() => {
      const autoplayCall = fetchMock.mock.calls.find(
        ([input, init]) => requestPath(input as RequestInfo | URL) === '/api/jobs' && init?.method === 'POST',
      );

      expect(String(autoplayCall?.[1]?.body)).toContain('"type":"rpg.autoplay"');
      expect(String(autoplayCall?.[1]?.body)).toContain('"determinism_policy":"replay_preserving"');
      expect(String(autoplayCall?.[1]?.body)).toContain('"session_id":"rpg-session-2"');
    });
  });

  it('keeps everything but the story behind the play bar, one panel at a time', async () => {
    stubEmptyWorkspaceFetch();

    renderRpg();

    expect(await screen.findByRole('heading', { name: 'Your turn' })).toBeInTheDocument();
    expect(screen.queryByRole('tab')).not.toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Inventory item slots' })).not.toBeInTheDocument();

    const bar = within(screen.getByRole('navigation', { name: 'Play panels' }));
    fireEvent.click(bar.getByRole('button', { name: 'Inventory' }));
    expect(within(screen.getByRole('region', { name: 'Inventory' })).getByRole('group', { name: 'Inventory item slots' })).toBeInTheDocument();

    fireEvent.click(bar.getByRole('button', { name: 'Character' }));
    expect(screen.queryByRole('region', { name: 'Inventory' })).not.toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Character' })).getByRole('region', { name: 'Survival status' })).toBeInTheDocument();

    fireEvent.click(bar.getByRole('button', { name: 'World' }));
    const world = within(screen.getByRole('region', { name: 'World' }));
    expect(world.getByRole('complementary', { name: 'World and places' })).toBeInTheDocument(); // the map waits here at every width
    fireEvent.click(world.getByRole('tab', { name: 'People' }));
    expect(world.getByRole('button', { name: '+ Add companion' })).toBeInTheDocument();
  });

  it('puts a command chosen from a panel in the composer and closes the panel', async () => {
    stubEmptyWorkspaceFetch();

    renderRpg();

    const bar = within(await screen.findByRole('navigation', { name: 'Play panels' }));
    fireEvent.click(bar.getByRole('button', { name: 'Character' }));
    fireEvent.click(within(screen.getByRole('region', { name: 'Survival status' })).getByRole('button', { name: 'Rest' }));

    expect(screen.queryByRole('region', { name: 'Character' })).not.toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Command' })).toHaveValue('I rest');
  });

  it('opens the quests from the goal, and the journal itself from the bar', async () => {
    stubGateway({
      '/api/rpg/sessions': () => emptyWorkspaceResponses.inventory,
      '/api/rpg/sessions/rpg-session-1': () => ({
        ok: true,
        session: {
          session_id: 'rpg-session-1',
          state: { quests: [{ id: 'quarry', title: 'Find the Quarry Trail', objective: 'Ask Bran about the old quarry road.', status: 'active' }] },
        },
      }),
    });

    renderRpg();

    fireEvent.click(await screen.findByRole('button', { name: /Find the Quarry Trail/ }));  // the goal opens in place
    fireEvent.click(screen.getByRole('button', { name: 'Open in quest log' }));
    expect(screen.getByRole('tab', { name: 'Quests' })).toHaveAttribute('aria-selected', 'true');

    const bar = within(screen.getByRole('navigation', { name: 'Play panels' }));
    fireEvent.click(bar.getByRole('button', { name: 'Journal' })); // closes it
    fireEvent.click(bar.getByRole('button', { name: 'Journal' }));
    expect(screen.getByRole('tab', { name: 'Journal' })).toHaveAttribute('aria-selected', 'true');
  });

  it('opens the game master from the composer and the voices from More', async () => {
    stubEmptyWorkspaceFetch();

    renderRpg();

    fireEvent.click(await screen.findByRole('button', { name: 'Ask the game master' }));
    expect(screen.getByRole('region', { name: 'Game master' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Ask' })).toHaveAttribute('aria-selected', 'true');  // "?" opens on asking

    fireEvent.click(screen.getByRole('button', { name: 'More' }));
    // The More menu's own entry, beside the bar's (5.2: both routes stay).
    fireEvent.click(screen.getAllByRole('button', { name: 'Voices' }).find((button) => !button.closest('nav')) as HTMLElement);
    expect(screen.getByRole('heading', { level: 2, name: 'Voices' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Hide header' })).not.toBeInTheDocument(); // the menu closed behind it
  });

  it('keeps the hero column with its hide control, and the world view in the panel column when docked', async () => {
    stubEmptyWorkspaceFetch();
    dockedWidth();

    renderRpg();

    expect(await screen.findByRole('complementary', { name: 'Player, party, and quests' })).toHaveClass('rpg-rail-expanded');
    // Docked, the panel column starts on the World view beside the story, without taking the focus.
    const world = within(await screen.findByRole('region', { name: 'World' }));
    expect(world.getByRole('complementary', { name: 'World and places' })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Play panels' })).toHaveClass('rpg-panel-rail');
    expect(screen.getByRole('separator', { name: 'Resize the hero column' })).toHaveAttribute('aria-controls', 'rpg-hero-column');
    expect(screen.getByRole('separator', { name: 'Resize the panel' })).toHaveAttribute('aria-controls', 'rpg-play-panel');

    fireEvent.click(screen.getByRole('button', { name: 'More' }));
    expect(screen.queryByRole('button', { name: 'Hide world rail' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Hide player rail' }));
    expect(screen.queryByRole('complementary', { name: 'Player, party, and quests' })).not.toBeInTheDocument();
    expect(screen.queryByRole('separator', { name: 'Resize the hero column' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Show player rail' }));
    expect(screen.getByRole('complementary', { name: 'Player, party, and quests' })).toBeInTheDocument();

    // Folding gives the story the room, and the World view does not come back by itself.
    fireEvent.click(screen.getByRole('button', { name: 'Fold the panel' }));
    expect(screen.queryByRole('region', { name: 'World' })).not.toBeInTheDocument();
    expect(document.querySelector('.rpg-dashboard-grid')).toHaveAttribute('data-panel', 'folded');
  });

  it('keeps campaign and layout controls in one header while runtime context can be hidden', async () => {
    stubEmptyWorkspaceFetch();

    renderRpg();

    expect(await screen.findByRole('heading', { name: 'Your turn' })).toBeInTheDocument();
    await waitFor(() => {
      expect(document.documentElement).not.toHaveClass('rpg-play-focus-mode');
    });
    expect(screen.queryByRole('button', { name: 'New Campaign' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save points' })).toBeInTheDocument();
    expect(within(screen.getByRole('banner', { name: 'Campaign menu header' })).getByRole('button', { name: 'Save points' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Hide player rail' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'More' }));
    expect(screen.getByRole('button', { name: 'Hide player rail' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Expand live data' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Expand header' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Hide header' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Hide header' }));

    await waitFor(() => {
      expect(document.documentElement).toHaveClass('rpg-play-focus-mode');
    });
    expect(screen.getByRole('button', { name: 'Show header' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save points' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Hide player rail' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Expand live data' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Your turn' })).toBeInTheDocument();
  });

  it('surfaces live data empty and error states and keeps the play screen usable', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const path = requestPath(input);

      if (path === '/api/rpg/sessions') {
        return Response.json({ sessions: [], diagnostics: [] });
      }

      if (path === '/api/jobs') {
        return new Response('job queue unavailable', { status: 500 });
      }

      if (path === '/api/assets') {
        return Response.json({ assets: [] });
      }

      if (path === '/api/reports') {
        return Response.json({ reports: [] });
      }

      return new Response('not found', { status: 404 });
    });
    vi.stubGlobal('fetch', fetchMock);

    renderRpg();

    fireEvent.click(screen.getByRole('button', { name: 'More' }));
    expect(screen.getByRole('button', { name: 'Expand live data' })).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('region', { name: 'RPG live data status' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Expand live data' }));

    expect(await screen.findByRole('region', { name: 'RPG live data status' })).toBeInTheDocument();
    expect(await screen.findByText('1 source need attention')).toBeInTheDocument();
    expect(await screen.findByText('Omnix API request failed with status 500')).toBeInTheDocument();
    expect(screen.getByLabelText('Sessions status')).toHaveTextContent('Empty');
    expect(screen.getByLabelText('Jobs status')).toHaveTextContent('Error');
    expect(screen.getByLabelText('Checkpoints status')).toHaveTextContent('Empty');
    expect(screen.getByLabelText('Reports status')).toHaveTextContent('Empty');
    expect(screen.getByRole('heading', { name: 'Your turn' })).toBeInTheDocument();
  });
});
