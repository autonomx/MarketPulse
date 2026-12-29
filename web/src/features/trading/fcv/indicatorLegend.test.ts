import { describe, expect, it } from 'vitest';
import type { IndicatorOutput } from '../indicators/coreIndicators';
import { legendIndicatorColor, legendIndicatorSource, legendPlotValues } from './indicatorLegend';

const t = (hour: number) => `2026-12-10T${String(hour).padStart(2, '0')}:00:00Z`;
const seconds = (hour: number) => Date.UTC(2026, 11, 10, hour) / 1_000;

const outputs: IndicatorOutput[] = [
  { key: 'script-abc:p0', title: 'Fast', pane: 0, kind: 'line', color: '#ff0000', points: [{ time: t(1), value: 10.123 }, { time: t(2), value: 11.5 }] },
  { key: 'script-abc:p1', title: 'Slow', pane: 0, kind: 'line', precision: 3, points: [{ time: t(2), value: 9 }] },
  { key: 'script-abc:f0', title: 'Band', pane: 0, kind: 'fill', valuesInStatusLine: false, points: [{ time: t(2), value: 1 }] },
  { key: 'script-abc:up', title: 'Up', pane: 0, kind: 'line', render: 'markers', points: [{ time: t(2), value: 1 }] },
  { key: 'script-other:p0', title: 'Other', pane: 0, kind: 'line', points: [{ time: t(2), value: 1 }] },
  { key: 'rsi:14', title: 'RSI 14', pane: 1, kind: 'line', points: [] },
];

describe("the indicator legend in FirstChartView's look (FCV-4)", () => {
  it("colours a row by its line, else by FirstChartView's colour for the study", () => {
    expect(legendIndicatorColor('script-abc', outputs)).toBe('#ff0000');
    expect(legendIndicatorColor('rsi', outputs)).toBe('#8b5cf6');
    expect(legendIndicatorColor('sma', [])).toBe('#d9a126');
    expect(legendIndicatorColor('atr', [])).toBeUndefined();
  });

  it('names the price an average reads', () => {
    expect(legendIndicatorSource({ id: 'sma', source: null })).toBe('close');
    expect(legendIndicatorSource({ id: 'rsi', source: null })).toBeNull();
    expect(legendIndicatorSource({ id: 'ema', source: { indicatorId: 'rsi', outputKey: 'rsi:14' } as never })).toBeNull();
  });

  it("shows a script's plot values at the crosshair, or the latest, as FirstChartView's script rows do", () => {
    expect(legendPlotValues('script-abc', outputs, null).map((plot) => [plot.title, plot.value])).toEqual([['Fast', '11.5'], ['Slow', '9.000']]);
    expect(legendPlotValues('script-abc', outputs, seconds(1)).map((plot) => plot.value)).toEqual(['10.12', '—']);
    expect(legendPlotValues('script-abc', outputs, seconds(1))[0].color).toBe('#ff0000');
  });
});
