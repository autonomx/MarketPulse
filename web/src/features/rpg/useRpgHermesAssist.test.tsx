import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getHermesRpgSuggestions } from './api/hermesClient';
import { forgetRpgTurnOffers, recordRpgTurnOffers, resetRpgTurnOffersForTests, type RpgTurnSuggestion } from './rpgTurnOffers';
import type { RpgSessionSummaryPreview } from './rpgUiTypes';
import { useRpgHermesAssist } from './useRpgHermesAssist';

vi.mock('./api/hermesClient', () => ({
  getHermesRouteDecision: vi.fn(async () => ({ ok: false })),
  getHermesRpgSuggestions: vi.fn(async () => ({ ok: true, suggestions: [{ label: 'Check character progress', command: 'check my level', kind: 'progression' }] })),
  readHermesRpgTurn: vi.fn(async () => ({ ok: false })),
}));

const card = (label: string, group: RpgTurnSuggestion['group']): RpgTurnSuggestion => ({ label, command: label, group, quest: '', reason: '', refused: '', reply_to: '', uses: '', catches: '' });

function labels(sceneSuggestions?: RpgTurnSuggestion[]) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  const { result } = renderHook(() => useRpgHermesAssist({
    selectedLiveSessionId: 'c1', selectedSessionSummary: {} as RpgSessionSummaryPreview, quickActions: [], sceneSuggestions,
    latestCompletedTurnJobId: undefined, rpgJobs: [], onJobChanged: async () => undefined,
  }), { wrapper });
  return () => result.current.responseOptions.map((row) => [row.label, row.group ?? '']);
}

describe('what the play screen offers next', () => {
  afterEach(() => resetRpgTurnOffersForTests());

  it('keeps the scene in its menus after a reload, a turn\'s own offers once there is one, and the scene again after an undo', async () => {
    const shown = labels([card('Go to Null Chapel', 'go'), card('Look around', 'more')]);
    await waitFor(() => expect(getHermesRpgSuggestions).toHaveBeenCalled());
    expect(shown()).toEqual([['Go to Null Chapel', 'go'], ['Look around', 'more']]); // not the assistant's flat list
    act(() => recordRpgTurnOffers('c1', { suggestions: [card('Rest', 'more')] }));
    expect(shown()).toEqual([['Rest', 'more']]);
    act(() => forgetRpgTurnOffers('c1'));
    expect(shown()).toEqual([['Go to Null Chapel', 'go'], ['Look around', 'more']]);
  });

  it('falls back to the assistant only when the scene offers nothing', async () => {
    const shown = labels();
    await waitFor(() => expect(shown()).toEqual([['Check character progress', '']]));
  });
});
