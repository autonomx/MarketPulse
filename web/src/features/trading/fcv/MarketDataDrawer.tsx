/*
 * FirstChartView's "Market data information" dialog, adapted from FirstChartView Community (Apache-2.0)
 * `src/components/market-data-dialog.tsx` and `src/components/history-controls.tsx`; changed: it describes the
 * active Omnix chart's feed (its provider binding and dataset provenance), lists the symbol's other feeds, and
 * pulls history through the chart's own bar request (the go-to-date plan) rather than from the exchange.
 */
import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useModalDialog } from '../commands/useModalDialog';
import { TradingIcon } from '../icons/tradingIcons';
import type { DatasetProvenance, ProviderBinding } from '../tradingTypes';
import { MAX_CHART_HISTORY_LIMIT } from '../tradingChartWorkflow';
import { chartLegendVenue } from '../tradingChartPanelModel';
import { useActiveChartFeed } from './activeChartFeed';
import './marketData.css';

const FEED_TYPES: Record<string, string> = {
  rest: 'its REST API',
  websocket: 'a WebSocket stream',
  websocket_and_rest: 'a WebSocket stream, with REST for history',
  socket: 'a socket feed',
  historical_polling: 'polled history',
  historical_daily: 'daily history',
};

const USAGE: Record<string, string> = {
  personal_local: 'Personal use on this device',
  internal: 'Internal use',
  external_display: 'External display',
  licensed: 'Licensed',
};

const HISTORY_PERIODS = [['30', '30 days'], ['90', '90 days'], ['365', '1 year'], ['1825', '5 years']] as const;

/** The feed's name as the chart's legend writes a venue: "binance" and "BINANCE" both read "Binance". */
export function providerName(provider: string): string {
  return chartLegendVenue(provider.length > 0 && provider === provider.toLowerCase() ? provider.toUpperCase() : provider);
}

/** FirstChartView's connection line, for Omnix's stream states. */
export function streamDescription(status: string, error: string | null): string {
  if (status === 'live') return 'Streaming live';
  if (status === 'polling') return 'Polling for new bars';
  if (status === 'connecting') return 'Waiting for market data';
  if (status === 'replay') return 'Paused for replay';
  if (status === 'error') return error ? `Feed error: ${error}` : 'Feed error';
  return 'Offline';
}

/** How fresh the chart's bars are, from their provenance. */
export function freshnessLabel(provenance: DatasetProvenance | null): string {
  if (!provenance) return 'Loading';
  const delay = provenance.delay_seconds > 0 ? ` · delayed ${Math.round(provenance.delay_seconds / 60) || 1} min` : '';
  const mode = { live: 'Real-time', polled: 'Polled', delayed: 'Delayed', cached: 'Cached', fallback: 'Fallback feed' }[provenance.freshness_mode];
  return `${mode}${delay}${provenance.cached && provenance.freshness_mode !== 'cached' ? ' · from cache' : ''}`;
}

/** Why the chart's feed differs from the one asked for, if it does. */
export function fallbackNote(provenance: DatasetProvenance | null, bindings: readonly ProviderBinding[]): string | null {
  if (!provenance || (provenance.requested_binding === provenance.resolved_binding && !provenance.fallback_reason)) return null;
  const name = (id: string) => {
    const binding = bindings.find((candidate) => candidate.binding_id === id);
    return binding ? providerName(binding.provider) : id;
  };
  const reason = provenance.fallback_reason ? `: ${provenance.fallback_reason}` : '.';
  return `The chart asked for ${name(provenance.requested_binding)} and was served by ${name(provenance.resolved_binding)}${reason}`;
}

function dateTime(value: string | null): string {
  return value ? new Date(value).toLocaleString() : '—';
}

export function MarketDataDrawer({ bindings, selectedBindingId, onSelectBinding, onSymbolSearch, onOpenSettings, onClose }: {
  bindings: readonly ProviderBinding[];
  selectedBindingId: string | null;
  onSelectBinding: (bindingId: string) => void;
  onSymbolSearch: () => void;
  onOpenSettings: () => void;
  onClose: () => void;
}) {
  const feed = useActiveChartFeed();
  const dialogRef = useRef<HTMLElement | null>(null);
  const onKeyDown = useModalDialog(true, dialogRef, onClose);
  const [days, setDays] = useState('30');
  const [message, setMessage] = useState<string | null>(null);
  const binding = feed.binding ?? bindings.find((candidate) => candidate.binding_id === selectedBindingId) ?? null;
  const provider = binding ? providerName(binding.provider) : null;
  const fallback = fallbackNote(feed.provenance, bindings);

  return createPortal(
    <div className="fcv-market-data-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section ref={dialogRef} className="fcv-market-data" role="dialog" aria-modal="true" aria-labelledby="fcv-market-data-title" onKeyDown={onKeyDown}>
        <header>
          <h2 id="fcv-market-data-title">Market data information</h2>
          <button type="button" className="fcv-market-data-close" aria-label="Close dialog" onClick={onClose} autoFocus>
            <TradingIcon name="close" size={20} />
          </button>
        </header>
        <div className="fcv-market-data-body">
          <p><strong>Data source</strong> · {provider ?? 'No feed'}</p>
          <p>
            {binding
              ? `${provider} supplies this chart's history and price updates through ${FEED_TYPES[binding.feed_type] ?? binding.feed_type}, by ${binding.is_official_api ? 'its official API' : 'an unofficial API'}.`
              : 'No connected feed serves this symbol. Choose another listing or add a feed in market data settings.'}
          </p>
          {fallback ? <p className="fcv-market-data-warning" role="note">{fallback}</p> : null}
          {binding ? (
            <p className="fcv-market-data-connection">
              <i className={feed.status === 'live' ? 'is-live' : feed.status === 'error' ? 'is-error' : ''} aria-hidden="true" />
              {provider} · {streamDescription(feed.status, feed.error)}
            </p>
          ) : null}
          {binding ? (
            <dl className="fcv-market-data-facts">
              <div><dt>Feed symbol</dt><dd>{binding.provider_symbol}</dd></div>
              <div><dt>Freshness</dt><dd>{freshnessLabel(feed.provenance)}</dd></div>
              <div><dt>Real-time scope</dt><dd>{binding.realtime_scope === 'none' ? 'None' : binding.realtime_scope}</dd></div>
              <div><dt>Usage</dt><dd>{USAGE[binding.usage_scope] ?? binding.usage_scope}</dd></div>
              {feed.provenance ? <div><dt>Data as of</dt><dd>{dateTime(feed.provenance.as_of)}</dd></div> : null}
            </dl>
          ) : null}
          <p className="fcv-market-data-muted">
            Omnix&apos;s trading service loads the bars from the feed and records where each dataset came from. The
            watchlist keeps its own quotes when you change charts.
          </p>
          {bindings.length > 1 ? (
            <label className="fcv-market-data-field">
              Data feed for this symbol
              <select value={selectedBindingId ?? ''} onChange={(event) => onSelectBinding(event.target.value)}>
                {bindings.map((candidate) => (
                  <option key={candidate.binding_id} value={candidate.binding_id}>
                    {providerName(candidate.provider)}{candidate.is_official_api ? '' : ' · unofficial'}
                  </option>
                ))}
              </select>
            </label>
          ) : null}

          <section className="fcv-market-data-history" aria-label="Historical data">
            <h3><TradingIcon name="history" size={17} /> Historical data</h3>
            <p>{feed.barCount.toLocaleString()} candles loaded on chart</p>
            <dl>
              <div><dt>Earliest loaded</dt><dd>{dateTime(feed.earliest)}</dd></div>
              <div><dt>Latest loaded</dt><dd>{dateTime(feed.latest)}</dd></div>
            </dl>
            <div className="fcv-market-data-history-actions">
              <label>
                History period
                <select aria-label="History period" value={days} onChange={(event) => setDays(event.target.value)}>
                  {HISTORY_PERIODS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </label>
              <button type="button" disabled={!feed.pullHistory || feed.barCount === 0 || feed.loading} onClick={() => setMessage(feed.pullHistory?.(Number(days)) ?? null)}>
                <TradingIcon name="download" size={16} /> Pull history
              </button>
            </div>
            {feed.loading || message ? <p role="status">{feed.loading ? 'Loading candles…' : message}</p> : null}
            <p className="fcv-market-data-muted">
              The chart loads up to {MAX_CHART_HISTORY_LIMIT.toLocaleString('en-US')} candles; scrolling, replay and
              indicators use the loaded candles.{feed.provenance?.history_complete ? ' The feed has no history before the earliest candle.' : ' Available history depends on the feed.'}
            </p>
          </section>

          <button type="button" className="fcv-market-data-secondary" onClick={() => { onClose(); onSymbolSearch(); }}>Choose exchange listing</button>
          <button type="button" className="fcv-market-data-secondary" onClick={() => { onClose(); onOpenSettings(); }}>Market data settings</button>
          <button type="button" className="fcv-market-data-secondary" onClick={onClose}>Done</button>
        </div>
      </section>
    </div>,
    document.body,
  );
}
