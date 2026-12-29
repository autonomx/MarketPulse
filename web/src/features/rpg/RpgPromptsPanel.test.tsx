import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RpgPromptsPanel } from './RpgPromptsPanel';

const CALL = {
  id: 3, kind: 'gm_direction', prompt_id: 'rpg.game_master.direction', prompt_version: '9', route: 'claude_cli',
  request: { messages: [{ role: 'system', content: 'You direct.' }, { role: 'user', content: 'PACING idle' }] },
  parts: [{ label: 'why_now', text: 'PACING idle' }], result: { content: '{"beats": []}' },
  outcome: { outcome: 'refused', reason: 'no beat allowed' }, latency_ms: 900, tokens_in: 10, tokens_out: 4,
  created_at: '2026-12-18T10:00:00',
};

describe('RpgPromptsPanel', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it('lists the last turns with their calls and opens one to its request, parts, reply and outcome', async () => {
    const asked: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'object' && 'url' in input ? input.url : String(input);
      asked.push(new URL(url, 'http://localhost').pathname);
      const body = asked.at(-1)?.includes('/turns/')
        ? { ok: true, session_id: 'campaign:test', turn_id: 'interaction:4', calls: [CALL] }
        : { ok: true, session_id: 'campaign:test', turns: [{ turn_id: 'interaction:4', revision: 4,
          calls: [{ id: 3, kind: 'gm_direction', outcome: 'refused', latency_ms: 900 }] }] };
      return new Response(JSON.stringify(body), { status: 200 });
    }));
    render(<RpgPromptsPanel sessionId="campaign:test" />);

    const turn = (await screen.findByText(/Turn at revision 4/)).closest('details') as HTMLDetailsElement;
    expect(screen.queryByText('PACING idle')).not.toBeInTheDocument();
    turn.open = true;
    fireEvent(turn, new Event('toggle'));

    await waitFor(() => expect(screen.getByText('refused: no beat allowed')).toBeInTheDocument());
    expect(screen.getAllByText('PACING idle')).toHaveLength(2); // the message, and the part that explains it
    expect(screen.getByText('{"beats": []}')).toBeInTheDocument();
    expect(asked).toHaveLength(2);
    expect(decodeURIComponent(asked[1])).toContain('/turns/interaction:4/model-calls');

    fireEvent.click(screen.getByRole('button', { name: 'Refresh' })); // the open turn is read again, not emptied
    await waitFor(() => expect(asked).toHaveLength(4));
    expect(screen.getByText('refused: no beat allowed')).toBeInTheDocument();
  });

  it('opens the calls made before the first turn', async () => {
    const asked: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      asked.push(new URL(typeof input === 'object' && 'url' in input ? input.url : String(input), 'http://localhost').pathname);
      return new Response(JSON.stringify(asked.at(-1)?.includes('/turns/')
        ? { ok: true, session_id: 'campaign:test', turn_id: 'before-the-first-turn', calls: [CALL] }
        : { ok: true, session_id: 'campaign:test', turns: [{ turn_id: 'before-the-first-turn', revision: null,
          calls: [{ id: 3, kind: 'gm_area', outcome: 'refused', latency_ms: 900 }] }] }), { status: 200 });
    }));
    render(<RpgPromptsPanel sessionId="campaign:test" />);
    const turn = (await screen.findByText(/Before the first turn/)).closest('details') as HTMLDetailsElement;
    turn.open = true;
    fireEvent(turn, new Event('toggle'));
    await waitFor(() => expect(screen.getByText('refused: no beat allowed')).toBeInTheDocument());
    expect(asked[1]).toContain('/turns/before-the-first-turn/model-calls');
  });
});
