import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TradingChartCountSelect } from './TradingChartLayoutPicker';

afterEach(cleanup);

describe('TradingChartCountSelect', () => {
  it("sets the number of charts outside FirstChartView's layout button", () => {
    const onSetChartCount = vi.fn();
    render(<TradingChartCountSelect chartCount={2} maximumChartCount={4} onSetChartCount={onSetChartCount} />);
    const select = screen.getByRole('combobox', { name: 'Number of charts' });
    expect(select).toHaveValue('2');
    expect(Array.from((select as HTMLSelectElement).options).map((option) => option.text)).toEqual(['1 chart', '2 charts', '3 charts', '4 charts']);
    fireEvent.change(select, { target: { value: '3' } });
    expect(onSetChartCount).toHaveBeenCalledWith(3);
  });
});
