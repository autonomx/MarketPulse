import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { nextPriceTick, TradingWatchlistPrice } from './TradingWatchlistPrice';

describe('watchlist price ticks (FCV-6)', () => {
  it('flashes up or down on each move and never on a first, missing or new-instrument price', () => {
    const first = nextPriceTick(null, 'a', 100);
    expect(first).toMatchObject({ value: 100, direction: 'flat', sequence: 0 });
    expect(nextPriceTick(first, 'a', 100)).toBe(first);
    expect(nextPriceTick(first, 'a', null)).toBe(first);
    const up = nextPriceTick(first, 'a', 101);
    expect(up).toMatchObject({ value: 101, previous: 100, direction: 'up', sequence: 1 });
    expect(nextPriceTick(up, 'a', 99)).toMatchObject({ direction: 'down', sequence: 2 });
    expect(nextPriceTick(up, 'b', 99)).toMatchObject({ instrumentId: 'b', direction: 'flat', sequence: 0 });
    expect(nextPriceTick(nextPriceTick(null, 'a', null), 'a', 5)).toMatchObject({ value: 5, sequence: 0 });
  });

  it('marks the Last cell with the direction of the latest move', () => {
    const view = render(<TradingWatchlistPrice instrumentId="a" value={100} display="100.00" />);
    const cell = () => view.container.querySelector('.trading-watchlist-last');
    expect(cell()).toHaveAttribute('data-tick-direction', 'flat');
    expect(cell()).not.toHaveClass('tick-up');
    view.rerender(<TradingWatchlistPrice instrumentId="a" value={101} display="101.00" />);
    expect(cell()).toHaveClass('tick-up');
    expect(cell()).toHaveTextContent('101.00');
    view.rerender(<TradingWatchlistPrice instrumentId="a" value={100.5} display="100.50" />);
    expect(cell()).toHaveClass('tick-down');
  });
});
