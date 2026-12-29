import { useEffect, useLayoutEffect, useRef } from 'react';
import { downloadUrl } from '../../shared/download';
import { chartLegendName, chartLegendVenue, convertedPrice, intervalLabel } from './tradingChartPanelModel';
import type { TradingChartPanelModel } from './useTradingChartPanel';
import { ChartTradeButtons } from './ChartTradeButtons';
import { ChartCopyImageButton, ChartMarketStatusBadges, ChartSnapshotLinkButton } from './TradingChartWorkflowControls';
import { ChartLinkGroupButton } from './ChartLinkGroupButton';
import { useTradingStore } from './tradingStore';
import { barAtChartTime, legendQuote, legendVolume, useCrosshairTime } from './chart/useCrosshairBar';
import { PRODUCT_NAME } from '../../shared/productIdentity';
import { feedStatusLabel } from './tradingChartWorkflow';
import { TradingWatchlistLogo } from './TradingWatchlistLogo';
import { useTradingWatchlistFlags } from './useTradingWatchlistFlags';
import { WATCHLIST_FLAG_LABELS } from './tradingWatchlistModel';
import { usePublishActiveChartFeed } from './fcv/activeChartFeed';

/** The chart's header: symbol, quote, interval and chart controls. */
export function ChartPanelHeader({ ws }: { ws: TradingChartPanelModel }) {
  const {
    active, adapter, adapterRef, bars, chartFocusMode, chartId, chartNumber, chartQuery, drawings,
    instrumentId, interval, latest, latestClose, onOpenSymbolSearch, priceScaleMultiplier, provenance, replayMode, resolvedBinding,
    setCompareDialogOpen, streamStatus, panes,
  } = ws;
  const linkGroup = useTradingStore((state) => state.charts.find((chart) => chart.chartId === chartId)?.linkGroup);
  const { flags } = useTradingWatchlistFlags();
  const flag = flags.get(instrumentId);
  const instrument = chartQuery.data?.instrument;
  const symbol = instrument?.display_symbol ?? instrumentId;
  const venue = instrument?.venue ?? resolvedBinding?.provider ?? PRODUCT_NAME;
  const headerRef = useRef<HTMLElement | null>(null);
  // The OHLC readout follows the crosshair, as FirstChartView's legend does, and rests on the latest bar.
  const crosshairTime = useCrosshairTime(adapter);
  const legendBar = (crosshairTime === null ? null : barAtChartTime(bars, crosshairTime)) ?? latest;
  const legend = legendBar ? legendQuote(legendBar) : null;
  // The top bar's "● Live" and its market data drawer show the active chart's feed.
  usePublishActiveChartFeed(ws);
  // The header floats over the chart; controls pinned to the chart's top read its height to sit below it.
  useLayoutEffect(() => {
    const header = headerRef.current;
    const panel = header?.parentElement;
    if (!header || !panel) return undefined;
    const publish = () => panel.style.setProperty('--trading-chart-header-height', `${Math.ceil(header.getBoundingClientRect().height)}px`);
    publish();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(publish);
    observer.observe(header);
    return () => observer.disconnect();
  }, []);
  // The corner controls sit left of the price scale; its width follows the prices shown.
  useEffect(() => {
    const panel = headerRef.current?.parentElement;
    if (!adapter || !panel) return undefined;
    const publish = () => {
      try {
        const box = adapter.mainPriceScaleBox();
        panel.style.setProperty('--trading-price-scale-width', `${box?.side === 'right' ? Math.ceil(box.scaleWidth) : 0}px`);
      } catch {
        // The chart was replaced before the frame ran.
      }
    };
    const frame = window.requestAnimationFrame(publish);
    const timeScale = adapter.api().timeScale();
    timeScale.subscribeVisibleLogicalRangeChange(publish);
    return () => {
      window.cancelAnimationFrame(frame);
      timeScale.unsubscribeVisibleLogicalRangeChange(publish);
    };
  }, [adapter, bars.length]);
  return (
    <>
      <header ref={headerRef} className="trading-chart-header">
        <div className="trading-chart-heading">
          {/* FirstChartView's legend: the name, interval and venue with the market and feed chips; the bar's OHLC; the
              sell and buy boxes; the volume. The indicator rows follow (TradingChartPanelLegend.tsx). */}
          <div className="trading-chart-title-row">
            <TradingWatchlistLogo symbol={symbol} instrumentId={instrumentId} />
            <button
              type="button"
              className="trading-chart-symbol-trigger"
              aria-label={`Change symbol for Chart ${chartNumber}`}
              title={`Change symbol for Chart ${chartNumber}`}
              onPointerDown={(event) => event.stopPropagation()}
              onClick={onOpenSymbolSearch}
            >
              <strong>{chartLegendName(instrument, symbol)}</strong>
            </button>
            <span className="trading-chart-title-detail">· {intervalLabel(interval)} · {chartLegendVenue(venue)}</span>
            <button
              type="button"
              className="trading-compare-trigger"
              aria-label="Compare another symbol"
              title="Compare another symbol"
              onPointerDown={(event) => event.stopPropagation()}
              onClick={() => setCompareDialogOpen(true)}
            >+</button>
            {flag ? <i className={`trading-chart-flag trading-watchlist-flag-swatch ${flag}`} role="img" aria-label={`Flagged ${WATCHLIST_FLAG_LABELS[flag].toLowerCase()}`} title={`Flagged ${WATCHLIST_FLAG_LABELS[flag].toLowerCase()}`} /> : null}
            <ChartMarketStatusBadges ws={ws} />
            <span className={`trading-chart-feed is-${streamStatus}`} title={`Feed ${streamStatus}`}>{feedStatusLabel(streamStatus)}</span>
            <ChartLinkGroupButton chartId={chartId} group={linkGroup} />
          </div>
          {legendBar && legend ? (
            <>
              <div className={`trading-chart-ohlc is-${legend.direction}`} data-legend-time={legendBar === latest ? 'latest' : legendBar.start_time}>
                <span>O<b>{convertedPrice(legendBar.open, priceScaleMultiplier)}</b></span>
                <span>H<b>{convertedPrice(legendBar.high, priceScaleMultiplier)}</b></span>
                <span>L<b>{convertedPrice(legendBar.low, priceScaleMultiplier)}</b></span>
                <span>C<b>{convertedPrice(legendBar.close, priceScaleMultiplier)}</b></span>
                <span>{legend.change >= 0 ? '+' : ''}{convertedPrice(legend.change, priceScaleMultiplier)} ({legend.changePercent.toFixed(2)}%)</span>
              </div>
              <ChartTradeButtons
                instrumentId={instrumentId}
                bindingId={resolvedBinding?.binding_id ?? null}
                lastPrice={latestClose > 0 ? latestClose : null}
                quoteCurrency={instrument?.quote_currency ?? null}
                replayMode={replayMode}
              />
              <div className="trading-chart-volume">Vol <b className={legend.direction}>{legendVolume(legendBar)}</b></div>
            </>
          ) : null}
        </div>

        {/* The chart's corner controls end at the price scale's edge (--trading-price-scale-width), never on it. */}
        <div className="trading-chart-corner">
          {active ? (
            <div className="trading-drawing-manager" onPointerDown={(event) => event.stopPropagation()}>
              <button type="button" onClick={() => drawings.undo()} aria-label="Undo drawing">↶</button>
              <button type="button" onClick={() => drawings.redo()} aria-label="Redo drawing">↷</button>
              <button type="button" onClick={() => adapterRef.current && downloadUrl(adapterRef.current.snapshotDataUrl(), `${chartId}.png`)} aria-label="Snapshot chart">PNG</button>
              <ChartCopyImageButton ws={ws} />
              <ChartSnapshotLinkButton ws={ws} />
              {drawings.hasConflict ? (
                <>
                  <span role="status">Drawing conflict</span>
                  <button type="button" onClick={() => void drawings.resolveConflict('reload')}>Reload server</button>
                  <button type="button" onClick={() => void drawings.resolveConflict('overwrite')}>Overwrite server</button>
                </>
              ) : null}
            </div>
          ) : null}
          <div
            className="trading-chart-provenance"
            title={`${resolvedBinding?.provider ?? 'Resolving provider'} · ${resolvedBinding?.is_official_api ? 'official API' : 'unofficial API'} · ${provenance?.freshness_mode ?? 'loading'}`}
          >
            <span>{resolvedBinding?.provider ?? 'resolving'}</span>
            <span className={`stream-${streamStatus}`}>{streamStatus}</span>
            <button
              type="button"
              className="trading-chart-fullscreen"
              aria-label={chartFocusMode ? 'Exit chart focus mode' : 'Focus this chart'}
              aria-pressed={chartFocusMode}
              title={chartFocusMode ? 'Show all charts' : 'Focus this chart'}
              onPointerDown={(event) => event.stopPropagation()}
              onClick={() => void panes.toggleFullscreen()}
            >
              {chartFocusMode ? '↙' : '⛶'}
            </button>
          </div>
        </div>
      </header>
    </>
  );
}
