// FirstChartView's floating bar for the selected drawing (FCV-5): over the chart's top centre, its name, its text,
// four colour swatches, then settings, duplicate, delete and deselect. Omnix's own controls ride along: a custom
// colour, line width and dash, lock and hide. It replaces the selected-drawing controls the chart header had.
import { DEFAULT_DRAWING_STYLE, type DrawingStyle } from './drawings/drawingCommands';
import { DrawingPropertiesButton } from './drawings/DrawingPropertiesButton';
import { DrawingStyleControls } from './drawings/DrawingStyleControls';
import { drawingDisplayName, drawingToolDefinition } from './drawings/tools/registry';
import { TradingIcon } from './icons/tradingIcons';
import type { TradingChartPanelModel } from './useTradingChartPanel';
import './TradingDrawingEditBar.css';

/** FirstChartView's swatches: its blue, green, red and violet. */
export const DRAWING_SWATCHES = ['#2962ff', '#089981', '#f23645', '#8b5cf6'] as const;

export function TradingDrawingEditBar({ ws }: { ws: TradingChartPanelModel }) {
  const { active, drawingTool, drawings, interval, selectedDrawing, drawingToolSettings } = ws;
  if (!active || !selectedDrawing || drawingTool !== 'cursor') return null;
  const definition = drawingToolDefinition(selectedDrawing.toolType);
  const locked = Boolean(selectedDrawing.locked) || drawingToolSettings.lockAll;
  const style = selectedDrawing.style ?? DEFAULT_DRAWING_STYLE;
  const setStyle = (next: DrawingStyle) => drawings.updateSelected({ style: next });
  const anchor = selectedDrawing.points[0];
  return (
    <div className="trading-drawing-editbar" role="toolbar" aria-label="Selected drawing" onPointerDown={(event) => event.stopPropagation()}>
      <span className="trading-drawing-editbar-name">{drawingDisplayName(selectedDrawing)}</span>
      {definition?.editableText ? (
        <input aria-label="Drawing text" type="text" maxLength={500} disabled={locked} value={selectedDrawing.text ?? ''} onChange={(event) => drawings.updateSelected({ text: event.target.value })} />
      ) : null}
      {DRAWING_SWATCHES.map((color) => (
        <button
          key={color}
          type="button"
          className={`trading-drawing-swatch${style.color.toLowerCase() === color ? ' selected' : ''}`}
          style={{ background: color }}
          aria-label={`Set drawing color ${color}`}
          aria-pressed={style.color.toLowerCase() === color}
          disabled={locked}
          onClick={() => setStyle({ ...style, color })}
        />
      ))}
      <input aria-label="Drawing color" type="color" disabled={locked} value={style.color} onChange={(event) => setStyle({ ...style, color: event.target.value })} />
      <DrawingStyleControls drawing={selectedDrawing} onChange={setStyle} />
      <DrawingPropertiesButton
        key={selectedDrawing.drawingId}
        drawing={selectedDrawing}
        interval={interval}
        onChange={(properties, mergeKey) => drawings.updateSelected({ properties }, mergeKey)}
        onVisibilityChange={(visibility, mergeKey) => drawings.updateSelected({ visibility }, mergeKey && `visibility:${mergeKey}`)}
        onApplyTemplate={(next, properties) => drawings.updateSelected({ style: next, properties })}
      />
      <button type="button" aria-label={selectedDrawing.locked ? 'Unlock drawing' : 'Lock drawing'} title={selectedDrawing.locked ? 'Unlock' : 'Lock'} aria-pressed={Boolean(selectedDrawing.locked)} onClick={() => drawings.updateSelected({ locked: !selectedDrawing.locked })}>
        <TradingIcon name={selectedDrawing.locked ? 'lock' : 'unlock'} size={16} />
      </button>
      <button type="button" aria-label={selectedDrawing.hidden ? 'Show drawing' : 'Hide drawing'} title={selectedDrawing.hidden ? 'Show' : 'Hide'} aria-pressed={Boolean(selectedDrawing.hidden)} onClick={() => drawings.updateSelected({ hidden: !selectedDrawing.hidden })}>
        <TradingIcon name="eye-off" size={16} />
      </button>
      <button
        type="button"
        aria-label="Duplicate selected drawing"
        title="Duplicate"
        disabled={drawingToolSettings.lockAll || !anchor}
        onClick={() => { if (anchor) drawings.clone([selectedDrawing.drawingId], anchor, anchor); }}
      >
        <TradingIcon name="copy" size={16} />
      </button>
      <button type="button" aria-label="Delete selected drawings" title="Delete" disabled={locked} onClick={() => drawings.removeSelected()}>
        <TradingIcon name="remove-all" size={16} />
      </button>
      <button type="button" aria-label="Deselect drawing" title="Deselect" onClick={() => drawings.select(null)}>
        <TradingIcon name="close" size={16} />
      </button>
    </div>
  );
}
