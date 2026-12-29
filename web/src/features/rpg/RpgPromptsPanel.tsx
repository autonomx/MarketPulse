import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api/gateway';
import type { components } from './api/generated';
import './RpgPromptsPanel.css';

type Turn = components['schemas']['RpgModelCallTurnsResponse']['turns'][number];
type Call = components['schemas']['RpgModelCallsResponse']['calls'][number];

const plain = (kind: string) => kind.replaceAll('_', ' ');
const text = (value: unknown) => (typeof value === 'string' ? value : JSON.stringify(value, null, 2));

function outcomeOf(call: Call): string {
  const { outcome, reason } = call.outcome as { outcome?: string; reason?: string };
  return `${outcome ?? 'unknown'}${reason ? `: ${reason}` : ''}`;
}

function Piece({ label, value }: { label: string; value: unknown }) {
  return (
    <details className="rpg-prompts-piece">
      <summary>{label}</summary>
      <pre tabIndex={0}>{text(value)}</pre>
    </details>
  );
}

function ModelCall({ call }: { call: Call }) {
  const request = call.request as { messages?: Array<{ role?: string; content?: unknown }>; keywords?: unknown };
  const parts = call.parts.filter((part) => part.text);
  const facts = [call.route, call.prompt_id ? `${call.prompt_id} v${call.prompt_version}` : '',
    call.latency_ms != null ? `${call.latency_ms} ms` : '',
    call.tokens_in != null ? `${call.tokens_in} in, ${call.tokens_out ?? 0} out` : ''].filter(Boolean);
  return (
    <details className="rpg-prompts-call">
      <summary>{plain(call.kind)} <em>{outcomeOf(call)}</em></summary>
      <p className="rpg-prompts-facts">{facts.join(' · ')}</p>
      <h4>Application request</h4>
      {Array.isArray(request.messages)
        ? request.messages.map((message, index) => <Piece key={index} label={message.role || 'message'} value={message.content} />)
        : <Piece label="request" value={call.request} />}
      {request.keywords ? <Piece label="model settings" value={request.keywords} /> : null}
      {parts.length ? <h4>Its parts</h4> : null}
      {parts.map((part, index) => <Piece key={index} label={plain(part.label)} value={part.text} />)}
      <h4>Reply</h4>
      <pre tabIndex={0}>{text((call.result as { content?: unknown } | null)?.content ?? call.result ?? 'No reply.')}</pre>
    </details>
  );
}

/**
 * The prompt inspector (docs/rpg/design/takes-inspector-pacing-settings.md, part 2): for the workspace's operator, what
 * each model call of the campaign's last turns was sent, what it answered and what the game made of the answer. What
 * the player must not know yet is in it. Every look is audited.
 */
export function RpgPromptsPanel({ sessionId }: { sessionId: string }) {
  const [turns, setTurns] = useState<Turn[] | null>(null);
  const [calls, setCalls] = useState<Record<string, Call[]>>({});
  const [failed, setFailed] = useState(false);
  const opened = useRef(new Set<string>());

  const read = useCallback(async (turnId: string) => {
    const { data } = await api.GET('/api/rpg/sessions/{session_id}/turns/{turn_id}/model-calls', {
      params: { path: { session_id: sessionId, turn_id: turnId } },
    });
    if (data) setCalls((current) => ({ ...current, [turnId]: data.calls as Call[] }));
    else setFailed(true);
  }, [sessionId]);

  const load = useCallback(async () => {
    setFailed(false);
    const { data } = await api.GET('/api/rpg/sessions/{session_id}/model-calls', { params: { path: { session_id: sessionId } } });
    if (data) {
      const listed = new Set(data.turns.map((turn) => turn.turn_id));
      opened.current = new Set([...opened.current].filter((turnId) => listed.has(turnId)));
      setTurns(data.turns as Turn[]);
      // The turns left open are read again; a closed one is read when it is next opened.
      setCalls((current) => Object.fromEntries(Object.entries(current).filter(([turnId]) => opened.current.has(turnId))));
      await Promise.all([...opened.current].map(read));
    } else setFailed(true);
  }, [read, sessionId]);

  useEffect(() => {
    if (sessionId) load().catch(() => setFailed(true));
  }, [load, sessionId]);

  const toggled = (turnId: string, isOpen: boolean) => {
    if (!isOpen) opened.current.delete(turnId);
    else {
      opened.current.add(turnId);
      if (!calls[turnId]) void read(turnId).catch(() => setFailed(true));
    }
  };

  return (
    <section aria-label="Prompts" className="rpg-prompts">
      <p>
        What each model call was sent and answered, for the last turns. It holds what the story has not told yet, and
        every look is noted in the audit trail.
      </p>
      <button className="rpg-secondary-button" onClick={() => void load().catch(() => setFailed(true))} type="button">Refresh</button>
      {failed ? <p role="alert">The calls could not be loaded.</p> : null}
      {turns && !turns.length ? <p>No calls are recorded yet. Only turns played since it was switched on are kept.</p> : null}
      {turns?.map((turn) => (
        <details className="rpg-prompts-turn" key={turn.turn_id}
          onToggle={(event) => toggled(turn.turn_id, event.currentTarget.open)}>
          <summary>
            {turn.revision != null ? `Turn at revision ${turn.revision}` : 'Before the first turn'}
            <span>{turn.calls.map((call) => plain(call.kind)).join(', ')}</span>
          </summary>
          {(calls[turn.turn_id] ?? []).map((call) => <ModelCall call={call} key={call.id} />)}
        </details>
      ))}
    </section>
  );
}
