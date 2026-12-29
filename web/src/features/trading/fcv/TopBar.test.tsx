import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useTradingCommand } from '../commands/useTradingCommands';
import { publishActiveChartFeed, resetActiveChartFeed, useActiveChartFeed, type ActiveChartFeed } from './activeChartFeed';
import type { ProviderBinding } from '../tradingTypes';
import { scrollTopBarByWheel, TopBarChartActions, TopBarCommand, TopBarFeed, topBarFeedLabel, workspaceSaveLabel } from './TopBar';

const binance = {
  binding_id: 'binance-spot', provider: 'binance', provider_symbol: 'BTCUSDT', instrument_id: 'crypto:BINANCE:spot:BTC-USDT',
  feed_type: 'websocket_and_rest', is_official_api: true, usage_scope: 'personal_local', realtime_scope: 'websocket',
  delay_seconds: 0, supported_intervals: ['1h'], adjustment_capabilities: [],
} as unknown as ProviderBinding;

function feedOf(patch: Partial<ActiveChartFeed>): ActiveChartFeed {
  return {
    status: 'connecting', error: null, binding: binance, provenance: null, barCount: 0, earliest: null, latest: null,
    historyLimit: 1000, loading: false, pullHistory: null, ...patch,
  };
}

afterEach(() => {
  cleanup();
  act(() => resetActiveChartFeed());
});

describe("FirstChartView's top bar", () => {
  it('names the feed as FirstChartView does', () => {
    expect(topBarFeedLabel('live')).toBe('Live');
    expect(topBarFeedLabel('polling')).toBe('Polling');
    expect(topBarFeedLabel('error')).toBe('Feed error');
  });

  it("shows the active chart's stream and opens its market data", () => {
    const onSelectBinding = vi.fn();
    render(<TopBarFeed bindings={[binance]} selected={binance} onSelectBinding={onSelectBinding} onSymbolSearch={vi.fn()} onOpenSettings={vi.fn()} />);
    const feed = screen.getByRole('button', { name: 'Market data: Binance, Connecting' });
    act(() => publishActiveChartFeed(feedOf({ status: 'live' })));
    expect(feed).toHaveTextContent('Live');
    expect(feed).toHaveAttribute('data-stream', 'live');
    fireEvent.click(feed);
    expect(screen.getByRole('dialog', { name: 'Market data information' })).toHaveTextContent('Binance · Streaming live');
  });

  it('says so when no feed serves the symbol', () => {
    render(<TopBarFeed bindings={[]} selected={undefined} onSelectBinding={vi.fn()} onSymbolSearch={vi.fn()} onOpenSettings={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Market data: No feed' })).toHaveTextContent('No feed');
  });

  it('keeps one feed for every reader', () => {
    const { result } = renderHook(() => useActiveChartFeed());
    act(() => publishActiveChartFeed(feedOf({ status: 'replay' })));
    expect(result.current.status).toBe('replay');
  });

  it("runs the active chart's command from its button", () => {
    const addAlert = vi.fn();
    renderHook(() => useTradingCommand('chart.addAlert', addAlert, () => true));
    render(<TopBarCommand command="chart.addAlert" label="Add alert" icon="alarm-plus" text="Alert" />);
    fireEvent.click(screen.getByRole('button', { name: 'Add alert' }));
    expect(addAlert).toHaveBeenCalledOnce();
    expect(screen.getByRole('button', { name: 'Add alert' })).toHaveTextContent('Alert');
  });

  it('toggles focus and opens the journal from the right group', () => {
    const onToggleFocus = vi.fn();
    const onOpenJournal = vi.fn();
    render(<TopBarChartActions focusMode onToggleFocus={onToggleFocus} onOpenJournal={onOpenJournal} />);
    expect(screen.getByRole('button', { name: 'Exit focus' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Exit focus' }));
    fireEvent.click(screen.getByRole('button', { name: 'Trading journal' }));
    expect(onToggleFocus).toHaveBeenCalledOnce();
    expect(onOpenJournal).toHaveBeenCalledOnce();
    expect(screen.getByRole('button', { name: 'Chart settings' })).toBeInTheDocument();
  });

  it('shortens the save state under the layout name', () => {
    expect(workspaceSaveLabel('saved')).toBe('Saved');
    expect(workspaceSaveLabel('saving')).toBe('Saving…');
    expect(workspaceSaveLabel('error')).toBe('Not saved');
  });

  it('turns the wheel into sideways scrolling only while the bar overflows', () => {
    const bar = document.createElement('div');
    Object.defineProperty(bar, 'scrollWidth', { value: 1500 });
    Object.defineProperty(bar, 'clientWidth', { value: 1000 });
    expect(scrollTopBarByWheel(bar, { deltaX: 0, deltaY: 120 })).toBe(true);
    expect(bar.scrollLeft).toBe(120);
    expect(scrollTopBarByWheel(bar, { deltaX: 0, deltaY: -500 })).toBe(true);
    expect(bar.scrollLeft).toBe(0);
    expect(scrollTopBarByWheel(bar, { deltaX: 0, deltaY: -40 })).toBe(false);
    expect(scrollTopBarByWheel(bar, { deltaX: 80, deltaY: 10 })).toBe(false);
    const fitting = document.createElement('div');
    Object.defineProperty(fitting, 'scrollWidth', { value: 900 });
    Object.defineProperty(fitting, 'clientWidth', { value: 1000 });
    expect(scrollTopBarByWheel(fitting, { deltaX: 0, deltaY: 120 })).toBe(false);
  });
});
