from decimal import Decimal

import pytest

from app.engine.twin import Duration, WhatIf, income_factor, simulate
from tests.builders import ravi_inputs

RAVI = {"normal": Decimal(29000), "lean": Decimal(22000), "severe": Decimal(14500)}
SHARES = {"a": Decimal(55), "b": Decimal(45)}
D = Decimal


def sim(inputs=None, **w):
    return simulate(inputs or ravi_inputs(), RAVI, WhatIf(**w), SHARES)


def test_no_change_equals_current():
    for duration in Duration:
        r = sim(duration=duration)
        assert r.current == r.simulated and r.income_factor == 1


def test_ten_days_without_work():
    r = sim(days_without_work=10)
    m = r.simulated.month
    # 29,000 x 16/26 = 17,846.15; outgoings 15,000 + 3,500 + 3,800 = 22,300
    assert (m.income, m.outgoings, m.cash_flow) == (D("17846.15"), 22300, D("-4453.85"))
    assert (m.savings_after, m.unfunded_gap) == (D("1546.15"), 0)
    assert r.simulated.affordability == r.current.affordability


def test_lasting_twenty_percent_decrease_recalculates_affordability():
    r = sim(income_decrease_pct=D(20), duration=Duration.LASTING)
    a = r.simulated.affordability
    assert a.conservative_income == 20400
    assert (a.formula_result, a.maximum_affordable_emi, a.status) == (-600, 0, "no_capacity")
    assert [s.cash_above_buffer for s in r.simulated.stress.scenarios] == [-1600, -7200, -13200]


def test_unexpected_expense_is_one_off_even_when_lasting():
    r = sim(unexpected_expense=D(13000), duration=Duration.LASTING)
    m = r.simulated.month
    assert m.cash_flow == -6300 and m.savings_after == 0 and m.unfunded_gap == 300
    assert r.simulated.affordability.maximum_affordable_emi == 4500


def test_expense_increase():
    r = sim(monthly_expense_increase=D(1000), duration=Duration.LASTING)
    assert r.simulated.affordability.maximum_affordable_emi == 3500
    assert r.simulated.stress.scenarios[0].cash_above_buffer == 3200


def test_factors_combine():
    w = WhatIf(income_decrease_pct=D(10), days_without_work=13, payout_reductions_pct={"a": D(40)})
    assert income_factor(w, SHARES) == D("0.9") * D("0.5") * D("0.78")
    with pytest.raises(ValueError):
        income_factor(WhatIf(payout_reductions_pct={"zzz": D(1)}), SHARES)
    with pytest.raises(ValueError):
        income_factor(WhatIf(days_without_work=27), SHARES)


def test_total_loss_and_missing_savings():
    r = sim(inputs=ravi_inputs(savings=None), income_decrease_pct=D(100))
    assert r.simulated.month.income == 0 and r.simulated.month.unfunded_gap == 22300
    assert r.simulated.month.savings_after is None
    assert sim(inputs=ravi_inputs(conservative_income=None)).status == "insufficient_data"


def test_api_leaves_the_profile_unchanged(api):
    paths = ["workers/ravi/financial-profile", "affordability/ravi", "stress-tests/ravi/comparison",
             "assessments?worker_id=ravi", "transactions/monthly-cash-flow?worker_id=ravi"]  # fmt: skip

    def snapshot():
        return [api.get(f"/api/v1/{p}").json() for p in paths]

    before = snapshot()
    r = api.post("/api/v1/digital-twin/simulate", json={
        "worker_id": "ravi", "income_decrease_pct": "20", "unexpected_expense": "5000", "duration": "lasting",
        "payout_reductions_pct": {"ravi-swiftdrop": "50"}, "proposed_emi": "2000"})  # fmt: skip
    d = r.json()["data"]
    assert r.status_code == 200 and d["income_factor"] == "0.5800"  # 0.8 x (1 - 0.55 x 0.5)
    assert d["current"]["affordability"]["maximum_affordable_emi"] == "4500.00"
    assert d["simulated"]["affordability"]["conservative_income"] == "14790.00"
    assert snapshot() == before


@pytest.mark.parametrize("bad", [
    {"income_decrease_pct": "101"}, {"income_decrease_pct": "-1"}, {"days_without_work": 27},
    {"payout_reductions_pct": {"meena-cityride": "10"}}, {"unexpected_expense": "-1"}, {"duration": "forever"},
])  # fmt: skip
def test_api_validation(api, bad):
    assert api.post("/api/v1/digital-twin/simulate", json={"worker_id": "ravi", **bad}).status_code == 422


def test_api_insufficient_history(api):
    d = api.post("/api/v1/digital-twin/simulate", json={"worker_id": "imran"}).json()["data"]
    assert d["status"] == "insufficient_data" and d["simulated"] is None
