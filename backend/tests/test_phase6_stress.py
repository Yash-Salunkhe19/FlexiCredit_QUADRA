from decimal import Decimal

import pytest

from app.engine.stress import compare_with_baseline, resolve_scenario_incomes, run_stress_test
from tests.builders import ravi_inputs

RAVI = {"normal": Decimal(29000), "lean": Decimal(22000), "severe": Decimal(14500)}


def positions(incomes=RAVI, **changes):
    r = run_stress_test(ravi_inputs(**changes), incomes)
    return [s.cash_above_buffer for s in r.scenarios]


def test_ravi_scenarios():
    r = run_stress_test(ravi_inputs(), RAVI)
    assert [s.cash_above_buffer for s in r.scenarios] == [4200, -2800, -10300]
    normal, lean, severe = r.scenarios
    # Lean: only the new EMI causes the shortfall. Severe: short by 6,500 even without it.
    assert (lean.cash_above_buffer_without_new_emi, lean.shortfall_cause) == (1000, "new_emi")
    assert (severe.cash_above_buffer_without_new_emi, severe.shortfall_cause) == (-6500, "existing_commitments")
    assert lean.cash_before_buffer == -300 and lean.status == "cash_shortfall"
    assert [s.maximum_emi_in_scenario for s in r.scenarios] == [8000, 1000, 0]
    assert "lean and severe" in r.explanation and "does not by itself mean" in r.explanation


@pytest.mark.parametrize(
    "changes, expected",
    [
        ({"essential_expenses": 16000}, [3200, -3800, -11300]),
        ({"existing_emi": 0}, [7700, 700, -6800]),
        ({"proposed_emi": 1000}, [7000, 0, -7500]),
        ({"proposed_emi": None}, [8000, 1000, -6500]),
        ({"liquidity_buffer": 0}, [6700, -300, -7800]),
    ],
)
def test_input_changes(changes, expected):
    assert positions(**changes) == expected


def test_income_changes_and_buffer_status():
    r = run_stress_test(ravi_inputs(), RAVI | {"lean": Decimal(23000)})
    assert r.scenarios[1].cash_above_buffer == -1800 and r.scenarios[1].status == "uses_buffer"


def test_extremes():
    zero = {k: Decimal(0) for k in RAVI}
    assert positions(zero) == [-24800] * 3
    huge = {k: Decimal("99999999999.99") for k in RAVI}
    assert positions(huge) == [Decimal("99999975199.99")] * 3
    with pytest.raises(ValueError):
        positions(RAVI | {"lean": Decimal(-1)})


def test_scenario_resolution():
    assert resolve_scenario_incomes(Decimal(20000)) == {"normal": 20000, "lean": 15000, "severe": 10000}
    mixed = resolve_scenario_incomes(Decimal(20000), {"lean": Decimal(1)}, {"severe": Decimal("0.4")})
    assert mixed == {"normal": 20000, "lean": 1, "severe": 8000}


def test_missing_data():
    assert run_stress_test(ravi_inputs(essential_expenses=None), RAVI).status == "insufficient_data"
    assert run_stress_test(ravi_inputs(), {}).scenarios == []


def test_determinism():
    assert all(run_stress_test(ravi_inputs(), RAVI) == run_stress_test(ravi_inputs(), RAVI) for _ in range(20))


def test_baseline():
    b = compare_with_baseline(ravi_inputs())
    assert (b.average_based_maximum_emi, b.flexicredit_maximum_emi, b.difference) == (8000, 4500, 3500)
    assert (b.average_based_headroom, b.flexicredit_headroom) == (4200, 700)
    assert "simplified prototype baseline" in b.explanation
    assert compare_with_baseline(ravi_inputs(conservative_income=None)).status == "insufficient_data"
    # P25 can exceed the average when one month is extremely low: say so instead of claiming an overstatement
    assert compare_with_baseline(ravi_inputs(average_income=24000)).difference == -1500


def test_api_ravi(api):
    d = api.get("/api/v1/stress-tests/ravi/comparison").json()["data"]
    assert [s["cash_above_buffer"] for s in d["scenarios"]] == ["4200.00", "-2800.00", "-10300.00"]
    b = api.get("/api/v1/stress-tests/ravi/baseline-comparison").json()["data"]
    assert b["difference"] == "3500.00"


def test_api_custom_run(api):
    def run(**kw):
        r = api.post("/api/v1/stress-tests/run", json={"worker_id": "ravi", **kw})
        assert r.status_code == 200, r.text
        return [s["cash_above_buffer"] for s in r.json()["data"]["scenarios"]]

    assert run(proposed_emi="1000") == ["7000.00", "0.00", "-7500.00"]
    assert run(scenario_incomes={"lean": "24800"})[1] == "0.00"
    assert run(income_factors={"severe": "0.8"})[2] == "-1600.00"  # 29,000 x 0.8 = 23,200
    assert run() == ["4200.00", "-2800.00", "-10300.00"]  # nothing was stored
    for bad in ({"scenario_incomes": {"lean": "-1"}}, {"income_factors": {"lean": "-0.1"}},
                {"scenario_incomes": {"apocalypse": "1"}}):  # fmt: skip
        assert api.post("/api/v1/stress-tests/run", json={"worker_id": "ravi", **bad}).status_code == 422


def test_api_defaults_are_not_ravis_values(api):
    d = api.get("/api/v1/stress-tests/meena/comparison").json()["data"]
    incomes = [Decimal(s["monthly_income"]) for s in d["scenarios"]]
    assert incomes[1] == (incomes[0] * Decimal("0.75")).quantize(Decimal("0.01"))
    assert api.get("/api/v1/stress-tests/imran/comparison").json()["data"]["status"] == "insufficient_data"
