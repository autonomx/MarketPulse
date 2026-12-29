from __future__ import annotations

from datetime import datetime, timedelta, timezone
from decimal import Decimal
from types import SimpleNamespace

from app.apps.trading.models import MarketBar
from app.apps.trading.strategy_ai_shadow import (
    AIShadowDecision,
    AIShadowLastSale,
    AIShadowPolicyAnalyzer,
    AIShadowPositionState,
    _build_payload,
    apply_fill,
    decision_context,
    desired_fill,
    event_trigger_reasons,
    feature_snapshot,
    normalize_action_for_position,
    policy_feature_snapshot,
    simulate_ai_shadow_fill,
)
from app.apps.trading.strategy_ai_shadow_provider import _messages


INSTRUMENT = "equity:NASDAQ:TEST"
DECISION_AT = datetime(2026, 9, 3, 14, 0, tzinfo=timezone.utc)


def _decision(action: str) -> AIShadowDecision:
    return AIShadowDecision(
        instrument_id=INSTRUMENT,
        action=action,
        confidence=80,
        market_regime="trend_continuation",
        expected_horizon_minutes=60,
        thesis="Trend remains intact.",
        reason="Higher lows and VWAP support remain intact.",
        invalidation_price=Decimal("9.50"),
    )


def _execution(*, bid: str, ask: str, last: str = "10"):
    return {
        "provider": "alpaca_iex",
        "last": Decimal(last),
        "bid": Decimal(bid),
        "ask": Decimal(ask),
        "bid_size": Decimal("1000"),
        "ask_size": Decimal("1000"),
        "source_time": DECISION_AT + timedelta(seconds=2),
        "spread_bps": (
            (Decimal(ask) - Decimal(bid))
            / ((Decimal(ask) + Decimal(bid)) / Decimal("2"))
            * Decimal("10000")
        ),
        "execution_eligible": True,
        "freshness_mode": "live",
        "rejection_reasons": (),
        "halted": False,
    }


def test_normalized_position_actions_are_bounded() -> None:
    flat = AIShadowPositionState(policy="minute", instrument_id=INSTRUMENT)
    assert desired_fill(_decision("enter"), flat) == ("buy", Decimal("1"))
    assert desired_fill(_decision("add"), flat) == (None, Decimal("0"))

    long = flat.model_copy(
        update={"normalized_units": Decimal("1"), "average_cost": Decimal("10")}
    )
    assert desired_fill(_decision("add"), long) == ("buy", Decimal("0.5"))
    assert desired_fill(_decision("reduce"), long) == ("sell", Decimal("0.5"))
    assert desired_fill(_decision("exit"), long) == ("sell", Decimal("1"))

    maxed = long.model_copy(update={"normalized_units": Decimal("1.5")})
    assert desired_fill(_decision("add"), maxed) == (None, Decimal("0"))


def test_model_actions_are_normalized_to_valid_position_states() -> None:
    flat = AIShadowPositionState(policy="minute", instrument_id=INSTRUMENT)
    long = flat.model_copy(
        update={"normalized_units": Decimal("1"), "average_cost": Decimal("10")}
    )
    maxed = long.model_copy(update={"normalized_units": Decimal("1.5")})

    assert normalize_action_for_position("hold", flat) == (
        "skip",
        "AI_SHADOW_ACTION_NORMALIZED_FLAT",
    )
    assert normalize_action_for_position("exit", flat) == (
        "skip",
        "AI_SHADOW_ACTION_NORMALIZED_FLAT",
    )
    assert normalize_action_for_position("enter", long) == (
        "hold",
        "AI_SHADOW_ACTION_NORMALIZED_LONG",
    )
    assert normalize_action_for_position("skip", long) == (
        "hold",
        "AI_SHADOW_ACTION_NORMALIZED_LONG",
    )
    assert normalize_action_for_position("add", maxed) == (
        "hold",
        "AI_SHADOW_MAX_UNITS_REACHED",
    )
    assert normalize_action_for_position("reduce", long) == ("reduce", None)


def test_ai_fill_uses_ask_for_buy_and_bid_for_sell_with_slippage() -> None:
    buy = simulate_ai_shadow_fill(
        _execution(bid="9.95", ask="10.05"),
        side="buy",
        instrument_id=INSTRUMENT,
        binding_id="alpaca:TEST",
        decision_at=DECISION_AT,
        requested_units=Decimal("1"),
        reference_price=Decimal("10"),
    )
    sell = simulate_ai_shadow_fill(
        _execution(bid="10.95", ask="11.05", last="11"),
        side="sell",
        instrument_id=INSTRUMENT,
        binding_id="alpaca:TEST",
        decision_at=DECISION_AT,
        requested_units=Decimal("1"),
        reference_price=Decimal("11"),
    )

    assert buy.should_fill is True
    assert sell.should_fill is True
    assert buy.fill_price == Decimal("10.05") * Decimal("1.001")
    assert sell.fill_price == Decimal("10.95") * Decimal("0.999")


def test_ai_price_only_fallback_is_hypothetical_and_excluded_from_execution_authority() -> None:
    execution = {
        "provider": "alpaca_iex",
        "last": Decimal("10"),
        "bid": None,
        "ask": None,
        "source_time": DECISION_AT + timedelta(seconds=2),
        "spread_bps": None,
        "execution_eligible": False,
        "freshness_mode": "live",
        "rejection_reasons": ("BID_ASK_UNAVAILABLE",),
        "halted": False,
        "observation_quality": "price_only",
    }
    fill = simulate_ai_shadow_fill(
        execution,
        side="buy",
        instrument_id=INSTRUMENT,
        binding_id="alpaca:TEST",
        decision_at=DECISION_AT,
        requested_units=Decimal("1"),
        reference_price=Decimal("10"),
        allow_degraded_price_only=True,
        degraded_spread_bps=Decimal("150"),
    )

    assert fill.should_fill is True
    assert fill.hypothetical is True
    assert fill.execution_eligible is False
    assert fill.observation_quality == "price_only"
    assert fill.assumed_friction_bps == Decimal("160")
    assert fill.fill_price == Decimal("10") * Decimal("1.016")
    state = apply_fill(
        AIShadowPositionState(policy="minute", instrument_id=INSTRUMENT),
        fill,
        trade_id="degraded-trade",
    )
    assert state.degraded_fill_count == 1


def test_ai_price_only_fallback_rejects_stale_research_price() -> None:
    execution = {
        "provider": "alpaca_iex",
        "last": Decimal("10"),
        "bid": None,
        "ask": None,
        "source_time": DECISION_AT - timedelta(minutes=2),
        "spread_bps": None,
        "execution_eligible": False,
        "freshness_mode": "live",
        "rejection_reasons": ("BID_ASK_UNAVAILABLE", "STALE_MARKET_DATA"),
        "halted": False,
        "observation_quality": "price_only",
    }
    fill = simulate_ai_shadow_fill(
        execution,
        side="buy",
        instrument_id=INSTRUMENT,
        binding_id="alpaca:TEST",
        decision_at=DECISION_AT,
        requested_units=Decimal("1"),
        reference_price=Decimal("10"),
        allow_degraded_price_only=True,
        degraded_spread_bps=Decimal("150"),
    )

    assert fill.should_fill is False
    assert fill.hypothetical is False


def test_position_state_tracks_add_reduce_and_realized_pnl() -> None:
    state = AIShadowPositionState(policy="minute", instrument_id=INSTRUMENT)
    entry = simulate_ai_shadow_fill(
        _execution(bid="9.95", ask="10.05"),
        side="buy",
        instrument_id=INSTRUMENT,
        binding_id="alpaca:TEST",
        decision_at=DECISION_AT,
        requested_units=Decimal("1"),
        reference_price=Decimal("10"),
    )
    state = apply_fill(state, entry, trade_id="trade-1")
    assert state.normalized_units == Decimal("1")
    assert state.average_cost == entry.fill_price

    add = simulate_ai_shadow_fill(
        _execution(bid="10.45", ask="10.55", last="10.5"),
        side="buy",
        instrument_id=INSTRUMENT,
        binding_id="alpaca:TEST",
        decision_at=DECISION_AT,
        requested_units=Decimal("0.5"),
        reference_price=Decimal("10.5"),
    )
    state = apply_fill(state, add, trade_id="trade-1")
    assert state.normalized_units == Decimal("1.5")

    reduce = simulate_ai_shadow_fill(
        _execution(bid="10.95", ask="11.05", last="11"),
        side="sell",
        instrument_id=INSTRUMENT,
        binding_id="alpaca:TEST",
        decision_at=DECISION_AT,
        requested_units=Decimal("0.5"),
        reference_price=Decimal("11"),
    )
    before_realized = state.realized_pnl
    state = apply_fill(state, reduce, trade_id="trade-1")
    assert state.normalized_units == Decimal("1")
    assert state.realized_pnl > before_realized

    exit_fill = simulate_ai_shadow_fill(
        _execution(bid="11.45", ask="11.55", last="11.5"),
        side="sell",
        instrument_id=INSTRUMENT,
        binding_id="alpaca:TEST",
        decision_at=DECISION_AT,
        requested_units=Decimal("1"),
        reference_price=Decimal("11.5"),
    )
    state = apply_fill(state, exit_fill, trade_id="trade-1")
    assert state.normalized_units == 0
    assert state.average_cost is None
    assert state.realized_pnl > 0
    assert state.execution_drag_dollars > 0


def test_pure_minute_arm_cannot_see_deterministic_or_learning_policy_state() -> None:
    shared = {
        "morning": {"gap_pct": "42"},
        "market": {"current_price": "10", "session_vwap": "9.8"},
        "deterministic": {"state": "entry_ready", "reason_code": "V2_ENTRY_READY"},
        "learning": {"pattern": "failed_selloff_watch", "opportunity_score": 9},
        "indicators": {"one_minute": {"ema9_rising": True}},
        "execution": {"spread_bps": "35", "execution_eligible": True},
        "recent_1m_bars": [],
        "position": {"normalized_units": "0"},
    }

    minute = policy_feature_snapshot(shared, policy="minute")
    event = policy_feature_snapshot(shared, policy="event")

    assert "deterministic" not in minute
    assert "learning" not in minute
    assert minute["market"] == shared["market"]
    assert minute["indicators"] == shared["indicators"]
    assert minute["execution"] == shared["execution"]

    assert event["deterministic"] == shared["deterministic"]
    assert event["learning"] == shared["learning"]


def test_event_policy_triggers_only_on_material_changes() -> None:
    base = {
        "deterministic": {"state": "second_pullback"},
        "learning": {"pattern": "unresolved"},
        "market": {
            "current_price": "10",
            "session_vwap": "10.2",
            "session_high": "11",
            "current_volume_ratio_to_prior10": "1.0",
        },
        "execution": {
            "spread_bps": "40",
            "execution_eligible": True,
            "halted": False,
        },
        "indicators": {
            "one_minute": {
                "stochastic_rsi_k": "50",
                "stochastic_rsi_d": "50",
                "ema9_rising": True,
            }
        },
        "position": {"unrealized_pct": "0"},
    }
    assert event_trigger_reasons(base, None) == ("initial",)
    assert event_trigger_reasons(base, base) == ()

    changed = {
        **base,
        "deterministic": {"state": "entry_ready"},
        "market": {
            **base["market"],
            "current_price": "10.4",
            "session_vwap": "10.2",
            "session_high": "11.2",
            "current_volume_ratio_to_prior10": "2.0",
        },
        "indicators": {
            "one_minute": {
                "stochastic_rsi_k": "10",
                "stochastic_rsi_d": "12",
                "ema9_rising": False,
            }
        },
    }
    reasons = event_trigger_reasons(changed, base)
    assert "deterministic_state_changed" in reasons
    assert "vwap_side_changed" in reasons
    assert "new_session_high" in reasons
    assert "volume_spike" in reasons
    assert "stoch_entered_oversold" in reasons
    assert "ema9_direction_changed" in reasons


class _Response:
    content = """{"decisions":[{"instrument_id":"equity:NASDAQ:TEST","action":"enter","confidence":82,"market_regime":"failed_selloff","expected_horizon_minutes":75,"thesis":"The flush recovered above VWAP.","reason":"Higher low plus improving momentum.","invalidation_price":"9.50","execution_authority":false}]}"""
    usage = {"prompt_tokens": 120, "completion_tokens": 40, "total_tokens": 160}
    model = "fixture-ai"


class _Provider:
    provider_name = "fixture"
    config = type("Config", (), {"model": "fixture-ai"})()

    def __init__(self):
        self.kwargs = None

    def chat_completion(self, **kwargs):
        self.kwargs = kwargs
        return _Response()


def test_ai_policy_analyzer_returns_strict_stateful_trade_decision() -> None:
    provider = _Provider()
    analyzer = AIShadowPolicyAnalyzer(provider_factory=lambda: provider)
    result = analyzer.assess(
        policy="minute",
        rows=[
            {
                "instrument_id": INSTRUMENT,
                "observed_at": DECISION_AT.isoformat(),
                "trigger_reasons": ["completed_1m_bar"],
                "feature_snapshot": {"market": {"current_price": "10"}},
                "previous_decision": None,
                "previous_feature_snapshot": None,
            }
        ],
    )

    assert result.policy == "minute"
    assert result.provider == "fixture"
    assert result.total_tokens == 160
    assert len(result.decisions) == 1
    assert result.decisions[0].action == "enter"
    assert result.decisions[0].invalidation_price == Decimal("9.50")
    assert result.decisions[0].execution_authority is False
    assert provider.kwargs is not None
    assert provider.kwargs["response_format"] == {"type": "json_object"}


def _minute_bars(count: int) -> list[MarketBar]:
    open_utc = datetime(2026, 11, 13, 14, 30, tzinfo=timezone.utc)
    return [
        MarketBar(
            instrument_id=INSTRUMENT,
            interval="1m",
            start_time=open_utc + timedelta(minutes=index),
            end_time=open_utc + timedelta(minutes=index + 1),
            open=Decimal("10") + Decimal(index) / 100,
            high=Decimal("10.05") + Decimal(index) / 100,
            low=Decimal("9.95") + Decimal(index) / 100,
            close=Decimal("10.01") + Decimal(index) / 100,
            volume=Decimal(1000 + index),
            provider="fixture",
        )
        for index in range(count)
    ]


def _snapshot_for(bars: list[MarketBar]) -> dict:
    dump = SimpleNamespace(model_dump=lambda mode="json": {})
    candidate = SimpleNamespace(
        previous_close=Decimal("8"), premarket_price=Decimal("10"), gap_pct=Decimal("25"),
        premarket_volume=Decimal("1"), premarket_dollar_volume=Decimal("10"), tod_rvol=None, market_cap=None,
        float_shares=None, spread_bps=None, catalyst_evidence_ids=(), dilution_flags=(), discovery_rank=1,
    )
    learning = SimpleNamespace(
        current_price=bars[-1].close, session_open=bars[0].open, session_high=bars[-1].high,
        session_low=bars[0].low, session_vwap=None, session_return_pct=Decimal("1"),
        current_vs_premarket_pct=Decimal("1"), turnover_to_float=None, model_dump=dump.model_dump,
    )
    return feature_snapshot(
        candidate=candidate,
        deterministic=SimpleNamespace(state="watch", reason_code="fixture", transitions=()),
        learning=learning,
        indicators=dump,
        bars=bars,
        execution=_execution(bid="9.99", ask="10.01"),
        cohort_rank=1,
        position=AIShadowPositionState(policy="minute", instrument_id=INSTRUMENT),
    )


def test_snapshot_shows_the_session_in_five_minute_bars_and_only_the_latest_minutes() -> None:
    bars = _minute_bars(150)
    snapshot = _snapshot_for(bars)

    assert [row[0] for row in snapshot["recent_1m_bars"]] == [bar.end_time.isoformat() for bar in bars[-10:]]
    five = snapshot["recent_5m_bars"]
    assert len(five) == 24
    assert five[-1][0] == bars[-1].end_time.isoformat()
    # A five-minute bar opens on its first minute, closes on its last and sums the volume.
    assert five[-1][1] == str(bars[-5].open)
    assert five[-1][4] == str(bars[-1].close)
    assert Decimal(five[-1][5]) == sum((bar.volume for bar in bars[-5:]), Decimal("0"))
    # The volume ratio still compares the last minute with the ten before it.
    prior = sum((bar.volume for bar in bars[-11:-1]), Decimal("0")) / 10
    assert Decimal(snapshot["market"]["current_volume_ratio_to_prior10"]) == bars[-1].volume / prior


def test_snapshot_never_shows_an_unfinished_five_minute_bar() -> None:
    snapshot = _snapshot_for(_minute_bars(13))

    assert [row[0] for row in snapshot["recent_5m_bars"]] == [
        "2026-11-13T14:35:00+00:00",
        "2026-11-13T14:40:00+00:00",
    ]


def test_a_flat_arm_sees_only_its_previous_action_not_the_reasoning() -> None:
    previous = _decision("skip").model_dump(mode="json")

    def row(units: str) -> dict:
        return {
            "instrument_id": INSTRUMENT,
            "observed_at": DECISION_AT.isoformat(),
            "trigger_reasons": ["five_minute_slot"],
            "feature_snapshot": {"position": {"normalized_units": units}},
            "previous_decision": previous,
        }

    flat, long = _build_payload([row("0"), row("1.0")], policy="minute")["candidates"]

    assert flat["previous_decision"] == {"action": "skip"}
    assert long["previous_decision"] == previous
    content = _messages("minute", _build_payload([row("0")], policy="minute"))[0].content
    assert "While flat, judge the current evidence afresh" in content


def test_decision_context_gives_the_last_sale_time_in_trade_and_moves_in_atrs() -> None:
    bars = _minute_bars(60)
    observed_at = bars[-1].end_time
    position = AIShadowPositionState(
        policy="minute",
        instrument_id=INSTRUMENT,
        normalized_units=Decimal("1"),
        average_cost=Decimal("10.2"),
        entry_time=observed_at - timedelta(minutes=25),
    )
    sale = AIShadowLastSale(
        price=Decimal("10.50"), at=observed_at - timedelta(minutes=10), units=Decimal("0.5"), closed_position=False
    )

    context = decision_context(
        regular_bars=bars,
        five_minute_bars=bars[4::5],  # any bar series works for the arithmetic
        current_price=Decimal("10.60"),
        session_vwap=Decimal("10.00"),
        session_high=Decimal("10.80"),
        position=position,
        last_sale=sale,
        observed_at=observed_at,
    )

    assert context["decision_timeframe"] == "5m"
    assert context["minutes_since_entry"] == 25
    assert context["last_sale"] == {
        "price": "10.50",
        "minutes_ago": 10,
        "units": "0.5",
        "closed_position": False,
        "current_vs_sale_pct": "0.95",
    }
    assert context["current_vs_vwap_pct"] == "6.00"
    assert context["current_vs_session_high_pct"] == "-1.85"
    # Every fixture minute rises 0.01 and has a 0.10 true range: the last close moved 0.1 ATR.
    assert context["last_1m_close_change_in_atr_1m"] == "0.10"
    assert context["last_5m_close_change_in_atr_5m"] is not None


def test_decision_context_while_flat_and_never_sold() -> None:
    bars = _minute_bars(1)
    context = decision_context(
        regular_bars=bars,
        five_minute_bars=[],
        current_price=bars[-1].close,
        session_vwap=None,
        session_high=bars[-1].high,
        position=AIShadowPositionState(policy="minute", instrument_id=INSTRUMENT),
        last_sale=None,
        observed_at=bars[-1].end_time,
    )

    assert context["minutes_since_entry"] is None
    assert context["last_sale"] is None
    assert context["current_vs_vwap_pct"] is None
    assert context["atr_5m"] is None
    assert context["last_1m_close_change_in_atr_1m"] is None


def test_snapshot_carries_the_decision_context_and_the_task_names_the_five_minute_timeframe() -> None:
    snapshot = _snapshot_for(_minute_bars(30))
    assert snapshot["decision_context"]["decision_timeframe"] == "5m"
    assert snapshot["decision_context"]["last_sale"] is None

    task = _build_payload([], policy="minute")["task"]
    assert "Decide on the five-minute timeframe" in task
    assert "changes_since_last_decision first" in task


def test_the_model_writes_what_changed_before_it_picks_an_action() -> None:
    from app.apps.trading.local_batch import per_instrument_format

    names = list(AIShadowDecision.model_json_schema()["properties"])
    assert names.index("changes_since_last_decision") < names.index("action")
    local = per_instrument_format(AIShadowDecision, [INSTRUMENT], requires={}, schema_name="fixture")
    item = local["json_schema"]["schema"]["properties"]["decisions"]["prefixItems"][0]
    local_names = list(item["properties"])
    assert local_names.index("changes_since_last_decision") < local_names.index("action")
    assert "changes_since_last_decision" in item["required"]
    # Decisions stored before v6 still load.
    stored = _decision("hold").model_dump(mode="json")
    stored.pop("changes_since_last_decision")
    assert AIShadowDecision.model_validate(stored).changes_since_last_decision == ""


def test_a_majority_of_samples_decides_and_otherwise_nothing_changes() -> None:
    from app.apps.trading.strategy_ai_shadow import vote_decisions

    enter, skip, hold = _decision("enter"), _decision("skip"), _decision("hold")
    decision, actions = vote_decisions([skip, enter, enter], is_long=False)
    assert decision is enter
    assert actions == ("skip", "enter", "enter")

    # While flat a hold is a skip; two of three then agree.
    decision, actions = vote_decisions([enter, hold, skip], is_long=False)
    assert decision.action == "hold" and actions == ("enter", "skip", "skip")

    decision, actions = vote_decisions([_decision("add"), hold, _decision("exit")], is_long=True)
    assert decision is hold

    decision, actions = vote_decisions([_decision("add"), _decision("reduce"), _decision("exit")], is_long=True)
    assert decision.action == "hold"
    assert decision.reason.startswith("No majority among 3 samples")
