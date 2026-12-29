import { afterEach, describe, expect, it, vi } from 'vitest';
import { chartLegendName, chartLegendVenue, comparisonBars, convertedPrice } from './tradingChartPanelModel';
import { tradingApi } from './tradingApi';
import type { BarsResponse } from './tradingTypes';

describe('comparison bars', () => {
  afterEach(() => vi.restoreAllMocks());

  it('asks for the same clock-aligned buckets as the main chart', async () => {
    const bars = vi.spyOn(tradingApi, 'bars').mockResolvedValue({ bars: [], instrument: { instrument_id: 'equity:NASDAQ:AAPL' } } as unknown as BarsResponse);
    await comparisonBars('equity:NASDAQ:AAPL', '7m', 500, false);
    expect(bars).toHaveBeenCalledWith('equity:NASDAQ:AAPL', '7m', 500, undefined, { alignment: 'clock', extendedHours: false });
  });
});

describe('convertedPrice (FCV-7)', () => {
  it('keeps two decimals in the legend, as the price axis shows them, and finer prices to their precision', () => {
    expect(convertedPrice('52436.7', 1)).toBe((52436.7).toLocaleString(undefined, { minimumFractionDigits: 2 }));
    expect(convertedPrice(71190, 1)).toMatch(/71.190[.,]00$/);
    expect(convertedPrice('10', 1)).toMatch(/^10[.,]00$/);
    expect(convertedPrice('1.08345', 1)).toMatch(/^1[.,]0835$/);
    expect(convertedPrice('0.000123', 1)).toMatch(/^0[.,]000123$/);
    expect(convertedPrice('2', 0.5)).toMatch(/^1[.,]00$/);
    expect(convertedPrice('abc', 1)).toBe('—');
  });
});

describe("the legend's name and venue, as FirstChartView's", () => {
  it('names a crypto pair by its coin and quote, and keeps a name of its own otherwise', () => {
    const btc = { display_symbol: 'BTCUSDT', asset_class: 'crypto', base_currency: 'BTC', quote_currency: 'USDT' };
    expect(chartLegendName(btc, 'BTCUSDT')).toBe('Bitcoin / USDT');
    expect(chartLegendName({ ...btc, base_currency: 'PEPE', display_symbol: 'PEPEUSDT' }, 'PEPEUSDT')).toBe('PEPE / USDT');
    expect(chartLegendName({ display_symbol: 'AAPL', name: 'Apple Inc.', asset_class: 'equity' }, 'AAPL')).toBe('Apple Inc.');
    expect(chartLegendName({ display_symbol: 'SPY', name: 'SPY', asset_class: 'etf' }, 'SPY')).toBe('SPY');
    expect(chartLegendName(undefined, 'crypto:BINANCE:spot:BTC-USDT')).toBe('crypto:BINANCE:spot:BTC-USDT');
  });

  it('writes long venue codes as names and keeps short ones', () => {
    expect(chartLegendVenue('BINANCE')).toBe('Binance');
    expect(chartLegendVenue('NASDAQ')).toBe('Nasdaq');
    expect(chartLegendVenue('NYSE')).toBe('NYSE');
    expect(chartLegendVenue('Kraken')).toBe('Kraken');
  });
});
