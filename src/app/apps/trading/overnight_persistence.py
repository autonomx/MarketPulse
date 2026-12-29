"""OVN-PERSIST-1: the overnight-persistence basket, as frozen in docs/trading/OVERNIGHT_PERSISTENCE_RESEARCH.md.

Research logic only: pure, deterministic, provider-free. It selects which stocks the pre-registered rule
would hold from the close of a decision session to the next session's open, and scores such a basket. It
never places, sizes or routes an order.

Rule (frozen 2026-12-09):
- Universe: the ``UNIVERSE_SIZE`` common stocks with the highest ADV20 (mean close x volume over the 20
  sessions before the decision session), price >= ``MIN_PRICE`` at the decision.
- Signal: ON20, the sum of log overnight returns (prior close -> open, split-adjusted) over the 20 overnights
  ending with the decision session's open; at least ``MIN_OVERNIGHTS`` of them must be present.
- Basket: the top ``TOP_FRACTION`` of the universe by ON20 (rounded up), ties broken by symbol, equal weight,
  bought in the closing auction and sold in the next opening auction.
- Core sleeve: ``CORE_ETFS`` equal weight, same timing.
"""
from __future__ import annotations

import math
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from datetime import date

RULE_ID = "OVN-PERSIST-1"
UNIVERSE_SIZE = 500
MIN_PRICE = 5.0
LOOKBACK = 20
MIN_OVERNIGHTS = 16
TOP_FRACTION = 0.10
CORE_ETFS = ("SPY", "QQQ", "IWM")


@dataclass(frozen=True, slots=True)
class DailyBar:
    """One regular session, prices already split-adjusted to a common basis per symbol."""

    session: date
    open: float
    close: float
    volume: float


@dataclass(frozen=True, slots=True)
class BasketPick:
    symbol: str
    signal: float
    adv20: float
    price: float


def _upto(bars: Sequence[DailyBar], session: date) -> list[DailyBar]:
    return [b for b in bars if b.session <= session]


def adv20(bars: Sequence[DailyBar], session: date) -> float | None:
    """Mean dollar volume over the 20 sessions before ``session`` (``session`` itself excluded)."""
    prior = [b for b in bars if b.session < session][-LOOKBACK:]
    if len(prior) < LOOKBACK:
        return None
    return sum(b.close * b.volume for b in prior) / LOOKBACK


def on20(bars: Sequence[DailyBar], session: date) -> float | None:
    """Sum of log overnight returns over the 20 overnights ending with ``session``'s open.

    An overnight counts only when both sides are present and positive; the 21 bars must be the symbol's
    consecutive sessions in ``bars`` (a missing session simply drops that overnight).
    """
    window = _upto(bars, session)[-(LOOKBACK + 1):]
    if not window or window[-1].session != session:
        return None
    total, count = 0.0, 0
    for prev, cur in zip(window, window[1:]):
        if prev.close > 0 and cur.open > 0:
            total += math.log(cur.open / prev.close)
            count += 1
    return total if count >= MIN_OVERNIGHTS else None


def select_basket(bars_by_symbol: Mapping[str, Sequence[DailyBar]], session: date,
                  decision_prices: Mapping[str, float] | None = None) -> list[BasketPick]:
    """The rule's basket for the overnight after ``session``.

    ``decision_prices`` are the prices at the decision time (live: ~15:50 ET); when omitted, the session's
    close is used (research). Sessions of a symbol after ``session`` are ignored.
    """
    rows: list[tuple[str, float, float]] = []
    for symbol, bars in bars_by_symbol.items():
        liq = adv20(bars, session)
        today = [b for b in bars if b.session == session]
        if liq is None or not today:
            continue
        price = (decision_prices or {}).get(symbol, today[0].close)
        if price >= MIN_PRICE:
            rows.append((symbol, liq, price))
    rows.sort(key=lambda r: (-r[1], r[0]))
    universe = rows[:UNIVERSE_SIZE]
    scored: list[BasketPick] = []
    for symbol, liq, price in universe:
        sig = on20(bars_by_symbol[symbol], session)
        if sig is not None:
            scored.append(BasketPick(symbol=symbol, signal=sig, adv20=liq, price=price))
    if not scored:
        return []
    keep = math.ceil(len(scored) * TOP_FRACTION)
    scored.sort(key=lambda p: (-p.signal, p.symbol))
    return scored[:keep]


def basket_overnight_return(entries: Mapping[str, float], exits: Mapping[str, float],
                            cost_bp_round_trip: float) -> float | None:
    """Equal-weight close -> next-open return of a basket, net of a round-trip cost in basis points.

    ``entries`` are closing-auction prices and ``exits`` the next opening-auction prices, in the same units
    (adjust ``exits`` for any split effective at the next open before calling). A symbol with no exit price
    is scored at -50% (a missing open is treated as a severe loss, not dropped).
    """
    if not entries:
        return None
    rets = []
    for symbol, entry in entries.items():
        exit_price = exits.get(symbol)
        rets.append(exit_price / entry - 1.0 if exit_price and entry > 0 else -0.5)
    return sum(rets) / len(rets) - cost_bp_round_trip / 1e4
