import { pipelineFetch } from '../../../api/fetchPipeline';

/** Makes the error of a refused call from its status and its raw body. */
export type Refusal = (status: number, body: string) => Error;

/** What a refusal says: its `detail` or its `error`; the raw body when it isn't JSON. */
export function refusalDetail(body: string): unknown {
  try {
    const parsed = JSON.parse(body) as { detail?: unknown; error?: unknown };
    return parsed.detail ?? parsed.error;
  } catch {
    return body;
  }
}

/** The usual wording of a refused call; RpgLiveDataStatus reads the status back from it. */
export function refusalMessage(status: number, detail: unknown): string {
  const said = typeof detail === 'string' ? detail : JSON.stringify(detail);
  return `Omnix API request failed with status ${status}${said ? `: ${said}` : ''}`;
}

export const refusedRequest: Refusal = (status, body) => new Error(refusalMessage(status, refusalDetail(body)));

/** One call to the gateway: its JSON answer, or the error `refusal` makes of what the server said. */
export async function rpgRequest<T>(path: string, init?: RequestInit, refusal: Refusal = refusedRequest): Promise<T> {
  const response = await pipelineFetch(path, init);
  const body = await response.text();
  if (!response.ok) throw refusal(response.status, body);
  return (body ? JSON.parse(body) : {}) as T;
}

export function jsonInit(method: 'POST' | 'PATCH' | 'PUT' | 'DELETE', body: object): RequestInit {
  return { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
}
