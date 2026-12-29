import type { TradingIndicatorPaneGeometry } from './chart/chartAdapter';
import type { CoreIndicatorId } from './indicators/coreIndicators';
import { useTradingStore, type TradingIndicatorMove } from './tradingStore';
import { TradingIcon } from './icons/tradingIcons';

export function TradingIndicatorPaneControls({
  indicator,
  geometry,
  minimized,
  fullscreen,
  hovered,
  canMoveUp,
  canMoveDown,
  onToggleMinimized,
  onToggleFullscreen,
  onResetView,
  onSettings,
  onSourceCode,
  onMove,
  onClose,
}: {
  indicator: { id: CoreIndicatorId; period: number };
  geometry: TradingIndicatorPaneGeometry;
  minimized: boolean;
  fullscreen: boolean;
  hovered: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onToggleMinimized: () => void;
  onToggleFullscreen: () => void;
  onResetView: () => void;
  onSettings: () => void;
  onSourceCode: () => void;
  onMove: (direction: TradingIndicatorMove) => void;
  onClose: () => void;
}) {
  const drawingTool = useTradingStore((state) => state.drawingTool);
  // A drawing/alert tool owns the chart pointer until it completes. Removing
  // pane chrome from the DOM avoids stale hover state leaving an invisible
  // control above the drawing overlay and stealing the placement click.
  if (drawingTool !== 'cursor') return null;

  const label = `${indicator.id.toUpperCase()} ${indicator.period}`;
  return (
    <div
      className="trading-overlay-indicator-controls trading-indicator-pane-controls"
      style={{
        // Below the chart header, which floats over the chart's top, when the pane starts under it (a pane on its own).
        top: `max(${Math.max(2, geometry.top + 4)}px, calc(var(--trading-chart-header-height, 0px) + 4px))`,
        left: 'auto',
        pointerEvents: hovered || minimized || fullscreen ? 'auto' : 'none',
      }}
      onPointerDown={(event) => event.stopPropagation()}
      role="group"
      aria-label={`${label} indicator controls`}
      data-indicator-id={indicator.id}
      data-minimized={minimized}
      data-fullscreen={fullscreen}
      data-hovered={hovered}
    >
      <span className="trading-indicator-pane-label">{label}</span>
      <button
        type="button"
        title={fullscreen ? `Exit fullscreen ${label} panel` : `Enter fullscreen ${label} panel`}
        aria-label={fullscreen ? `Exit fullscreen ${label} panel` : `Enter fullscreen ${label} panel`}
        aria-pressed={fullscreen}
        onClick={onToggleFullscreen}
      >
        <TradingIcon name={fullscreen ? 'fullscreen-exit' : 'fullscreen'} size={16} />
      </button>
      <button type="button" title={`Move ${label} panel up`} aria-label={`Move ${label} panel up`} disabled={!canMoveUp} onClick={() => onMove('up')}><TradingIcon name="arrow-up" size={16} /></button>
      <button type="button" title={`Move ${label} panel down`} aria-label={`Move ${label} panel down`} disabled={!canMoveDown} onClick={() => onMove('down')}><TradingIcon name="arrow-down" size={16} /></button>
      <button type="button" title={`Reset ${label} scale and center`} aria-label={`Reset ${label} scale and center`} onClick={onResetView}><TradingIcon name="refresh" size={16} /></button>
      <button
        type="button"
        title={minimized ? `Restore ${label} panel` : `Minimize ${label} panel`}
        aria-label={minimized ? `Restore ${label} panel` : `Minimize ${label} panel`}
        aria-expanded={!minimized}
        onClick={onToggleMinimized}
      >
        <TradingIcon name={minimized ? 'chevron-up' : 'chevron-down'} size={16} />
      </button>
      <button type="button" title={`Open ${label} settings`} aria-label={`Open ${label} settings`} onClick={onSettings}><TradingIcon name="settings" size={16} /></button>
      <button type="button" title={`Close ${label} panel`} aria-label={`Close ${label} panel`} onClick={onClose}><TradingIcon name="close" size={16} /></button>
      <button type="button" title={`Open ${label} source code`} aria-label={`Open ${label} source code`} onClick={onSourceCode}><TradingIcon name="braces" size={16} /></button>
    </div>
  );
}
