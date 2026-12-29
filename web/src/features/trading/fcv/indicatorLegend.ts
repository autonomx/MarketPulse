import type { CoreIndicatorInstance, IndicatorOutput } from '../indicators/coreIndicators';
import { FCV_INDICATOR_COLORS } from './theme';

/**
 * The colour of an indicator's legend row, as FirstChartView colours it (FCV-4): its first drawn line's colour, else
 * FirstChartView's colour for the study, else none (the legend's text colour).
 */
export function legendIndicatorColor(id: string, outputs: readonly IndicatorOutput[]): string | undefined {
  const drawn = outputs.find((output) => output.key.split(':', 1)[0] === id && output.kind !== 'background' && output.visible !== false && output.color);
  if (drawn?.color) return drawn.color;
  return (FCV_INDICATOR_COLORS as Record<string, string>)[id];
}

/** The price an average reads, after its name and inputs ("SMA 20 close"): the close unless it reads another output. */
export function legendIndicatorSource(indicator: Pick<CoreIndicatorInstance, 'id' | 'source'>): string | null {
  if (!['sma', 'ema', 'bollinger'].includes(indicator.id)) return null;
  return indicator.source ? null : 'close';
}

export type LegendPlotValue = { key: string; title: string; color?: string; value: string };

const PLOT_VALUE = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });

/**
 * A script indicator's plot values in its legend row, as FirstChartView's script rows show them (FCV-4): each line or
 * column plot the script shows in the status line, at the bar under the crosshair (`time`, epoch seconds) or its
 * latest value; a dash for a bar the plot has no value on.
 */
export function legendPlotValues(id: string, outputs: readonly IndicatorOutput[], time: number | null): LegendPlotValue[] {
  return outputs
    .filter((output) => output.key.split(':', 1)[0] === id && (output.kind === 'line' || output.kind === 'histogram')
      && output.render !== 'markers' && output.visible !== false && output.valuesInStatusLine !== false)
    .map((output) => {
      const point = time === null
        ? output.points.at(-1)
        : output.points.find((item) => Math.floor(Date.parse(item.time) / 1_000) === time);
      const format = output.precision === null || output.precision === undefined
        ? PLOT_VALUE
        : new Intl.NumberFormat('en-US', { minimumFractionDigits: output.precision, maximumFractionDigits: output.precision });
      const value = point && Number.isFinite(point.value) ? format.format(point.value) : '—';
      return { key: output.key, title: output.title, color: point?.color ?? output.color, value };
    });
}
