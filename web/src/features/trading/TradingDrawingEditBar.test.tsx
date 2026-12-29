import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { TradingDrawing } from './drawings/drawingCommands';
import { DEFAULT_DRAWING_TOOL_SETTINGS } from './drawings/drawingToolSettings';
import { TradingDrawingEditBar } from './TradingDrawingEditBar';
import { keepsDrawingSelection } from './useTradingChartPanelLifecycle';
import type { TradingChartPanelModel } from './useTradingChartPanel';

const drawing: TradingDrawing = {
  drawingId: 'd1',
  instrumentId: 'BTC',
  toolType: 'trend-line',
  points: [{ time: '2026-12-12T00:00:00.000Z', price: 100 }, { time: '2026-12-12T00:05:00.000Z', price: 110 }],
  style: { color: '#2962ff', lineWidth: 2, lineStyle: 'solid' },
  selected: true,
  revision: 1,
};

function renderBar(overrides: Partial<TradingDrawing> = {}, model: Partial<TradingChartPanelModel> = {}) {
  const drawings = { updateSelected: vi.fn(), removeSelected: vi.fn(), clone: vi.fn(), select: vi.fn() };
  const ws = {
    active: true, drawingTool: 'cursor', interval: '1m', drawingToolSettings: { ...DEFAULT_DRAWING_TOOL_SETTINGS },
    selectedDrawing: { ...drawing, ...overrides }, drawings, ...model,
  } as unknown as TradingChartPanelModel;
  render(<TradingDrawingEditBar ws={ws} />);
  return drawings;
}

describe('the selected drawing\'s floating bar (FCV-5)', () => {
  it('names the drawing and sets FirstChartView\'s swatch colours', () => {
    const drawings = renderBar();
    expect(screen.getByRole('toolbar', { name: 'Selected drawing' })).toHaveTextContent('Trendline');
    expect(screen.getByRole('button', { name: 'Set drawing color #2962ff' })).toHaveAttribute('aria-pressed', 'true');
    // A press on the bar keeps the drawing selected (the chart deselects on any other press).
    expect(keepsDrawingSelection(screen.getByRole('button', { name: 'Set drawing color #f23645' }))).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Set drawing color #f23645' }));
    expect(drawings.updateSelected).toHaveBeenCalledWith({ style: { color: '#f23645', lineWidth: 2, lineStyle: 'solid' } });
  });

  it('duplicates in place, deletes, deselects, locks and hides', () => {
    const drawings = renderBar();
    fireEvent.click(screen.getByRole('button', { name: 'Duplicate selected drawing' }));
    expect(drawings.clone).toHaveBeenCalledWith(['d1'], drawing.points[0], drawing.points[0]);
    fireEvent.click(screen.getByRole('button', { name: 'Delete selected drawings' }));
    expect(drawings.removeSelected).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Lock drawing' }));
    expect(drawings.updateSelected).toHaveBeenCalledWith({ locked: true });
    fireEvent.click(screen.getByRole('button', { name: 'Hide drawing' }));
    expect(drawings.updateSelected).toHaveBeenCalledWith({ hidden: true });
    fireEvent.click(screen.getByRole('button', { name: 'Deselect drawing' }));
    expect(drawings.select).toHaveBeenCalledWith(null);
  });

  it('edits a text tool\'s text; a locked drawing keeps its colour and stays', () => {
    const drawings = renderBar({ toolType: 'text', text: 'Hello', locked: true });
    expect(screen.getByRole('textbox', { name: 'Drawing text' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Set drawing color #089981' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Delete selected drawings' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Unlock drawing' }));
    expect(drawings.updateSelected).toHaveBeenCalledWith({ locked: false });
  });

  it('shows only for the active chart while the cursor is the tool', () => {
    renderBar({}, { drawingTool: 'trend-line' } as Partial<TradingChartPanelModel>);
    expect(screen.queryByRole('toolbar', { name: 'Selected drawing' })).toBeNull();
  });
});
