import { afterEach, describe, expect, it, vi } from 'vitest';
import { omnixApiClient, type CreateJobRequest } from '../../../api/client';
import { rpgSessionClient } from './rpgSessionClient';
import { rpgTalkClient } from './rpgTalkClient';

const turnRequest = {
  module: 'rpg',
  type: 'rpg.turn',
  resource_class: 'gpu:llm',
  priority: 0,
  input_ref: { session_id: 'session-1' },
  input_payload: { command: 'look around' },
} as unknown as CreateJobRequest;

describe('rpgSessionClient.submitTurnJob', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  function gateway(turn: Response | (() => Response)) {
    const calls: string[] = [];
    const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input instanceof Request ? input.url : input), 'http://localhost');
      calls.push(`${init?.method ?? 'GET'} ${url.pathname}`);
      if (url.pathname === '/api/rpg/sessions/session-1/turn') return typeof turn === 'function' ? turn() : turn;
      if (url.pathname === '/api/jobs/job%3Afg' || url.pathname === '/api/jobs/job:fg') {
        return Response.json({ id: 'job:fg', module: 'rpg', type: 'rpg.turn.foreground_record', status: 'completed', output_refs: [] });
      }
      return Response.json({ detail: 'unexpected' }, { status: 500 });
    });
    vi.stubGlobal('fetch', fetchMock);
    return calls;
  }

  it('returns the job the gateway completed with the foreground turn', async () => {
    const calls = gateway(Response.json({ ok: true, contract_version: 'rpg_turn_response_v2', job_id: 'job:fg', response: 'You see a door.' }));
    const createJob = vi.spyOn(omnixApiClient, 'createJob');

    const job = await rpgSessionClient.submitTurnJob(turnRequest);

    expect(calls[0]).toBe('POST /api/rpg/sessions/session-1/turn');
    expect(createJob).not.toHaveBeenCalled();
    expect(job).toMatchObject({ id: 'job:fg', type: 'rpg.turn.foreground_record', status: 'completed' });
  });

  it('sends a typed line with the person it is said to', async () => {
    const bodies: unknown[] = [];
    vi.stubGlobal('fetch', vi.fn<typeof fetch>(async (input, init) => {
      const request = input instanceof Request ? input : null;
      bodies.push(JSON.parse(request ? await request.text() : String(init?.body ?? '{}')));
      return Response.json({ ok: true, contract_version: 'rpg_turn_response_v2', response: 'Static looks up.' });
    }));
    const said = { ...turnRequest, input_payload: { command: 'what is there to eat?', addressee: 'npc:static' } } as unknown as CreateJobRequest;

    await rpgSessionClient.submitTurnJob(said);

    expect(bodies[0]).toEqual({ command: 'what is there to eat?', addressee: 'npc:static' });
  });

  it('keeps the strip a turn reply carried, so the strip reads it without asking again', async () => {
    const strip = { shown: true, threads: [{ id: 'talk:9:loc:grove', lines: [], state: 'pending' }] };
    const fetched = vi.fn<typeof fetch>(async () => Response.json({ ok: true, contract_version: 'rpg_turn_response_v2',
      response: 'You wait.', around_you: strip }));
    vi.stubGlobal('fetch', fetched);
    await rpgSessionClient.submitTurnJob(turnRequest);
    const asked = fetched.mock.calls.length;

    await expect(rpgTalkClient.aroundYou('session-1')).resolves.toEqual(strip);
    expect(fetched.mock.calls.length).toBe(asked);  // no second read
  });

  it('lets a kept strip go when it is not read soon after its turn', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      const old = { shown: true, threads: [{ id: 'talk:9:loc:grove', lines: [], state: 'gist' }] };
      vi.stubGlobal('fetch', vi.fn<typeof fetch>(async () => Response.json({ ok: true,
        contract_version: 'rpg_turn_response_v2', response: 'You wait.', around_you: old })));
      await rpgSessionClient.submitTurnJob(turnRequest);
      vi.setSystemTime(Date.now() + 60_000);  // the rail was closed; a turn elsewhere moved the hero
      const fresh = { shown: true, threads: [] };
      vi.stubGlobal('fetch', vi.fn<typeof fetch>(async () => Response.json({ ok: true, lines: [], around_you: fresh })));
      await expect(rpgTalkClient.aroundYou('session-1')).resolves.toEqual(fresh);
    } finally {
      vi.useRealTimers();
    }
  });

  it('sends the conversation a line joins with the person it is said to', async () => {
    const bodies: unknown[] = [];
    vi.stubGlobal('fetch', vi.fn<typeof fetch>(async (input, init) => {
      const request = input instanceof Request ? input : null;
      bodies.push(JSON.parse(request ? await request.text() : String(init?.body ?? '{}')));
      return Response.json({ ok: true, contract_version: 'rpg_turn_response_v2', response: 'Liora turns.' });
    }));
    const said = { ...turnRequest, input_payload: { command: 'the ferry?', addressee: 'npc:liora',
      joining: 'talk:7:loc:grove' } } as unknown as CreateJobRequest;

    await rpgSessionClient.submitTurnJob(said);

    expect(bodies[0]).toEqual({ command: 'the ferry?', addressee: 'npc:liora', joining: 'talk:7:loc:grove' });

    const idle = { ...turnRequest, input_payload: { command: 'Nightly?', addressee: 'npc:orik',
      chatter: { id: 4, lines: 2 } } } as unknown as CreateJobRequest;
    await rpgSessionClient.submitTurnJob(idle);
    expect(bodies[1]).toEqual({ command: 'Nightly?', addressee: 'npc:orik', chatter: { id: 4, lines: 2 } });
  });

  it('does not queue an applied turn again when the gateway returns no job', async () => {
    gateway(Response.json({ ok: true, contract_version: 'rpg_turn_response_v2', response: 'You see a door.' }));
    const createJob = vi.spyOn(omnixApiClient, 'createJob');

    await expect(rpgSessionClient.submitTurnJob(turnRequest)).resolves.toBeNull(); // done, with no job to follow
    expect(createJob).not.toHaveBeenCalled();
  });

  it('queues an ordinary job when the foreground route is missing', async () => {
    gateway(() => Response.json({ detail: 'not found' }, { status: 404 }));
    const queued = { id: 'job-1' };
    const createJob = vi.spyOn(omnixApiClient, 'createJob').mockResolvedValue(queued as never);

    await expect(rpgSessionClient.submitTurnJob(turnRequest, { timeoutMs: 5 })).resolves.toBe(queued);
    expect(createJob).toHaveBeenCalledWith(turnRequest, { timeoutMs: 5 });
  });

  it('queues a turn without a session as an ordinary job', async () => {
    const calls = gateway(Response.json({}));
    const createJob = vi.spyOn(omnixApiClient, 'createJob').mockResolvedValue({ id: 'job-2' } as never);
    const request = { ...turnRequest, input_ref: null } as unknown as CreateJobRequest;

    await rpgSessionClient.submitTurnJob(request);

    expect(calls).toEqual([]);
    expect(createJob).toHaveBeenCalledWith(request, {});
  });
});

describe('OmnixApiClient.createJob', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('posts every job, including an RPG turn, to the jobs route', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => Response.json({ id: 'job-3' }));
    vi.stubGlobal('fetch', fetchMock);

    await omnixApiClient.createJob(turnRequest);

    const paths = fetchMock.mock.calls.map(([input]) => new URL(String(input instanceof Request ? input.url : input), 'http://localhost').pathname);
    expect(paths).toEqual(['/api/jobs']);
  });
});
