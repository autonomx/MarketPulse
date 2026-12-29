import { describe, expect, it } from 'vitest';
import type { MarketBar } from '../tradingTypes';
import { barAtChartTime, legendQuote, legendVolume } from './useCrosshairBar';

const bar = (minute: number, open: string, close: string): MarketBar => ({
  start_time: `2026-12-10T12:0${minute}:00+00:00`, open, high: '110', low: '90', close, volume: '1',
} as MarketBar);

const bars = [bar(0, '100', '101'), bar(1, '101', '99'), bar(2, '99', '99'), bar(3, '0', '5')];
const seconds = (minute: number) => Date.UTC(2026, 11, 10, 12, minute) / 1_000;

describe('the crosshair legend', () => {
  it('finds the bar under the crosshair by its time', () => {
    expect(barAtChartTime(bars, seconds(0))).toBe(bars[0]);
    expect(barAtChartTime(bars, seconds(2))).toBe(bars[2]);
    expect(barAtChartTime(bars, seconds(3))).toBe(bars[3]);
  });

  it('finds nothing off the bars, so the legend rests on the latest bar', () => {
    expect(barAtChartTime(bars, seconds(9))).toBeNull();
    expect(barAtChartTime(bars, seconds(0) + 30)).toBeNull();
    expect(barAtChartTime([], seconds(0))).toBeNull();
  });

  it("reads a bar's change as its close less its open, as FirstChartView does", () => {
    expect(legendQuote(bars[0])).toEqual({ change: 1, changePercent: 1.0000000000000009, direction: 'positive' });
    expect(legendQuote(bars[1]).direction).toBe('negative');
    expect(legendQuote(bars[1]).change).toBe(-2);
    expect(legendQuote(bars[2])).toEqual({ change: 0, changePercent: 0, direction: 'positive' });
    expect(legendQuote(bars[3]).changePercent).toBe(0);
  });

  it('writes the volume compactly, as FirstChartView does', () => {
    expect(legendVolume({ ...bars[0], volume: '216.7' } as MarketBar)).toBe('216.7');
    expect(legendVolume({ ...bars[0], volume: '1240000' } as MarketBar)).toBe('1.24M');
    expect(legendVolume({ ...bars[0], volume: null } as unknown as MarketBar)).toBe('—');
  });
});
