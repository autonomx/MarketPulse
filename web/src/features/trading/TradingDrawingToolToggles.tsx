// The bottom of the drawing toolbar (TVP-3.8), in FirstChartView's order (FCV-5): stay in drawing mode, lock all,
// hide all, remove the chart's drawings, then at the foot drawing sync and the favourites toolbar switch; plus the
// favourites toolbar itself.
import { runTradingCommand } from './commands/useTradingCommands';
import type { DrawingTool } from './drawings/drawingCommands';
import { TradingIcon, type TradingIconName } from './icons/tradingIcons';
import { useTradingStore } from './tradingStore';

export type FavoriteTool = { id: string; label: string; icon: TradingIconName; tool: DrawingTool };

export function TradingDrawingToolToggles() {
  const settings = useTradingStore((state) => state.drawingToolSettings);
  const setSetting = useTradingStore((state) => state.setDrawingToolSetting);
  const drawingsHidden = useTradingStore((state) => state.drawingsHidden);
  const toggleDrawingsHidden = useTradingStore((state) => state.toggleDrawingsHidden);
  const toggles: Array<{ key: string; label: string; title?: string; icon: TradingIconName; pressed?: boolean; disabled?: boolean; toggle: () => void }> = [
    { key: 'stay', label: 'Stay in drawing mode', icon: 'pencil', pressed: settings.stayInDrawingMode, toggle: () => setSetting('stayInDrawingMode', !settings.stayInDrawingMode) },
    { key: 'lock', label: 'Lock all drawings', icon: settings.lockAll ? 'lock' : 'unlock', pressed: settings.lockAll, toggle: () => setSetting('lockAll', !settings.lockAll) },
    { key: 'hide', label: 'Hide all drawings (Ctrl+Alt+H)', icon: 'eye-off', pressed: drawingsHidden, toggle: toggleDrawingsHidden },
    { key: 'remove', label: 'Remove drawings on this chart', icon: 'remove-all', disabled: settings.lockAll, toggle: () => { runTradingCommand('drawing.removeAll'); } },
    { key: 'sync', label: 'Sync drawings between the charts of this tab', title: 'Sync drawings between the charts of this tab. Off: each chart keeps its own drawings, and the shared ones show again when sync is back on.', icon: 'link', pressed: settings.syncDrawings, toggle: () => setSetting('syncDrawings', !settings.syncDrawings) },
    { key: 'favorites', label: 'Show favourites toolbar', icon: 'star', pressed: settings.favoritesBar, toggle: () => setSetting('favoritesBar', !settings.favoritesBar) },
  ];
  return (
    <div className="trading-drawing-tool-toggles" role="group" aria-label="Drawing behaviour">
      {toggles.map((item) => (
        <button
          key={item.key}
          type="button"
          aria-label={item.label}
          title={item.title ?? item.label}
          aria-pressed={item.pressed}
          disabled={item.disabled}
          data-toggle={item.key}
          className={item.pressed ? 'active' : undefined}
          onClick={item.toggle}
        >
          <span aria-hidden="true"><TradingIcon name={item.icon} size={18} /></span>
        </button>
      ))}
    </div>
  );
}

/** TradingView's favourites toolbar: the starred tools as one row of buttons. */
export function TradingDrawingFavoritesBar({ tools, selectedTool, onSelect }: {
  tools: readonly FavoriteTool[];
  selectedTool: DrawingTool;
  onSelect: (tool: DrawingTool) => void;
}) {
  const visible = useTradingStore((state) => state.drawingToolSettings.favoritesBar);
  if (!visible || tools.length === 0) return null;
  return (
    <div className="trading-drawing-favorites" role="toolbar" aria-label="Favourite drawing tools">
      {tools.map((item) => (
        <button key={item.id} type="button" aria-label={item.label} title={item.label} aria-pressed={item.tool === selectedTool} className={item.tool === selectedTool ? 'active' : undefined} onClick={() => onSelect(item.tool)}>
          <span aria-hidden="true"><TradingIcon name={item.icon} size={18} /></span>
        </button>
      ))}
    </div>
  );
}
