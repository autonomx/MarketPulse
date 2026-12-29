from __future__ import annotations

import math
from datetime import date, timedelta

import pytest

from app.apps.trading import overnight_persistence as op
from app.apps.trading.overnight_persistence import DailyBar, adv20, basket_overnight_return, on20, select_basket

D0 = date(2026, 1, 5)


def _days(n: int) -> list[date]:
    out, d = [], D0
    while len(out) < n:
        if d.weekday() < 5:
            out.append(d)
        d += timedelta(days=1)
    return out


def _series(gap: float, n: int = 25, price: float = 50.0, volume: float = 1_000_000.0) -> list[DailyBar]:
    """Each session opens ``gap`` above the prior close and closes back at ``price``."""
    return [DailyBar(session=d, open=price * (1 + gap) if i else price, close=price, volume=volume)
            for i, d in enumerate(_days(n))]


def test_on20_sums_the_last_twenty_overnights_ending_with_the_session_open():
    bars = _series(0.01)
    assert on20(bars, bars[-1].session) == pytest.approx(20 * math.log(1.01))
    # a session in the middle sees only the overnights up to its own open
    assert on20(bars, bars[18].session) == pytest.approx(18 * math.log(1.01))


def test_on20_needs_the_session_and_enough_overnights():
    bars = _series(0.01)
    assert on20(bars, bars[-1].session + timedelta(days=1)) is None
    assert on20(bars, bars[10].session) is None          # only 10 overnights so far


def test_adv20_excludes_the_decision_session():
    bars = _series(0.0)
    spiked = bars[:-1] + [DailyBar(bars[-1].session, 50.0, 50.0, 99e9)]
    assert adv20(spiked, spiked[-1].session) == pytest.approx(50.0 * 1_000_000.0)
    assert adv20(bars, bars[19].session) is None


def test_basket_is_the_top_decile_of_the_most_liquid_universe(monkeypatch):
    monkeypatch.setattr(op, "UNIVERSE_SIZE", 20)
    data = {}
    for k in range(25):
        # liquidity falls with k; the 5 least liquid have the strongest overnight signal but are outside the universe
        gap = 0.02 if k >= 20 else 0.001 * k
        data[f"S{k:02d}"] = _series(gap, volume=1_000_000.0 * (100 - k))
    session = _days(25)[-1]
    picks = select_basket(data, session)
    assert [p.symbol for p in picks] == ["S19", "S18"]   # ceil(20 * 10%) = 2, best ON20 inside the universe


def test_price_filter_uses_the_decision_price_when_given():
    data = {"AAA": _series(0.01, price=4.0), "BBB": _series(0.0, price=60.0)}
    session = _days(25)[-1]
    assert [p.symbol for p in select_basket(data, session)] == ["BBB"]
    picks = select_basket(data, session, decision_prices={"AAA": 5.5})
    assert [p.symbol for p in picks] == ["AAA"]


def test_future_sessions_are_ignored():
    bars = _series(0.01, n=30)
    session = bars[24].session
    later = {"AAA": bars}
    trimmed = {"AAA": bars[:25]}
    assert select_basket(later, session) == select_basket(trimmed, session)


def test_basket_return_is_equal_weight_net_and_penalises_missing_exits():
    assert basket_overnight_return({"A": 100.0, "B": 50.0}, {"A": 101.0, "B": 50.0}, 2.0) == pytest.approx(0.005 - 0.0002)
    assert basket_overnight_return({"A": 100.0}, {}, 0.0) == pytest.approx(-0.5)
    assert basket_overnight_return({}, {}, 2.0) is None
