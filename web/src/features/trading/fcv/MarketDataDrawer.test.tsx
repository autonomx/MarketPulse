import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { DatasetProvenance, ProviderBinding } from '../tradingTypes';
import { publishActiveChartFeed, pullHistoryPlan, resetActiveChartFeed, type ActiveChartFeed } from './activeChartFeed';
import { fallbackNote, freshnessLabel, MarketDataDrawer, providerName, streamDescription } from './MarketDataDrawer';

const binding = (id: string, provider: string, patch: Partial<ProviderBinding> = {}) => ({
  binding_id: id, provider, provider_symbol: 'BTCUSDT', instrument_id: 'crypto:BINANCE:spot:BTC-USDT', feed_type: 'websocket_and_rest',
  is_official_api: true, usage_scope: 'personal_local', realtime_scope: 'websocket', delay_seconds: 0, supported_intervals: ['1h'],
  adjustment_capabilities: [], ...patch,
}) as unknown as ProviderBinding;

const binance = binding('binance-spot', 'binance');
const coinbase = binding('coinbase-spot', 'coinbase', { is_official_api: false });

const provenance = (patch: Partial<DatasetProvenance> = {}): DatasetProvenance => ({
  as_of: '2026-12-12T10:00:00Z', cached: false, dataset_fingerprint: 'abc', delay_seconds: 0, fallback_reason: null,
  freshness_mode: 'live', history_complete: false, instrument_id: 'crypto:BINANCE:spot:BTC-USDT', received_at: '2026-12-12T10:00:00Z',
  requested_binding: 'binance-spot', resolved_binding: 'binance-spot', ...patch,
});

function feedOf(patch: Partial<ActiveChartFeed>): ActiveChartFeed {
  return {
    status: 'live', error: null, binding: binance, provenance: provenance(), barCount: 1200, earliest: '2026-11-01T00:00:00Z',
    latest: '2026-12-12T09:00:00Z', historyLimit: 1000, loading: false, pullHistory: null, ...patch,
  };
}

const hourly = (count: number, endMs: number) => Array.from({ length: count }, (_, index) => ({
  start_time: new Date(endMs - (count - 1 - index) * 3_600_000).toISOString(),
}));

afterEach(() => {
  cleanup();
  act(() => resetActiveChartFeed());
});

describe('MarketDataDrawer helpers', () => {
  it('names feeds as the legend names venues', () => {
    expect(providerName('binance')).toBe('Binance');
    expect(providerName('BINANCE')).toBe('Binance');
    expect(providerName('NYSE')).toBe('NYSE');
  });

  it("describes the chart's stream", () => {
    expect(streamDescription('live', null)).toBe('Streaming live');
    expect(streamDescription('error', 'socket closed')).toBe('Feed error: socket closed');
    expect(streamDescription('closed', null)).toBe('Offline');
  });

  it('reads freshness from the provenance', () => {
    expect(freshnessLabel(null)).toBe('Loading');
    expect(freshnessLabel(provenance())).toBe('Real-time');
    expect(freshnessLabel(provenance({ freshness_mode: 'delayed', delay_seconds: 900, cached: true }))).toBe('Delayed · delayed 15 min · from cache');
  });

  it('explains a fallback feed', () => {
    expect(fallbackNote(provenance(), [binance])).toBeNull();
    expect(fallbackNote(provenance({ resolved_binding: 'coinbase-spot', fallback_reason: 'Binance is unreachable' }), [binance, coinbase]))
      .toBe('The chart asked for Binance and was served by Coinbase: Binance is unreachable');
  });

  it("plans a history pull with the chart's go-to-date plan", () => {
    const end = Date.parse('2026-12-12T00:00:00Z');
    const bars = hourly(1000, end);
    expect(pullHistoryPlan(bars, end - 10 * 86_400_000, 1000, false, 'UTC')).toEqual({ limit: null, message: 'That period is already loaded.' });
    expect(pullHistoryPlan(bars, end - 90 * 86_400_000, 1000, false, 'UTC').limit).toBeGreaterThan(1000);
    expect(pullHistoryPlan(bars, end - 90 * 86_400_000, 1000, true, 'UTC').message).toMatch(/^No earlier history exists/);
  });
});

describe('MarketDataDrawer', () => {
  const renderDrawer = (overrides: Partial<Parameters<typeof MarketDataDrawer>[0]> = {}) => {
    const props = {
      bindings: [binance, coinbase], selectedBindingId: 'binance-spot', onSelectBinding: vi.fn(), onSymbolSearch: vi.fn(),
      onOpenSettings: vi.fn(), onClose: vi.fn(), ...overrides,
    };
    render(<MarketDataDrawer {...props} />);
    return props;
  };

  it("describes the active chart's feed and its loaded history", () => {
    act(() => publishActiveChartFeed(feedOf({})));
    renderDrawer();
    const dialog = screen.getByRole('dialog', { name: 'Market data information' });
    expect(dialog).toHaveTextContent('Data source · Binance');
    expect(dialog).toHaveTextContent('through a WebSocket stream, with REST for history, by its official API');
    expect(dialog).toHaveTextContent('Binance · Streaming live');
    expect(dialog).toHaveTextContent('1,200 candles loaded on chart');
  });

  it("pulls history through the chart and switches the symbol's feed", () => {
    const pullHistory = vi.fn(() => 'Loading up to 2,000 candles…');
    act(() => publishActiveChartFeed(feedOf({ pullHistory })));
    const props = renderDrawer();
    fireEvent.change(screen.getByRole('combobox', { name: 'History period' }), { target: { value: '90' } });
    fireEvent.click(screen.getByRole('button', { name: 'Pull history' }));
    expect(pullHistory).toHaveBeenCalledWith(90);
    expect(screen.getByRole('status')).toHaveTextContent('Loading up to 2,000 candles…');
    fireEvent.change(screen.getByRole('combobox', { name: 'Data feed for this symbol' }), { target: { value: 'coinbase-spot' } });
    expect(props.onSelectBinding).toHaveBeenCalledWith('coinbase-spot');
  });

  it('closes on Escape, Done, and from its links', () => {
    act(() => publishActiveChartFeed(feedOf({})));
    const props = renderDrawer();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    fireEvent.click(screen.getByRole('button', { name: 'Choose exchange listing' }));
    expect(props.onSymbolSearch).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole('button', { name: 'Market data settings' }));
    expect(props.onOpenSettings).toHaveBeenCalledOnce();
    expect(props.onClose).toHaveBeenCalledTimes(3);
  });

  it('says what to do when no feed serves the symbol', () => {
    renderDrawer({ bindings: [], selectedBindingId: null });
    expect(screen.getByRole('dialog')).toHaveTextContent('No connected feed serves this symbol.');
    expect(screen.getByRole('button', { name: 'Pull history' })).toBeDisabled();
  });
});
