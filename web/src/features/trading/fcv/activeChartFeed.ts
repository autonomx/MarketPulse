import { useCallback, useEffect, useSyncExternalStore } from 'react';
import type { DatasetProvenance, MarketBar, ProviderBinding } from '../tradingTypes';
import { MAX_CHART_HISTORY_LIMIT, planGoToDate } from '../tradingChartWorkflow';
import { goToDateUnavailableMessage } from '../useTradingChartPanelWorkflow';
import type { TradingChartPanelModel } from '../useTradingChartPanel';

/**
 * The active chart's market data, for the top bar's feed button and its "Market data information" drawer
 * (FirstChartView's feed button and dialog). The active chart's header publishes it; the top bar reads it.
 */
export type ActiveChartFeed = {
  status: string;
  error: string | null;
  binding: ProviderBinding | null;
  provenance: DatasetProvenance | null;
  barCount: number;
  earliest: string | null;
  latest: string | null;
  historyLimit: number;
  loading: boolean;
  /** Loads the chart's history back to `days` ago and says what happened; null before a chart is active. */
  pullHistory: ((days: number) => string) | null;
};

const EMPTY: ActiveChartFeed = {
  status: 'connecting', error: null, binding: null, provenance: null, barCount: 0, earliest: null, latest: null,
  historyLimit: 0, loading: false, pullHistory: null,
};

let feed = EMPTY;
const listeners = new Set<() => void>();

export function publishActiveChartFeed(next: ActiveChartFeed): void {
  const keys = Object.keys(next) as (keyof ActiveChartFeed)[];
  if (keys.every((key) => Object.is(next[key], feed[key]))) return;
  feed = next;
  for (const listener of listeners) listener();
}

/** Back to nothing published (tests, and a workspace that unmounts). */
export function resetActiveChartFeed(): void {
  publishActiveChartFeed(EMPTY);
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useActiveChartFeed(): ActiveChartFeed {
  return useSyncExternalStore(subscribe, () => feed, () => feed);
}

/** What pulling history back to a time does: the chart's go-to-date plan without the scroll. */
export function pullHistoryPlan(
  bars: readonly Pick<MarketBar, 'start_time'>[],
  targetMs: number,
  historyLimit: number,
  historyComplete: boolean,
  timeZone: string,
): { limit: number | null; message: string } {
  const plan = planGoToDate(bars, { kind: 'instant', time: targetMs }, historyLimit, MAX_CHART_HISTORY_LIMIT, historyComplete);
  if (plan.kind === 'scroll') return { limit: null, message: 'That period is already loaded.' };
  if (plan.kind === 'load-history') return { limit: plan.limit, message: `Loading up to ${plan.limit.toLocaleString('en-US')} candles…` };
  const cause = plan.reason === 'no-earlier' ? (historyComplete ? 'history-complete' : 'feed-limit') : plan.reason;
  return { limit: null, message: goToDateUnavailableMessage(cause, plan.earliest, timeZone) };
}

/** The active chart's header publishes its feed. */
export function usePublishActiveChartFeed(ws: TradingChartPanelModel): void {
  const {
    active, allBarsRef, bars, chartQuery, historyLimit, instrumentId, interval, provenance, resolvedBinding, selectedTimezone,
    setHistoryLimitOverride, streamError, streamStatus,
  } = ws;
  const historyComplete = Boolean(provenance?.history_complete);
  const pullHistory = useCallback((days: number) => {
    const loaded = allBarsRef.current.length > 0 ? allBarsRef.current : bars;
    const { limit, message } = pullHistoryPlan(loaded, Date.now() - days * 86_400_000, historyLimit, historyComplete, selectedTimezone);
    if (limit !== null) setHistoryLimitOverride({ key: `${instrumentId}|${interval}`, limit });
    return message;
  }, [allBarsRef, bars, historyComplete, historyLimit, instrumentId, interval, selectedTimezone, setHistoryLimitOverride]);
  useEffect(() => {
    if (!active) return;
    publishActiveChartFeed({
      status: streamStatus,
      error: streamError,
      binding: resolvedBinding ?? null,
      provenance: provenance ?? null,
      barCount: bars.length,
      earliest: bars[0]?.start_time ?? null,
      latest: bars.at(-1)?.start_time ?? null,
      historyLimit,
      loading: chartQuery.isFetching,
      pullHistory,
    });
  }, [active, bars, chartQuery.isFetching, historyLimit, provenance, pullHistory, resolvedBinding, streamError, streamStatus]);
}
