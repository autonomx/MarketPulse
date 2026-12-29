import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useTradingCommand } from './commands/useTradingCommands';
import { DEFAULT_DRAWING_TOOL_SETTINGS } from './drawings/drawingToolSettings';
import { loadFavoriteTools, TradingDrawingTools } from './TradingDrawingTools';
import { useTradingStore } from './tradingStore';

afterEach(() => {
  useTradingStore.setState({ drawingToolSettings: { ...DEFAULT_DRAWING_TOOL_SETTINGS }, drawingsHidden: false });
  window.localStorage.clear();
});

const rail = () => screen.getByRole('complementary', { name: 'Chart drawing tools' });

describe('the drawing rail in FirstChartView\'s arrangement (FCV-5)', () => {
  it('a family button places its tool; its chevron lists the family under section headings', () => {
    const onSelect = vi.fn();
    render(<TradingDrawingTools selectedTool="cursor" onSelect={onSelect} />);
    fireEvent.click(within(rail()).getByRole('button', { name: 'Trend line · two clicks' }));
    expect(onSelect).toHaveBeenLastCalledWith('trend-line');

    fireEvent.click(within(rail()).getByRole('button', { name: 'Trend tools' }));
    const menu = screen.getByRole('menu', { name: 'Trend tools' });
    expect(within(menu).getByRole('menuitem', { name: 'Trend line' })).toHaveTextContent('Trendline');
    expect(within(menu).getByText('Lines')).toBeInTheDocument();
    expect(within(menu).getByText('Channels')).toBeInTheDocument();
    expect(within(menu).getByText('Pitchforks')).toBeInTheDocument();
    fireEvent.click(within(menu).getByRole('menuitem', { name: 'Parallel channel' }));
    expect(onSelect).toHaveBeenLastCalledWith('parallel-channel');
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('the family button then places the tool last used from it', () => {
    const onSelect = vi.fn();
    const { rerender } = render(<TradingDrawingTools selectedTool="cursor" onSelect={onSelect} />);
    rerender(<TradingDrawingTools selectedTool="fib-channel" onSelect={onSelect} />);
    const button = within(rail()).getByRole('button', { name: 'Fib channel' });
    expect(button).toHaveAttribute('aria-pressed', 'true');
    rerender(<TradingDrawingTools selectedTool="cursor" onSelect={onSelect} />);
    fireEvent.click(within(rail()).getByRole('button', { name: 'Fib channel' }));
    expect(onSelect).toHaveBeenLastCalledWith('fib-channel');
  });

  it('searches a family and says when nothing matches', () => {
    render(<TradingDrawingTools selectedTool="cursor" onSelect={vi.fn()} />);
    fireEvent.click(within(rail()).getByRole('button', { name: 'Geometric shapes' }));
    fireEvent.click(screen.getByRole('button', { name: 'Search Geometric shapes' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Search Geometric shapes by name' }), { target: { value: 'curve' } });
    const menu = screen.getByRole('menu', { name: 'Geometric shapes' });
    expect(within(menu).getAllByRole('menuitem').map((item) => item.getAttribute('aria-label'))).toEqual(['Curve', 'Double curve']);
    fireEvent.change(screen.getByRole('textbox', { name: 'Search Geometric shapes by name' }), { target: { value: 'zzz' } });
    expect(within(menu).getByText('No tools match this search.')).toBeInTheDocument();
  });

  it('lists the new tools: pin, table, image, post, idea and the anchored volume profile', () => {
    render(<TradingDrawingTools selectedTool="cursor" onSelect={vi.fn()} />);
    fireEvent.click(within(rail()).getByRole('button', { name: 'Annotation tools' }));
    const annotations = screen.getByRole('menu', { name: 'Annotation tools' });
    for (const name of ['Pin', 'Table', 'Image', 'Post', 'Idea']) expect(within(annotations).getByRole('menuitem', { name })).toBeInTheDocument();
    expect(within(annotations).getByText('Content')).toBeInTheDocument();
    fireEvent.click(within(rail()).getByRole('button', { name: 'Forecasting and measurement tools' }));
    expect(within(screen.getByRole('menu', { name: 'Forecasting and measurement tools' })).getByRole('menuitem', { name: 'Anchored volume profile' })).toBeInTheDocument();
  });

  it('stars favourites into the favourites toolbar, and reads the older stored form', () => {
    window.localStorage.setItem('omnix.trading.drawing-tool-favorites', JSON.stringify(['lines:Trend line', 'rectangle', 'not-a-tool']));
    expect(loadFavoriteTools()).toEqual(['trend-line', 'rectangle']);
    const onSelect = vi.fn();
    render(<TradingDrawingTools selectedTool="cursor" onSelect={onSelect} />);
    fireEvent.click(within(rail()).getByRole('button', { name: 'Patterns' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add XABCD pattern to favorites' }));
    const favorites = screen.getByRole('toolbar', { name: 'Favourite drawing tools' });
    expect(within(favorites).getAllByRole('button').map((button) => button.getAttribute('aria-label'))).toEqual(['Trend line', 'Rectangle', 'XABCD pattern']);
    expect(JSON.parse(window.localStorage.getItem('omnix.trading.drawing-tool-favorites') ?? '[]')).toEqual(['trend-line', 'rectangle', 'xabcd-pattern']);
  });

  it('the cursor row selects the crosshair, the dot or the eraser', () => {
    const onSelect = vi.fn();
    render(<TradingDrawingTools selectedTool="trend-line" onSelect={onSelect} />);
    fireEvent.click(within(rail()).getByRole('button', { name: 'Crosshair / select' }));
    expect(onSelect).toHaveBeenLastCalledWith('cursor');
    fireEvent.click(within(rail()).getByRole('button', { name: 'Cursor options' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Eraser' }));
    expect(onSelect).toHaveBeenLastCalledWith('eraser');
  });

  it('the magnet turns on strong, and its menu picks weak or off', () => {
    render(<TradingDrawingTools selectedTool="cursor" onSelect={vi.fn()} />);
    fireEvent.click(within(rail()).getByRole('button', { name: 'Snap drawings to candle prices' }));
    expect(useTradingStore.getState().drawingToolSettings.magnet).toBe('strong');
    fireEvent.click(within(rail()).getByRole('button', { name: 'Snap drawings to candle prices options' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Weak magnet (near prices)' }));
    expect(useTradingStore.getState().drawingToolSettings.magnet).toBe('weak');
    expect(JSON.parse(window.localStorage.getItem('omnix.trading.drawing-tool-settings') ?? '{}')).toMatchObject({ magnet: 'weak' });
  });

  it('Remove runs the active chart\'s remove-all command', () => {
    const removeAll = vi.fn();
    function Chart() {
      useTradingCommand('drawing.removeAll', removeAll, () => true);
      return null;
    }
    render(<><Chart /><TradingDrawingTools selectedTool="cursor" onSelect={vi.fn()} /></>);
    fireEvent.click(within(rail()).getByRole('button', { name: 'Remove drawings on this chart' }));
    expect(removeAll).toHaveBeenCalledTimes(1);
    act(() => useTradingStore.getState().setDrawingToolSetting('lockAll', true));
    expect(within(rail()).getByRole('button', { name: 'Remove drawings on this chart' })).toBeDisabled();
  });

  it('closes a flyout on Escape and moves through its items with the arrow keys', () => {
    render(<TradingDrawingTools selectedTool="cursor" onSelect={vi.fn()} />);
    fireEvent.click(within(rail()).getByRole('button', { name: 'Range tools' }));
    const items = within(screen.getByRole('menu', { name: 'Range tools' })).getAllByRole('menuitem');
    fireEvent.keyDown(window, { key: 'ArrowDown' });
    expect(items[0]).toHaveFocus();
    fireEvent.keyDown(window, { key: 'End' });
    expect(items.at(-1)).toHaveFocus();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
  });
});
