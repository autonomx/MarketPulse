import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { TradingChartContextMenu } from './TradingChartContextMenu';
import { chartOrderPrefill, contextualOrderType } from './paperTicketRequests';
import { tradingApi } from './tradingApi';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const menu = (order: Parameters<typeof TradingChartContextMenu>[0]['order'], price = 100) => (
  <TradingChartContextMenu
    point={{ x: 0, y: 0, price } as never} instrumentId={null} symbol="BTCUSDT" indicatorContext={false} drawingCount={0} indicatorCount={0}
    cursorLocked={false} tableVisible={false} onClose={vi.fn()} onReset={vi.fn()} onCopyPrice={vi.fn()} onPastePrice={vi.fn()} onAddAlert={null}
    order={order}
    onToggleCursor={vi.fn()} onToggleTable={vi.fn()} onObjectTree={vi.fn()} onApplyTemplate={vi.fn()} onRemoveDrawings={vi.fn()}
    onRemoveIndicators={vi.fn()} onSettings={vi.fn()}
  />
);

describe("the chart menu's order items (FCV-3)", () => {
  it('names an order a limit or a stop against the last price, as FirstChartView does', () => {
    expect(contextualOrderType('buy', 90, 100)).toBe('limit');
    expect(contextualOrderType('buy', 110, 100)).toBe('stop');
    expect(contextualOrderType('sell', 110, 100)).toBe('limit');
    expect(contextualOrderType('sell', 90, 100)).toBe('stop');
    expect(contextualOrderType('buy', 110, null)).toBe('limit');
  });

  it('pre-fills the ticket at the price, never with a price that cannot be one', () => {
    expect(chartOrderPrefill('crypto:BTCUSDT', 'buy', 110, 100)).toEqual({
      instrumentId: 'crypto:BTCUSDT', side: 'buy', orderType: 'stop', entry: 110, stop: null, target: null, quantity: null, source: 'chart',
    });
    expect(chartOrderPrefill('crypto:BTCUSDT', 'sell', 0, 100)).toBeNull();
    expect(chartOrderPrefill('crypto:BTCUSDT', 'sell', Number.NaN, 100)).toBeNull();
  });

  it('offers sell, buy and add order at the price, and hands each to the ticket', () => {
    vi.spyOn(tradingApi, 'documents').mockResolvedValue([]);
    const onOrder = vi.fn();
    const onAddOrder = vi.fn();
    render(menu({ lastPrice: 100, onOrder, onAddOrder }, 110));
    fireEvent.click(screen.getByRole('menuitem', { name: /Sell BTCUSDT @ 110 limit/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Buy BTCUSDT @ 110 stop/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Add order on BTCUSDT at 110…/ }));
    expect(onOrder.mock.calls).toEqual([['sell'], ['buy']]);
    expect(onAddOrder).toHaveBeenCalledOnce();
  });

  it('has no order items off the chart prices', () => {
    vi.spyOn(tradingApi, 'documents').mockResolvedValue([]);
    render(menu(null));
    expect(screen.queryByRole('menuitem', { name: /Sell BTCUSDT/ })).toBeNull();
    expect(screen.queryByRole('menuitem', { name: /Add order/ })).toBeNull();
  });
});
