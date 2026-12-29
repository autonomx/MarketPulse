import { lazy, Suspense } from 'react';
import { TradingIndicatorPresets } from './TradingIndicatorPresets';
import { TradingLayoutPanel } from './TradingLayoutPanel';
import { TradingWatchlist } from './TradingWatchlist';
import type { DrawingSnapMode } from './drawings/drawingCommands';
import type { CoreIndicatorId, CoreIndicatorInstance } from './indicators/coreIndicators';
import type { TradingLayout, TradingLinkState } from './tradingStore';
import type { CanonicalInstrument, ProviderBinding, TradingAlert } from './tradingTypes';
import { PRODUCT_NAME } from '../../shared/productIdentity';

const TradingAlertsPanel = lazy(() => import('./TradingAlertsPanel').then((module) => ({ default: module.TradingAlertsPanel })));
const TradingNewsPanel = lazy(() => import('./TradingNewsPanel').then((module) => ({ default: module.TradingNewsPanel })));
const TradingPaperPanel = lazy(() => import('./TradingPaperPanel').then((module) => ({ default: module.TradingPaperPanel })));
const TradingProspectiveEconomicPanel = lazy(() => import('./TradingProspectiveEconomicPanel').then((module) => ({ default: module.TradingProspectiveEconomicPanel })));
const TradingAiResearchTabs = lazy(() => import('./TradingAiResearchTabs').then((module) => ({ default: module.TradingAiResearchTabs })));
const TradingSymbolIntelligence = lazy(() => import('./TradingSymbolIntelligence').then((module) => ({ default: module.TradingSymbolIntelligence })));
const TradingTradeJournal = lazy(() => import('./TradingTradeJournal').then((module) => ({ default: module.TradingTradeJournal })));
const TradingObjectPanel = lazy(() => import('./TradingObjectPanel').then((module) => ({ default: module.TradingObjectPanel })));
const TradingPinePanel = lazy(() => import('./TradingPinePanel').then((module) => ({ default: module.TradingPinePanel })));

export type TradingSideTab = 'watchlist' | 'paper' | 'intelligence' | 'journal' | 'prospective' | 'indicators' | 'alerts' | 'news' | 'research' | 'layout' | 'objects' | 'pine';

/** Each panel's accessible name; the object tree and the scripts editor name their own asides. */
const panelLabels: Record<TradingSideTab, string> = {
  watchlist: 'Watchlist panel',
  paper: 'Trade panel',
  intelligence: 'Symbol Intelligence panel',
  journal: 'Automatic Journal panel',
  prospective: 'Evidence panel',
  indicators: 'Indicators panel',
  alerts: 'Alerts panel',
  news: 'News panel',
  research: 'Research panel',
  layout: 'Layout panel',
  objects: 'Object tree panel',
  pine: 'Scripts panel',
};

export function TradingSidePanel({
  sessionId,
  instruments,
  activeInstrumentId,
  bindingId,
  providerBindings,
  interval,
  selectedTab,
  paperAccountId,
  onPaperAccountChange,
  indicators,
  layout,
  chartCount,
  minimumChartCount,
  maximumChartCount,
  links,
  snapMode,
  onSelectInstrument,
  onSelectAlert,
  onSetIndicators,
  pineIndicatorId,
  onPineIndicatorChange,
  onOpenPineScript,
  onSetLayout,
  onSetChartCount,
  onAddChart,
  onRemoveChart,
  onSetLink,
  onSetSnapMode,
  onDuplicateLayout,
}: {
  sessionId?: string;
  instruments: CanonicalInstrument[];
  activeInstrumentId: string;
  bindingId: string | null;
  providerBindings?: readonly ProviderBinding[];
  interval: string;
  selectedTab?: TradingSideTab;
  paperAccountId?: string | null;
  onPaperAccountChange?: (accountId: string) => void;
  indicators: CoreIndicatorInstance[];
  layout: TradingLayout;
  chartCount: number;
  minimumChartCount: number;
  maximumChartCount: number;
  links: TradingLinkState;
  snapMode: DrawingSnapMode;
  onSelectInstrument: (instrumentId: string) => void;
  onSelectAlert: (alert: TradingAlert) => void;
  onSetIndicators: (indicators: CoreIndicatorInstance[]) => void;
  pineIndicatorId: CoreIndicatorId | null;
  onPineIndicatorChange: (id: CoreIndicatorId) => void;
  onOpenPineScript: (id: CoreIndicatorId) => void;
  onSetLayout: (layout: TradingLayout) => void;
  onSetChartCount: (count: number) => void;
  onAddChart: () => void;
  onRemoveChart: () => void;
  onSetLink: (key: keyof TradingLinkState, enabled: boolean) => void;
  onSetSnapMode: (mode: DrawingSnapMode) => void;
  onDuplicateLayout?: () => void;
}) {
  // The rail (TradingSideRail) chooses the panel; the panel only shows it.
  const activeTab = selectedTab ?? 'watchlist';
  if (activeTab === 'objects') {
    return (
      <aside className="trading-side-panel trading-object-side-panel" aria-label="Trading object tree and data window">
        <Suspense fallback={<p role="status">Loading object tree…</p>}>
        <TradingObjectPanel
          sessionId={sessionId}
          instruments={instruments}
          activeInstrumentId={activeInstrumentId}
          bindingId={bindingId}
          interval={interval}
          indicators={indicators}
          onSetIndicators={onSetIndicators}
          onOpenPineScript={onOpenPineScript}
        />
        </Suspense>
      </aside>
    );
  }
  if (activeTab === 'pine') {
    return (
      <aside className="trading-side-panel trading-object-side-panel trading-pine-side-panel" aria-label={`${PRODUCT_NAME} Scripts editor`}>
        <Suspense fallback={<p role="status">Loading {PRODUCT_NAME} Scripts editor…</p>}>
        <TradingPinePanel
          indicators={indicators}
          activeIndicatorId={pineIndicatorId}
          onActiveIndicatorChange={onPineIndicatorChange}
          instrumentId={activeInstrumentId}
          bindingId={bindingId}
          interval={interval}
          onSetIndicators={onSetIndicators}
        />
        </Suspense>
      </aside>
    );
  }
  return (
    <aside className="trading-side-panel" aria-label="Trading side panel">
      {/* FirstChartView's right rail (FCV-7, TradingSideRail) switches the panels; the panel has no tabs of its own. */}
      <section
        id={`trading-panel-${activeTab}`}
        aria-label={panelLabels[activeTab]}
        className={`trading-side-panel-body${activeTab === 'watchlist' ? ' trading-side-panel-watchlist' : ''}`}
      >
        <Suspense fallback={<p role="status">Loading trading panel…</p>}>
        {activeTab === 'watchlist' ? (
          <TradingWatchlist
            instruments={instruments}
            activeInstrumentId={activeInstrumentId}
            interval={interval}
            providerBindings={providerBindings}
            onSelect={onSelectInstrument}
          />
        ) : null}
        {activeTab === 'paper' ? (
          <TradingPaperPanel
            instrumentId={activeInstrumentId}
            bindingId={bindingId}
            preferredAccountId={paperAccountId}
            onAccountChange={onPaperAccountChange}
          />
        ) : null}
        {activeTab === 'intelligence' ? (
          <TradingSymbolIntelligence
            instrumentId={activeInstrumentId}
            bindingId={bindingId}
            accountId={paperAccountId}
          />
        ) : null}
        {activeTab === 'journal' ? (
          <TradingTradeJournal
            accountId={paperAccountId}
            instrumentId={activeInstrumentId}
          />
        ) : null}
        {activeTab === 'prospective' ? <TradingProspectiveEconomicPanel /> : null}
        {activeTab === 'indicators' ? (
          <TradingIndicatorPresets indicators={indicators} onApply={onSetIndicators} />
        ) : null}
        {activeTab === 'alerts' ? (
          <TradingAlertsPanel
            instrumentId={activeInstrumentId}
            bindingId={bindingId}
            interval={interval}
            onSelectAlert={onSelectAlert}
          />
        ) : null}
        {activeTab === 'news' ? <TradingNewsPanel key={activeInstrumentId} instrumentId={activeInstrumentId} /> : null}
        {activeTab === 'research' ? (
          <TradingAiResearchTabs
            sessionId={sessionId}
            instrumentId={activeInstrumentId}
            bindingId={bindingId}
            interval={interval}
            providerBindings={providerBindings}
            indicators={indicators}
            onSetIndicators={onSetIndicators}
          />
        ) : null}
        {activeTab === 'layout' ? (
          <TradingLayoutPanel
            layout={layout}
            chartCount={chartCount}
            minimumChartCount={minimumChartCount}
            maximumChartCount={maximumChartCount}
            links={links}
            snapMode={snapMode}
            onSetLayout={onSetLayout}
            onSetChartCount={onSetChartCount}
            onAddChart={onAddChart}
            onRemoveChart={onRemoveChart}
            onSetLink={onSetLink}
            onSetSnapMode={onSetSnapMode}
            onDuplicateLayout={onDuplicateLayout}
          />
        ) : null}
        </Suspense>
      </section>
    </aside>
  );
}
