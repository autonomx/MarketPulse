import { useState } from 'react';

export type PriceTickDirection = 'up' | 'down' | 'flat';

/** The last price a cell showed, and whether the latest move took it up or down. */
export type PriceTick = {
  instrumentId: string;
  value: number | null;
  previous: number | null;
  direction: PriceTickDirection;
  /** Counts moves, so each one restarts the flash. 0 until the price first moves. */
  sequence: number;
};

/**
 * FirstChartView's price tick (FCV-6): a new price that differs from the last one the cell
 * showed for the same instrument flashes the cell green or red. A first price, a missing one
 * or a change of instrument never flashes.
 */
export function nextPriceTick(tick: PriceTick | null, instrumentId: string, value: number | null): PriceTick {
  const usable = value != null && Number.isFinite(value) ? value : null;
  if (!tick || tick.instrumentId !== instrumentId) {
    return { instrumentId, value: usable, previous: null, direction: 'flat', sequence: 0 };
  }
  if (usable == null || usable === tick.value) return tick;
  if (tick.value == null) return { ...tick, value: usable };
  return {
    instrumentId,
    value: usable,
    previous: tick.value,
    direction: usable > tick.value ? 'up' : 'down',
    sequence: tick.sequence + 1,
  };
}

/** The Last cell's text with FirstChartView's tick flash; `display` is the column's formatted price. */
export function TradingWatchlistPrice({ instrumentId, value, display }: { instrumentId: string; value: number | null; display: string }) {
  const [tick, setTick] = useState(() => nextPriceTick(null, instrumentId, value));
  const next = nextPriceTick(tick, instrumentId, value);
  // Derived state: the new number and its flash appear in the same frame.
  if (next !== tick) setTick(next);
  return (
    <span
      key={next.sequence}
      className={`trading-watchlist-last${next.sequence ? ` tick-${next.direction}` : ''}`}
      data-tick-direction={next.direction}
    >
      {display}
    </span>
  );
}
