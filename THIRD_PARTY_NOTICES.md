# Third-Party Notices

## Wallie

The Omnix Desktop Companion architecture was informed by the public Wallie project:

- Project: Wallie
- Repository: `Alradyin/wallie-V2`
- License: MIT
- Copyright: Copyright (c) 2026 Wallie Contributors

Omnix uses a clean-room implementation of the relevant observer, activity, attention, restraint, scene-memory, and commentary concepts. No Wallie runtime dependency is included.

The Wallie license permits use, modification, distribution, and sublicensing subject to retaining its copyright and permission notice in substantial copied portions. Any future Omnix source file substantially derived from Wallie code must include the applicable MIT notice in that file or an adjacent license notice.

Wallie MIT license text:

> Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

## TradingView Lightweight Charts

The Omnix Trading chart renderer uses the `lightweight-charts` package maintained by TradingView:

- Project: TradingView Lightweight Charts
- Repository: `tradingview/lightweight-charts`
- License: Apache License 2.0
- Package: `lightweight-charts`

The Trading workspace displays the attribution **Charts powered by TradingView Lightweight Charts™** with a link to the project. Omnix does not claim affiliation with or endorsement by TradingView. TradingView and Lightweight Charts are marks of their respective owner.

The Apache License 2.0 permits use, modification, and distribution subject to its notice, copyright, patent, and attribution conditions. The package's distributed license and notice files remain authoritative.

## FirstChartView Community

Omnix Trading adopts the chart, drawing tools, watchlist and look of FirstChartView Community (plan:
`docs/trading/FIRSTCHARTVIEW_ADOPTION_PLAN_2026-12-12.md`). Code and values taken from it live in
`web/src/features/trading/fcv/`, each file marked with its upstream path and as changed.

- Project: FirstChartView Community
- Upstream commit: `04928fc`
- License: Apache License 2.0

FirstChartView Community's NOTICE file reads:

> TradingView Lightweight Charts™
> Copyright (с) 2025 TradingView, Inc. https://www.tradingview.com/
>
> FirstChartView Community is an independent application and is not affiliated with TradingView.

Omnix is not affiliated with or endorsed by FirstChartView or TradingView.

## Inter (typeface)

The Trading workspace uses the Inter typeface, as FirstChartView does, through the `@fontsource-variable/inter`
package.

- Project: Inter, by Rasmus Andersson
- Package: `@fontsource-variable/inter`
- License: SIL Open Font License 1.1

## tradingview-mcp prototype

The Omnix Trading Terminal was informed by and selectively migrated concepts from the user's earlier `autonomxDeveloper/tradingview-mcp` prototype:

- Project: `tradingview-mcp`
- Repository: `autonomxDeveloper/tradingview-mcp`
- License: MIT
- Copyright: Copyright (c) 2025 Ahmet Taner Atila

Omnix does not embed the prototype's MCP server, standalone FastAPI/Vite workstation, AI trading session runtime, or broker integration. Native Omnix implementations replace those application boundaries. Where substantial portions of MIT-licensed prototype logic are retained or adapted, this notice preserves the applicable copyright and permission terms.

Prototype MIT license text:

> Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
