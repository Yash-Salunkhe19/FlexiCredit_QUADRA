from decimal import Decimal

import pytest

from app.engine.resilience import measure_resilience
from app.engine.stress import run_stress_test
from tests.builders import ravi_inputs

D = Decimal
RAVI = {"normal": D(29000), "lean": D(22000), "severe": D(14500)}


def score(variation="19.8", incomes=RAVI, **changes):
    i = ravi_inputs(**changes)
    return measure_resilience(i, run_stress_test(i, incomes), None if variation is None else D(variation))


def test_ravi_by_hand():
    r = score()
    # Savings 6,000 / 18,500 = 0.32 months -> 40 x 0.324 / 3 = 4.3; normal only -> 10; 20 x (1 - 19.8/50) = 12.1
    assert [f.points for f in r.factors] == [D("4.3"), 10, D("12.1")]
    assert (r.score, r.level) == (D("26.4"), "low")


def test_bounds():
    rich = {k: D(100000) for k in RAVI}
    assert score("0", rich, savings=10**7).score == 100
    assert score("80", {k: D(0) for k in RAVI}, savings=0).score == 0
    assert sum(f.maximum_points for f in score().factors) == 100
    assert score(essential_expenses=0, existing_emi=0).factors[0].points == 40  # nothing to cover


@pytest.mark.parametrize("savings, level", [(0, "low"), (55500, "moderate")])  # 0 + 10 + 12.1 = 22.1 and 40 + 10 + 12.1 = 62.1
def test_levels(savings, level):
    assert score(savings=savings).level == level
    assert score("0", {k: D(100000) for k in RAVI}, savings=savings + 1000).level == ("moderate" if savings == 0 else "strong")


def test_more_savings_never_lowers_the_score():
    scores = [score(savings=s).score for s in range(0, 80000, 5000)]
    assert scores == sorted(scores)


def test_insufficient_data():
    assert score(savings=None).score is None and score(variation=None).status == "insufficient_data"


def test_api_matches_assessment_and_avoids_credit_score_claims(api):
    d = api.get("/api/v1/affordability/ravi/resilience").json()["data"]
    assert d["score"] == "26.4" and "not a credit score" in d["disclaimer"]
    a = api.post("/api/v1/assessments", json={"worker_id": "ravi"}).json()["data"]
    assert a["result"]["resilience"] == d and a["engine_version"] == "1.1.0"
    assert api.get("/api/v1/affordability/imran/resilience").json()["data"]["status"] == "insufficient_data"


def test_snapshots_from_the_previous_engine_still_load(api, db):
    from app.models import Assessment

    a = api.post("/api/v1/assessments", json={"worker_id": "meena"}).json()["data"]
    row = db.get(Assessment, a["id"])
    row.result = {k: v for k, v in row.result.items() if k != "resilience"}
    db.commit()
    r = api.get(f"/api/v1/assessments/{a['id']}")
    assert r.status_code == 200 and r.json()["data"]["result"]["resilience"] is None
