import { afterEach, describe, expect, it, vi } from 'vitest';

import { DESKTOP_COMPANION_DELIVERY_REQUEST_EVENT, emitOmnixEvent } from '../../../events/bus';
import { companionInitiativeArbiter } from './companion-initiative-arbiter';
import {
  decideDesktopCompanionDelivery,
  initializeDesktopCompanionDeliveryController,
  parseDesktopCompanionSse,
  type DesktopCompanionDeliveryRequest,
} from './desktop-companion-delivery';
import { recordDesktopComment, resetDesktopCommentHistoryForTests } from './desktop-companion-comment-history';
import { INITIAL_LIVE_CONVERSATION_RUNTIME_STATE, liveConversationStore, type LiveConversationRuntimeState } from './live-conversation-store';

const request: DesktopCompanionDeliveryRequest = {
  sessionId: 'chat-1',
  observationId: 'obs-1',
  groundingIds: ['obs-1'],
  stateSummary: 'Current scene: inventory',
  priority: 'normal',
  presentation: 'text',
  expiresAtMs: 20_000,
};

function runtime(patch: Partial<LiveConversationRuntimeState> = {}): LiveConversationRuntimeState {
  return {
    ...INITIAL_LIVE_CONVERSATION_RUNTIME_STATE,
    sessionId: 'chat-1',
    ...patch,
  };
}

describe('desktop companion delivery arbitration', () => {
  it('delivers fresh text candidates without requiring auto-speech', () => {
    expect(decideDesktopCompanionDelivery(request, runtime(), {
      nowMs: 10_000,
      requestInFlight: false,
    })).toEqual({ action: 'deliver', reason: 'desktop_candidate_eligible' });

    expect(decideDesktopCompanionDelivery(request, runtime(), {
      nowMs: 20_000,
      requestInFlight: false,
    })).toEqual({ action: 'suppress', reason: 'candidate_stale' });
  });

  it('waits while the user or assistant owns the floor', () => {
    const user = runtime({
      conversation: {
        ...INITIAL_LIVE_CONVERSATION_RUNTIME_STATE.conversation,
        floorOwner: 'user',
        userTurn: 'speaking',
      },
    });
    const assistant = runtime({
      conversation: {
        ...INITIAL_LIVE_CONVERSATION_RUNTIME_STATE.conversation,
        floorOwner: 'assistant',
        assistantTurn: 'speaking',
        delivery: 'audio_started',
      },
    });

    expect(decideDesktopCompanionDelivery(request, user, {
      nowMs: 10_000, requestInFlight: false,
    }).reason).toBe('user_floor_active');
    expect(decideDesktopCompanionDelivery(request, assistant, {
      nowMs: 10_000, requestInFlight: false,
    }).reason).toBe('assistant_busy');
  });

  it('does not compete with existing social initiative or barge-in', () => {
    const initiative = runtime({
      conversation: {
        ...INITIAL_LIVE_CONVERSATION_RUNTIME_STATE.conversation,
        initiative: 'prompting',
      },
    });
    const bargeIn = runtime({
      conversation: {
        ...INITIAL_LIVE_CONVERSATION_RUNTIME_STATE.conversation,
        bargeIn: 'confirming',
      },
    });

    expect(decideDesktopCompanionDelivery(request, initiative, {
      nowMs: 10_000, requestInFlight: false,
    }).reason).toBe('social_initiative_active');
    expect(decideDesktopCompanionDelivery(request, bargeIn, {
      nowMs: 10_000, requestInFlight: false,
    }).reason).toBe('barge_in_active');
  });
});

describe('desktop companion proactive SSE', () => {
  it('parses the shared live-call stream and preserves critical purpose', () => {
    const parsed = parseDesktopCompanionSse([
      'data: {"type":"initiative","turn_id":"desktop:one"}',
      '',
      'data: {"type":"text_chunk","text":"Watch that health bar."}',
      '',
      'data: {"type":"complete","content":"Watch that health bar.","metadata":{"turn_id":"desktop:one","purpose":"desktop_critical"}}',
      '',
    ].join('\n'));

    expect(parsed).toEqual({
      turnId: 'desktop:one',
      content: 'Watch that health bar.',
      purpose: 'desktop_critical',
    });
  });
});

describe('desktop companion lease', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    resetDesktopCommentHistoryForTests();
  });

  it.each([
    { quoteRecentRemarks: undefined, quoted: true },
    // A game's remark is not shown the list (forefront replay 2026-11-28: the model echoed it), yet a repeat still drops.
    { quoteRecentRemarks: false, quoted: false },
  ])('gives the server lease back at once when a remark repeats a recent one (quote $quoteRecentRemarks)', async ({
    quoteRecentRemarks,
    quoted,
  }) => {
    // Game replay (2026-11-28): a remark dropped as a repeat held every later one off until the lease's 90 s TTL.
    const calls: Array<{ path: string; summary: string | null; body: unknown }> = [];
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const raw = typeof input === 'string' || input instanceof URL ? input.toString() : input.url;
      const url = new URL(raw, window.location.origin);
      const path = url.pathname;
      const text = typeof init?.body === 'string' ? init.body : input instanceof Request ? await input.clone().text() : '';
      calls.push({ path, summary: url.searchParams.get('state_summary'), body: text ? JSON.parse(text) : null });
      if (path.endsWith('/live-call/greeting/stream')) {
        return new Response([
          { type: 'initiative', turn_id: 'desktop:again' },
          { type: 'complete', content: 'Truck has guts, just like that sign.' },
        ].map((event) => `data: ${JSON.stringify(event)}

`).join(''), { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
      }
      return new Response(JSON.stringify({ released: true }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }));
    liveConversationStore.reset();
    companionInitiativeArbiter.reset();
    recordDesktopComment('chat-1', 'Truck has guts, just like that sign.');
    const dispose = initializeDesktopCompanionDeliveryController();
    try {
      emitOmnixEvent(DESKTOP_COMPANION_DELIVERY_REQUEST_EVENT, {
        ...request,
        expiresAtMs: Date.now() + 10_000,
        ...(quoteRecentRemarks === undefined ? {} : { quoteRecentRemarks }),
      });

      await vi.waitFor(() => expect(calls.map((call) => call.path)).toContain('/api/chat/sessions/chat-1/live-conversation/proactive/release'));
      expect(calls.find((call) => call.path.endsWith('/proactive/release'))?.body).toEqual({ turn_id: 'desktop:again' });
      expect(calls.some((call) => call.path.endsWith('/proactive/delivery'))).toBe(false);
      const summary = calls.find((call) => call.path.endsWith('/live-call/greeting/stream'))?.summary ?? '';
      expect(summary.startsWith('Current scene: inventory')).toBe(true);
      expect(summary.includes('Your recent remarks')).toBe(quoted);
    } finally {
      dispose();
    }
  });
});
