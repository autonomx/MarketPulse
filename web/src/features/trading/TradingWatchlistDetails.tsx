import { TradingWatchlistLogo } from './TradingWatchlistLogo';
import { columnTone, watchlistColumn, type WatchlistColumnId } from './tradingWatchlistColumns';
import type { CanonicalInstrument } from './tradingTypes';
import type { WatchlistQuoteSnapshot } from './useTradingWatchlistQuotes';

function words(value: string | null | undefined): string {
  return (value ?? '').split(/[_\s-]+/).filter(Boolean).map((word) => word[0].toUpperCase() + word.slice(1).toLowerCase()).join(' ');
}

function formatted(id: WatchlistColumnId, quote: WatchlistQuoteSnapshot | undefined): string {
  return watchlistColumn(id)?.format(quote) ?? '—';
}

/**
 * FirstChartView's symbol details card (FCV-6), under the watchlist: the chart's instrument,
 * where it trades, its last price with the change since the interval opened, and its range.
 */
export function TradingWatchlistDetails({
  instrumentId,
  symbol,
  instrument,
  quote,
  interval,
}: {
  instrumentId: string;
  symbol: string;
  instrument: CanonicalInstrument | undefined;
  quote: WatchlistQuoteSnapshot | undefined;
  interval: string;
}) {
  const changeColumn = watchlistColumn('changePercent');
  const tone = changeColumn ? columnTone(changeColumn, quote) : null;
  const kind = [words(instrument?.asset_class), words(instrument?.instrument_type)].filter(Boolean).join(' · ');
  const venue = instrument?.venue?.toUpperCase();
  const crypto = instrument?.asset_class?.toLowerCase() === 'crypto';
  const hasPrice = quote?.price != null;
  // "Bitcoin / USDT" in FirstChartView; a name that only repeats the ticker gives way to the base currency.
  const named = instrument?.name && instrument.name !== symbol && instrument.name !== instrument.display_symbol ? instrument.name : null;
  const title = named ?? instrument?.base_currency ?? symbol;
  return (
    <section className="trading-watchlist-details" aria-label={`${symbol} details`}>
      <div className="trading-watchlist-details-heading">
        <TradingWatchlistLogo symbol={symbol} instrumentId={instrumentId} />
        <strong>{symbol}</strong>
      </div>
      <h3>
        {title}
        {instrument?.quote_currency ? ` / ${instrument.quote_currency}` : ''}
        {venue ? <small> · {venue}</small> : null}
      </h3>
      {kind ? <p className="trading-watchlist-details-kind">{kind}</p> : null}
      <div className="trading-watchlist-details-price">
        {hasPrice ? formatted('last', quote) : '—'}
        {hasPrice && instrument?.quote_currency ? <small> {instrument.quote_currency}</small> : null}
      </div>
      <div className={`trading-watchlist-details-change${tone ? ` ${tone}` : ''}`}>
        {hasPrice
          ? `${formatted('change', quote)}  ${formatted('changePercent', quote)}`
          : 'Waiting for data'}
      </div>
      {instrument ? (
        <p className="trading-watchlist-details-market">
          <span className="trading-watchlist-details-dot" aria-hidden="true" />
          {crypto ? 'Live crypto market' : `${venue ?? 'Market'} quotes`}
        </p>
      ) : null}
      <dl className="trading-watchlist-details-stats">
        <div><dt>Volume ({interval})</dt><dd>{formatted('volume', quote)}</dd></div>
        <div><dt>High ({interval})</dt><dd>{formatted('high', quote)}</dd></div>
        <div><dt>Low ({interval})</dt><dd>{formatted('low', quote)}</dd></div>
      </dl>
    </section>
  );
}
