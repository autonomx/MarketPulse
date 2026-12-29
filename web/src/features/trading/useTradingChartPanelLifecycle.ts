import { APPEARANCE_CHANGE_EVENT, onOmnixEvent, TRADING_CHART_TIMEZONE_CHANGE_EVENT } from '../../events/bus';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { defaultTradingPriceScaleMenuState } from './TradingPriceScaleMenu';
import { TradingChartAdapter } from './chart/chartAdapter';
import { TradingIndicatorScheduler } from './indicators/indicatorScheduler';
import { resolveTradingTimezone, TRADING_TIMEZONE_OPTIONS } from './tradingTime';
import { TradingChartPanelProps, loadCompareSymbolBars } from './tradingChartPanelModel';
import type { useChartPanelState } from './useTradingChartPanelState';
import type { useChartIndicatorScheduling } from './useTradingChartPanelData';
import type { useChartPanelData } from './useTradingChartPanelData';

/** How far a press may move and still be a click rather than a drag. */
const CLICK_SLOP_PX = 4;

/** A press on the chart with the cursor tool, watched (never taken) to tell a drag from a click. */
type ChartPress = {
  pointerId: number; startX: number; startY: number;
  /** Whether a drag pans the chart: not on a price axis, not while replay owns the chart. */
  pans: boolean;
  paneId: string | null;
  moved: boolean;
};

function isDrag(press: ChartPress, event: PointerEvent): boolean {
  return Math.abs(event.clientX - press.startX) >= CLICK_SLOP_PX || Math.abs(event.clientY - press.startY) >= CLICK_SLOP_PX;
}

/**
 * Whether a press keeps the selected drawing selected: on a drawing, the drawing manager, its floating bar (FCV-5), the
 * context menu, or a panel that belongs to the selected drawing (AI Range's). Any other press deselects it, so such a
 * panel, which shows only while its drawing is selected, would close before its button's click.
 */
export function keepsDrawingSelection(element: Element | null): boolean {
  return Boolean(element?.closest('[data-drawing-id], .trading-drawing-manager, .trading-drawing-editbar, .trading-chart-context-menu, .trading-ai-range-panel'));
}

/** The chart adapter: creation, streaming, appearance and viewport. */
export function useChartLifecycle(ws: TradingChartPanelProps & ReturnType<typeof useChartPanelState> & ReturnType<typeof useChartIndicatorScheduling> & ReturnType<typeof useChartPanelData>) {
  const {
    active, adapter, adapterRef, chartId, chartQuery, chartType, drawingTool,
    drawings, fittedBarsKeyRef, fullscreenIndicatorRef, fullscreenMainPaneRef, hostRef, indicatorSchedulerRef,
    indicatorTimerRef, interval, pendingIntervalScrollRef, pendingRangeIntervalRef, previousIntervalRef, replayMode,
    selectedRangeRef, setAdapter, setChartPanning, setContextMenu, setFullscreenIndicator,
    setFullscreenMainPane, setIndicatorOutputs, setIndicatorPaneGeometry, setPanningIndicatorPane,
    setPriceScaleMenuOpen, setPriceScaleSettings, setSelectedIndicator, setSelectedRangeLabel, setTimezoneId,
    setTimezoneMenuOpen, showExtendedHours, streamDataKeyRef, streamRevisionRef, synchronization, timezoneId, timezoneMenuOpen,
    timezoneMenuRef,
  } = ws;
  const queryClient = useQueryClient();
  // Compare-symbol indicators read the compare symbol's bars with the chart's extended-hours setting.
  const extendedHoursRef = useRef(showExtendedHours);
  useEffect(() => {
    extendedHoursRef.current = showExtendedHours;
  }, [showExtendedHours]);

  useEffect(() => {
    if (!hostRef.current) return;
    const next = new TradingChartAdapter(hostRef.current, chartType);
    const scheduler = new TradingIndicatorScheduler(undefined, (id, barInterval, range) => (
      loadCompareSymbolBars(queryClient, id, barInterval, range, Date.now(), extendedHoursRef.current)
    ));
    adapterRef.current = next;
    indicatorSchedulerRef.current = scheduler;
    fittedBarsKeyRef.current = null;
    streamDataKeyRef.current = null;
    streamRevisionRef.current = 1;
    selectedRangeRef.current = undefined;
    pendingRangeIntervalRef.current = null;
    setSelectedRangeLabel('All');
    setPriceScaleMenuOpen(false);
    setPriceScaleSettings(defaultTradingPriceScaleMenuState);
    fullscreenIndicatorRef.current = null;
    setFullscreenIndicator(null);
    fullscreenMainPaneRef.current = false;
    setFullscreenMainPane(false);
    setAdapter(next);
    setIndicatorOutputs([]);
    setIndicatorPaneGeometry([]);
    const unregister = synchronization.register(chartId, next);
    return () => {
      unregister();
      if (indicatorTimerRef.current) clearTimeout(indicatorTimerRef.current);
      indicatorTimerRef.current = null;
      scheduler.destroy();
      next.destroy();
      indicatorSchedulerRef.current = null;
      adapterRef.current = null;
      setAdapter(null);
      setIndicatorOutputs([]);
    };
    // Creates the chart once per chart and synchronization group; it reads later values through refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chartId, synchronization, queryClient, adapterRef, fittedBarsKeyRef, fullscreenIndicatorRef, fullscreenMainPaneRef, hostRef, indicatorSchedulerRef, indicatorTimerRef, pendingRangeIntervalRef, selectedRangeRef, setAdapter, setFullscreenIndicator, setFullscreenMainPane, setIndicatorOutputs, setIndicatorPaneGeometry, setPriceScaleMenuOpen, setPriceScaleSettings, setSelectedRangeLabel, streamDataKeyRef, streamRevisionRef]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host || !adapter) return;
    // FirstChartView's chart view (FCV-2): the chart pans, zooms and scales its axes itself, so a press reaches it
    // untouched. Panning is off while a drawing tool or replay owns the pointer; the axes stay draggable. This
    // handler only watches: it clears selections, shows the grabbing cursor, and tells the overlays and the
    // price-scale controls when the view moved, which the chart doesn't report for axis drags or wheel steps.
    const replayOwnsChart = replayMode && active;
    adapter.setPanEnabled(drawingTool === 'cursor' && !replayOwnsChart);
    let press: ChartPress | null = null;
    let frame = 0;
    const viewportMoved = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        adapter.viewportChanged();
      });
    };
    const settleScales = () => {
      adapter.rememberIndicatorScaleRanges();
      const autoScale = adapter.mainPriceScaleAutoScale();
      setPriceScaleSettings((current) => (current.autoScale === autoScale ? current : { ...current, autoScale }));
      adapter.viewportChanged();
    };
    const insideHost = (event: PointerEvent) => event.target instanceof Node && host.contains(event.target);
    const pointerDown = (event: PointerEvent) => {
      const target = event.target;
      const element = target instanceof Element ? target : null;
      if (!element?.closest('.trading-chart-context-menu')) setContextMenu(null);
      if (!element?.closest('.trading-indicator-object-toolbar')) setSelectedIndicator(null);
      if (!keepsDrawingSelection(element)) drawings.select(null);
      if (!insideHost(event) || event.button !== 0 || drawingTool !== 'cursor') return;
      const bounds = host.getBoundingClientRect();
      const onPriceScale = adapter.isPriceScaleCoordinate(event.clientX - bounds.left);
      press = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        pans: !onPriceScale && !replayOwnsChart,
        paneId: onPriceScale ? null : adapter.indicatorPaneIdAtCoordinate(event.clientY - bounds.top),
        moved: false,
      };
      // The hand closes on the press, as TradingView's does, before the pointer moves.
      if (press.pans) {
        setChartPanning(true);
        setPanningIndicatorPane(press.paneId);
      }
    };
    const pointerMove = (event: PointerEvent) => {
      if (!press || press.pointerId !== event.pointerId) return;
      if (!press.moved && isDrag(press, event)) press.moved = true;
      if (press.moved) viewportMoved();
    };
    const pointerUp = (event: PointerEvent) => {
      if (!press || press.pointerId !== event.pointerId) return;
      const moved = press.moved;
      press = null;
      setChartPanning(false);
      setPanningIndicatorPane(null);
      if (moved) settleScales();
    };
    // The chart resets an axis on double-click itself; this keeps the price-scale controls in step with it.
    const doubleClick = () => requestAnimationFrame(settleScales);
    window.addEventListener('pointerdown', pointerDown, { capture: true, passive: true });
    window.addEventListener('pointermove', pointerMove, { capture: true, passive: true });
    window.addEventListener('pointerup', pointerUp, { capture: true, passive: true });
    window.addEventListener('pointercancel', pointerUp, { capture: true, passive: true });
    host.addEventListener('wheel', viewportMoved, { passive: true });
    host.addEventListener('dblclick', doubleClick);
    return () => {
      window.removeEventListener('pointerdown', pointerDown, true);
      window.removeEventListener('pointermove', pointerMove, true);
      window.removeEventListener('pointerup', pointerUp, true);
      window.removeEventListener('pointercancel', pointerUp, true);
      host.removeEventListener('wheel', viewportMoved);
      host.removeEventListener('dblclick', doubleClick);
      if (frame) cancelAnimationFrame(frame);
      press = null;
      setChartPanning(false);
      setPanningIndicatorPane(null);
    };
    // Rebinds the handlers only when panning can change; the handlers read the rest through refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, adapter, drawingTool, replayMode, hostRef, setChartPanning, setContextMenu, setPanningIndicatorPane, setPriceScaleSettings, setSelectedIndicator]);

  useEffect(() => {
    if (!adapter) return;
    const applyAppearance = () => {
      adapter.setAppearance(document.documentElement.dataset.omnixAppearance === 'light' ? 'light' : 'dark');
    };
    applyAppearance();
    window.addEventListener(APPEARANCE_CHANGE_EVENT, applyAppearance);
    return () => window.removeEventListener(APPEARANCE_CHANGE_EVENT, applyAppearance);
  }, [adapter]);

  useEffect(() => {
    adapter?.setTimezone(resolveTradingTimezone(timezoneId, chartQuery.data?.instrument.exchange_timezone));
  }, [adapter, chartQuery.data?.instrument.exchange_timezone, timezoneId]);

  useEffect(() => {
    if (!timezoneMenuOpen) return;
    const closeMenu = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Node && !timezoneMenuRef.current?.contains(target)) setTimezoneMenuOpen(false);
    };
    document.addEventListener('pointerdown', closeMenu, true);
    return () => document.removeEventListener('pointerdown', closeMenu, true);
  }, [timezoneMenuOpen, setTimezoneMenuOpen, timezoneMenuRef]);

  useEffect(() => onOmnixEvent(TRADING_CHART_TIMEZONE_CHANGE_EVENT, (timezone) => {
    if (TRADING_TIMEZONE_OPTIONS.some((option) => option.id === timezone)) setTimezoneId(timezone);
  }), [setTimezoneId]);

  useEffect(() => {
    if (previousIntervalRef.current === interval) return;
    previousIntervalRef.current = interval;
    pendingIntervalScrollRef.current = true;
  }, [interval, pendingIntervalScrollRef, previousIntervalRef]);

  return {

  };
}
