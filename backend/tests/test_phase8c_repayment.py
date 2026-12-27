from decimal import Decimal

import pytest

from app.engine.repayment import _repay_with, due_date_options, emi_for, principal_for
from tests.builders import income_history

D = Decimal


def test_emi_known_values():
    # Textbook check: 1,00,000 at 12% for 12 months is 8,884.88
    assert emi_for(D(100000), D(12), 12) == D("8884.88")
    assert emi_for(D(12000), D(0), 12) == 1000
    assert principal_for(D(1000), D(0), 12) == 12000


@pytest.mark.parametrize("rate, months", [(24, 12), (0, 7), ("36.5", 60), (1, 120)])
def test_principal_and_emi_are_inverse(rate, months):
    p = principal_for(D(3800), D(rate), months)
    assert emi_for(p, D(rate), months) == 3800


def test_simulated_schedule_agrees_with_the_formula():
    months, paid = _repay_with(D(100000), D(12), D("8884.88"))
    assert months == 12 and abs(paid - D("8884.88") * 12) < 1
    assert _repay_with(D(100000), D(24), D(2000)) is None  # only covers the monthly interest


def test_due_dates_prefer_days_after_income():
    from app.engine.cleaning import clean

    options = due_date_options(clean(income_history([1000] * 6, day=10)), [5, 10, 15, 20])
    assert [(o.day, o.average_income_before) for o in options] == [(10, 1000), (15, 1000), (5, 0), (20, 0)]
    assert due_date_options([], [5]) == []


def post(api, **kw):
    r = api.post("/api/v1/repayment/options", json={"worker_id": "ravi", **kw})
    assert r.status_code == 200, r.text
    return r.json()["data"]


def test_api_ravi_durations(api):
    d = post(api)
    assert d["principal"] == "40186.30" and d["principal_basis"] == "derived_from_proposed_emi"
    plan = d["plan"]
    by_tenure = {o["tenure_months"]: o for o in plan["options"]}
    assert by_tenure[12]["emi"] == "3800.00" and by_tenure[12]["headroom"] == "700.00"
    assert by_tenure[12]["scenario_positions"] == {"normal": "4200.00", "lean": "-2800.00", "severe": "-10300.00"}
    assert by_tenure[6]["fits"] == [] and by_tenure[12]["fits"] == ["conservative"]
    assert plan["recommended_tenure_months"] == 12 and "lean and severe" in plan["explanation"]
    interest = [D(o["total_interest"]) for o in plan["options"]]
    emis = [D(o["emi"]) for o in plan["options"]]
    assert interest == sorted(interest) and emis == sorted(emis, reverse=True)


def test_api_lean_constraint_has_no_option_and_says_what_would_fit(api):
    plan = post(api, constraint="lean")["plan"]
    assert plan["status"] == "no_option_fits" and plan["recommended_tenure_months"] is None
    assert plan["emi_limit"] == "1000.00" and plan["amount_that_would_fit"] == "18913.93"
    smaller = post(api, constraint="lean", principal="18000")["plan"]
    assert smaller["recommended_tenure_months"] == 24
    assert post(api, constraint="severe")["plan"]["emi_limit"] == "0.00"


def test_api_instalments_and_due_dates(api):
    plan = post(api, instalments=["500", "3800", "4500"])["plan"]
    never, usual, faster = plan["instalments"]
    # Closed form for 4,500 a month: -ln(1 - 40186.30 x 0.02 / 4500) / ln(1.02) = 9.94, so 10 months
    assert never["months_needed"] is None and usual["months_needed"] == 12 and faster["months_needed"] == 10
    assert D(faster["total_interest"]) < D(usual["total_interest"])
    best = plan["due_dates"][0]
    assert plan["recommended_due_day"] == best["day"]
    assert D(best["average_income_before"]) == max(D(x["average_income_before"]) for x in plan["due_dates"])


def test_api_validation_and_missing_terms(api, new_worker):
    url = "/api/v1/repayment/options"
    for bad in ({"tenures_months": [0]}, {"tenures_months": []}, {"due_days": [31]}, {"principal": "0"}):
        assert api.post(url, json={"worker_id": "ravi", **bad}).status_code == 422
    assert api.post(url, json={"worker_id": new_worker()}).json()["error"]["code"] == "unprocessable"
    assert post(api, worker_id="imran")["plan"]["status"] == "insufficient_data"
