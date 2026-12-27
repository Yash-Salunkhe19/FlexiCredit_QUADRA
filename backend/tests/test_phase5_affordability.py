from decimal import Decimal

import pytest

from app.engine.affordability import calculate_affordability
from tests.builders import ravi_inputs


def calc(**changes):
    return calculate_affordability(ravi_inputs(**changes))


def test_ravi():
    r = calc()
    assert r.maximum_affordable_emi == Decimal("4500.00")
    assert r.repayment_headroom == Decimal("700.00")
    assert r.status == "within_maximum" and r.monthly_shortfall == 0
    assert "= 4500.00" in r.calculation and "not a guarantee" in r.explanation


@pytest.mark.parametrize(
    "changes, status, maximum, headroom, shortfall",
    [
        ({"essential_expenses": 19000}, "exceeds_maximum", 500, -3300, 0),
        ({"existing_emi": 5000}, "exceeds_maximum", 3000, -800, 0),
        ({"proposed_emi": 4500}, "at_maximum", 4500, 0, 0),
        ({"proposed_emi": "4500.01"}, "exceeds_maximum", 4500, "-0.01", 0),
        ({"conservative_income": 21000}, "no_capacity", 0, -3800, 0),
        ({"conservative_income": 15000}, "no_capacity", 0, -3800, 6000),
        ({"conservative_income": 0}, "no_capacity", 0, -3800, 21000),
        ({"conservative_income": -500}, "no_capacity", 0, -3800, 21500),
        ({"proposed_emi": None}, "no_proposed_emi", 4500, None, 0),
    ],
)
def test_variations(changes, status, maximum, headroom, shortfall):
    r = calc(**changes)
    assert r.status == status
    assert r.maximum_affordable_emi == maximum and r.monthly_shortfall == shortfall
    assert r.repayment_headroom == (None if headroom is None else Decimal(str(headroom)))


@pytest.mark.parametrize("missing", ["conservative_income", "essential_expenses"])
def test_missing_evidence_gives_no_number(missing):
    r = calc(**{missing: None})
    assert r.status == "insufficient_data"
    assert r.maximum_affordable_emi is None and r.repayment_headroom is None
    assert "human review" in r.explanation


@pytest.mark.parametrize("bad", [{"essential_expenses": -1}, {"existing_emi": -1}, {"proposed_emi": 0}])
def test_invalid_inputs(bad):
    with pytest.raises(ValueError):
        calc(**bad)


def test_paise_precision():
    r = calc(conservative_income="25500.10", essential_expenses="15000.03")
    assert r.maximum_affordable_emi == Decimal("4500.07")


def test_no_approval_language():
    for changes in ({}, {"proposed_emi": 9000}, {"conservative_income": None}):
        text = calc(**changes).explanation.lower()
        assert "approve" not in text and "reject" not in text


def test_api_ravi(api):
    d = api.get("/api/v1/affordability/ravi").json()["data"]
    assert (d["maximum_affordable_emi"], d["repayment_headroom"]) == ("4500.00", "700.00")
    r = api.post("/api/v1/affordability/calculate", json={"worker_id": "ravi", "proposed_emi": "5000"})
    assert r.json()["data"]["status"] == "exceeds_maximum"
    # Trying another EMI must not change the stored profile
    assert api.get("/api/v1/affordability/ravi").json()["data"]["proposed_emi"] == "3800.00"


def test_api_compare(api):
    body = {"worker_id": "ravi", "proposed_emis": ["3800", "4500", "5200"]}
    d = api.post("/api/v1/affordability/compare", json=body).json()["data"]
    assert [c["status"] for c in d["comparisons"]] == ["within_maximum", "at_maximum", "exceeds_maximum"]
    body["proposed_emis"] = ["0"]
    assert api.post("/api/v1/affordability/compare", json=body).status_code == 422


def test_api_insufficient_history(api):
    d = api.get("/api/v1/affordability/imran").json()["data"]
    assert d["status"] == "insufficient_data" and d["maximum_affordable_emi"] is None


def test_undeclared_emi_is_not_overlooked(api, new_worker):
    wid = new_worker()
    rows = []
    for m in range(1, 7):
        day = {"txn_date": f"2026-{m:02d}-05"}
        rows += [
            day | {"amount": "20000", "direction": "credit", "category": "earnings",
                   "channel": "platform_payout", "source_id": f"{wid}-app"},
            day | {"amount": "8000", "direction": "debit", "category": "rent", "channel": "household_expense"},
            day | {"amount": "2000", "direction": "debit", "category": "emi_payment", "channel": "mock_bank"},
        ]  # fmt: skip
    api.post("/api/v1/transactions/ingest", json={"worker_id": wid, "transactions": rows})
    d = api.get(f"/api/v1/affordability/{wid}").json()["data"]
    assert d["existing_emi"] == "2000.00" and any("higher figure" in n for n in d["notes"])
    assert d["maximum_affordable_emi"] == "7500.00"  # 20,000 - 8,000 - 2,000 - 2,500
