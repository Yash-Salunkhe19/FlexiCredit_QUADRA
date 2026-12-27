from datetime import date
from decimal import Decimal

import pytest

from app.engine.cashflow import monthly_flows
from app.engine.cleaning import Txn, clean
from app.engine.income import SourceInfo, analyse_income
from app.engine.shocks import detect_shocks
from app.models.enums import Channel, Direction, TxnCategory
from tests.builders import income_history, month_of, ravi_inputs

RICH = {"savings": 100000}


def detect(earnings, spending=None, expected=30, **inputs):
    txns = income_history(earnings)
    for n, s in enumerate(spending or []):
        txns.append(Txn(f"s{n}", month_of(n).replace(day=6), Decimal(s), Direction.DEBIT, TxnCategory.GROCERIES,
                        Channel.HOUSEHOLD))  # fmt: skip
    cleaned = clean(txns)
    flows = monthly_flows(cleaned)
    income = analyse_income(cleaned, flows, [SourceInfo("app", "App", "gig_platform", expected)])
    return [(a.rule, a.severity, a.is_current) for a in detect_shocks(flows, income, ravi_inputs(**(RICH | inputs)))]


@pytest.mark.parametrize(
    "latest, expected",
    [(801, []), (800, ["warning"]), (601, ["warning"]), (600, ["critical"]), (1500, [])],
)
def test_income_drop_thresholds(latest, expected):
    assert [a[1] for a in detect([1000, 1000, 1000, latest])] == expected


@pytest.mark.parametrize("latest, expected", [(124, []), (125, ["warning"]), (150, ["critical"])])
def test_expense_spike_thresholds(latest, expected):
    assert [a[1] for a in detect([1000] * 4, [100, 100, 100, latest])] == expected


def test_past_shocks_are_not_current():
    assert detect([1000, 1000, 1000, 500, 1000]) == [("income_drop", "critical", False)]


def test_payout_gaps():
    assert ("payout_gap", "warning", False) in detect([1000, 1000, None, 1000, 1000])
    ongoing = detect([1000, 1000, 1000], [10] * 6)  # spending records continue, payouts stop
    assert ("payout_gap", "critical", True) in ongoing  # 5 March to 6 June is 93 days, over 3 x 30


def test_liquidity_alerts():
    steady = [1000] * 4
    assert detect(steady, savings=2499) == [("low_savings", "critical", True)]
    assert detect(steady, savings=2500) == [("low_savings", "warning", True)]
    assert detect(steady, savings=18500) == []
    assert detect(steady, savings=None) == []
    assert ("negative_cash_flow", "warning", True) in detect(steady, [1100] * 4)


def test_too_little_history_raises_nothing():
    assert detect([1000, 10]) == [] and detect([]) == []


def test_api(api):
    def get(worker, **params):
        r = api.get(f"/api/v1/alerts/{worker}", params={"language": "en", **params})
        assert r.status_code == 200, r.text
        return r.json()["data"]["alerts"]

    assert [(a["rule"], a["severity"]) for a in get("ravi")] == [("low_savings", "warning")]
    june = [a for a in get("ravi", include_past=True) if a["rule"] == "income_drop"]
    # 18,500 against the average of 27,000, 25,500 and 24,000 (25,500) is 27.5% lower
    assert [(a["on"], a["message"]["params"]["pct"]) for a in june] == [(date(2026, 6, 1).isoformat(), "27.5")]
    suresh = {a["rule"]: a["severity"] for a in get("suresh")}
    assert suresh == dict.fromkeys(["income_drop", "expense_spike", "low_savings", "negative_cash_flow"], "critical")
    assert get("meena", include_past=True) == []
