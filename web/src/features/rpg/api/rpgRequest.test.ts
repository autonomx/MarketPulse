import { afterEach, describe, expect, it, vi } from 'vitest';
import { jsonInit, rpgRequest } from './rpgRequest';
import { rpgWorldDeletionClient } from './rpgWorldDeletionClient';
import { rpgWorldGenerationReviewClient } from './rpgWorldGenerationReviewClient';
import { rpgWorldLibraryClient } from './rpgWorldLibraryClient';
import { rpgWorldPlaySectionsClient } from './rpgWorldPlaySectionsClient';

const answers = (status: number, body: string) => {
  const fetchMock = vi.fn(async () => new Response(body, { status }));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

afterEach(() => vi.unstubAllGlobals());

describe('rpgRequest', () => {
  it('answers the JSON of a call, and an empty record for an empty body', async () => {
    answers(200, '{"ok":true}');
    await expect(rpgRequest('/api/rpg/x')).resolves.toEqual({ ok: true });
    answers(200, '');
    await expect(rpgRequest('/api/rpg/x')).resolves.toEqual({});
  });

  it.each([
    ['{"detail":"world_not_found"}', ': world_not_found'],
    ['{"error":"busy"}', ': busy'],
    ['{"detail":{"error":"stale","revision":3}}', ': {"error":"stale","revision":3}'],
    ['Bad Gateway', ': Bad Gateway'],
    ['{}', ''],
    ['', ''],
  ])('says what the server said of a refused call (%s)', async (body, said) => {
    answers(409, body);
    await expect(rpgRequest('/api/rpg/x')).rejects.toThrow(new Error(`Omnix API request failed with status 409${said}`));
  });

  it('writes a JSON body with its method', () => {
    expect(jsonInit('PATCH', { a: 1 })).toEqual({ method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: '{"a":1}' });
  });
});

describe('the clients with an error of their own', () => {
  it('names the code of a refused deletion', async () => {
    answers(409, '{"detail":{"error":"world_in_use","campaigns":2}}');
    await expect(rpgWorldDeletionClient.eligibility('w')).rejects.toThrow(new Error('Omnix API request failed with status 409: world_in_use'));
  });

  it('keeps the code and whether to retry of a refused generation call', async () => {
    answers(503, '{"detail":{"error":"generation_busy","message":"Try later","retryable":true}}');
    await expect(rpgWorldLibraryClient.list()).rejects.toMatchObject({
      status: 503, code: 'generation_busy', retryable: true, message: 'Omnix API request failed with status 503: Try later',
    });
    answers(500, 'oops');
    await expect(rpgWorldLibraryClient.list()).rejects.toMatchObject({
      code: 'world_generation_request_failed', retryable: false, message: 'Omnix API request failed with status 500: oops',
    });
  });

  it('keeps the findings of a refused play-section draft', async () => {
    answers(422, '{"detail":{"error":"draft_invalid","findings":["currency: missing"]}}');
    await expect(rpgWorldPlaySectionsClient.read('w')).rejects.toMatchObject({ status: 422, code: 'draft_invalid', findings: ['currency: missing'] });
    answers(500, 'oops');
    await expect(rpgWorldPlaySectionsClient.read('w')).rejects.toMatchObject({ code: 'oops', findings: [] });
  });

  it('words a refused review call its own way', async () => {
    answers(404, '{"detail":"run_not_found"}');
    await expect(rpgWorldGenerationReviewClient.list('r')).rejects.toThrow(new Error('World generation review request failed (404): "run_not_found"'));
  });
});
