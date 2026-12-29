import { describe, expect, it } from 'vitest';
import type { TradingChartAdapter } from '../chart/chartAdapter';
import { pointAt, testBarSeries, testProjector } from '../../../test/drawingTools';
import { magnetPoint, WEAK_MAGNET_REACH } from './drawingPointer';
import { loadDrawingToolSettings } from './drawingToolSettings';

// Bars from `testBarSeries`: open 100, high 101, low 99, close 100; y = 1000 - price.
const adapter = { drawingBars: () => testBarSeries(10), projectDrawingPoint: testProjector } as unknown as TradingChartAdapter;

describe('FirstChartView\'s magnet (FCV-5)', () => {
  it('strong pulls the anchor to the bar\'s nearest open, high, low or close', () => {
    const time = pointAt(3, 0).time;
    expect(magnetPoint(adapter, time, 850, 'strong')).toEqual({ price: 101, y: 899 });
    expect(magnetPoint(adapter, time, 950, 'strong')).toEqual({ price: 99, y: 901 });
  });

  it('weak pulls only near a price; off and times between bars never pull', () => {
    const time = pointAt(3, 0).time;
    expect(magnetPoint(adapter, time, 899 - WEAK_MAGNET_REACH + 1, 'weak')).toEqual({ price: 101, y: 899 });
    expect(magnetPoint(adapter, time, 850, 'weak')).toBeNull();
    expect(magnetPoint(adapter, time, 899, 'off')).toBeNull();
    expect(magnetPoint(adapter, new Date(Date.parse(time) + 30_000).toISOString(), 899, 'strong')).toBeNull();
  });

  it('is remembered, and an unknown stored value reads as off', () => {
    window.localStorage.setItem('omnix.trading.drawing-tool-settings', JSON.stringify({ magnet: 'weak' }));
    expect(loadDrawingToolSettings().magnet).toBe('weak');
    window.localStorage.setItem('omnix.trading.drawing-tool-settings', JSON.stringify({ magnet: 'sticky' }));
    expect(loadDrawingToolSettings().magnet).toBe('off');
    window.localStorage.clear();
  });
});
