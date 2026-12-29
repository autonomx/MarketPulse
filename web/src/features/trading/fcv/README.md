# `fcv/`: what Omnix trading adopts from FirstChartView Community

Omnix trading takes its chart, drawing tools, watchlist and look from FirstChartView Community, keeping Omnix's own
data, indicators, alerts, trading and AI features (owner decision 2026-12-12; plan:
`docs/trading/FIRSTCHARTVIEW_ADOPTION_PLAN_2026-12-12.md`). Code and values adopted from it live in this folder.

- **Upstream:** FirstChartView Community, commit `04928fc` ("Add screenshot to README").
- **Licence:** Apache License 2.0. Its NOTICE and the attribution are in the repository's `THIRD_PARTY_NOTICES.md`.
- **Not affiliated:** FirstChartView Community is an independent project; so is Omnix. Neither is affiliated with
  TradingView.
- **Changes are marked.** A file copied or adapted from upstream says so in its header, with the upstream path, and
  states that it was changed. Upstream changes are pulled deliberately, never automatically.

| File | From upstream | What it is |
|---|---|---|
| `theme.ts`, `theme.css` | values from `src/app/globals.css`, `src/app/reference-match.css`, `src/components/chart.tsx` (adapted) | the interface and chart palette in light; Omnix's own dark variant in the same structure; the Inter Variable typeface |
| `legend.css` | values from `src/app/globals.css`, `src/app/reference-match.css`, `src/app/typography.css` (adapted) | the chart's info section: name, chips, OHLC, sell and buy boxes, volume and indicator rows |
| `TopBar.tsx`, `activeChartFeed.ts` | `src/components/workspace-app.tsx`, `src/app/reference-match.css` (adapted) | the top bar's feed ("● Live"), Alert, undo and redo, quick search, chart settings, fullscreen, snapshot and journal buttons |
| `MarketDataDrawer.tsx`, `marketData.css` | `src/components/market-data-dialog.tsx`, `src/components/history-controls.tsx`, `src/app/globals.css` (adapted) | "Market data information", opened from the feed button: the active chart's feed, provenance and loaded history |
| `alerts.css` | `src/app/globals.css`, `src/app/reference-match.css` (adapted) | the alerts panel: underline tabs, icon toolbar, flat rows |
| `TradingPanelBar.tsx`, `panelBar.css` | `src/components/workspace-app.tsx`, `src/app/backtesting.css` (adapted) | the trading bar under the chart: Trading panel, Paper Trading, Strategy Tester |

Not adopted, by owner decision FCV-Q3: its JavaScript strategy scripting, backtester, paper trading and the Vhatkar
indicator. Nor its data layer (Supabase, ccxt, its server routes) or analytics.
