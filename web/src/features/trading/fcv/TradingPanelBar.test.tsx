import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TradingPanelBar } from './TradingPanelBar';

afterEach(cleanup);

describe('TradingPanelBar', () => {
  it("opens the paper dock or the strategy tester from FirstChartView's bar", () => {
    const handlers = { onTogglePanel: vi.fn(), onOpenPaper: vi.fn(), onOpenTester: vi.fn() };
    render(<TradingPanelBar panelOpen testerOpen={false} disabled={false} {...handlers} />);
    expect(screen.getByRole('button', { name: 'Trading panel' })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('tab', { name: 'Paper Trading' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: 'Strategy Tester' })).toHaveAttribute('aria-selected', 'false');
    fireEvent.click(screen.getByRole('tab', { name: 'Strategy Tester' }));
    expect(handlers.onOpenTester).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole('button', { name: 'Trading panel' }));
    expect(handlers.onTogglePanel).toHaveBeenCalledOnce();
  });

  it('shows the panel closed when neither view is open', () => {
    render(<TradingPanelBar panelOpen={false} testerOpen={false} disabled={false} onTogglePanel={vi.fn()} onOpenPaper={vi.fn()} onOpenTester={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Trading panel' })).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getAllByRole('tab').every((tab) => tab.getAttribute('aria-selected') === 'false')).toBe(true);
  });
});
