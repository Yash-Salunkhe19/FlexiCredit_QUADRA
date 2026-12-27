from decimal import Decimal

import pytest

from app.engine.messages import Message, format_inr, render
from tests.conftest import as_worker

URL = "/api/v1/assessments"
ALL = ["ravi", "meena", "arjun", "fatima", "suresh", "kavita", "imran"]


def create(api, worker, **kw):
    r = api.post(URL, json={"worker_id": worker, **kw})
    assert r.status_code == 201, r.text
    return r.json()["data"]


def explain(api, assessment_id, language="en"):
    r = api.get(f"{URL}/{assessment_id}/explanation", params={"language": language})
    assert r.status_code == 200, r.text
    return r.json()["data"]


def test_ravi_assessment(api):
    a = create(api, "ravi")
    r = a["result"]
    assert a["outcome"] == "conditional"
    assert r["income"]["conservative_income"] == "25500.00"
    assert r["affordability"]["maximum_affordable_emi"] == "4500.00"
    assert r["affordability"]["repayment_headroom"] == "700.00"
    assert [s["cash_above_buffer"] for s in r["stress"]["scenarios"]] == ["4200.00", "-2800.00", "-10300.00"]
    e = explain(api, a["id"])
    texts = [m["text"] for m in e["explanation"]]
    assert "₹4,500" in next(t for t in texts if "another monthly instalment" in t)
    assert {m["code"] for m in e["risks"]} == {"risk_scenario_new_emi", "risk_scenario_existing", "risk_low_savings"}
    recs = {m["code"]: m["params"] for m in e["recommendations"]}
    assert recs["rec_emi_for_lean"] == {"amount": "1000.00"}
    assert recs["rec_build_savings"] == {"amount": "12500.00"}  # 15,000 + 3,500 - 6,000


@pytest.mark.parametrize("worker", ALL)
def test_assessment_matches_every_underlying_endpoint(api, worker):
    a = create(api, worker)["result"]

    def get(path):
        return api.get(f"/api/v1/{path}").json()["data"]

    assert a["affordability"] == get(f"affordability/{worker}")
    assert a["income"] == get(f"income/{worker}/analytics")
    assert a["stress"] == get(f"stress-tests/{worker}/comparison")
    assert a["baseline"] == get(f"stress-tests/{worker}/baseline-comparison")


@pytest.mark.parametrize("worker", ALL)
@pytest.mark.parametrize("emi", [None, "1", "99999"])
def test_explanations_never_contradict_the_numbers(api, worker, emi):
    a = create(api, worker, **({"proposed_emi": emi} if emi else {}))
    e = explain(api, a["id"])
    aff, stress = a["result"]["affordability"], a["result"]["stress"]
    messages = {m["code"]: m for m in e["explanation"]}
    for m in e["explanation"] + e["risks"] + e["recommendations"]:
        assert "{" not in m["text"] and "approve " not in m["text"].lower()
    headroom = aff["repayment_headroom"]
    if aff["status"] == "insufficient_data":
        assert a["outcome"] == "insufficient_data"
        assert not {"maximum_emi", "within_maximum", "exceeds_maximum"} & set(messages)
        return
    assert ("within_maximum" in messages) == (Decimal(headroom) > 0)
    if "maximum_emi" in messages:
        assert messages["maximum_emi"]["params"]["amount"] == aff["maximum_affordable_emi"]
        assert format_inr(aff["maximum_affordable_emi"]) in messages["maximum_emi"]["text"]
    shown = [m for m in e["explanation"] if m["code"].startswith("scenario_")]
    for m, s in zip(shown, stress["scenarios"], strict=True):
        cash = Decimal(s["cash_above_buffer"])
        assert m["code"] == ("scenario_ok" if cash >= 0 else "scenario_short")
        assert Decimal(m["params"]["amount"]) == abs(cash)
    all_ok = all(Decimal(s["cash_above_buffer"]) >= 0 for s in stress["scenarios"])
    expected = "outside_capacity" if Decimal(headroom) < 0 else "within_capacity" if all_ok else "conditional"
    assert a["outcome"] == expected and f"outcome_{expected}" in messages


def test_history_is_an_unchanging_snapshot(api, new_worker):
    wid = new_worker()
    first = create(api, wid)
    assert first["outcome"] == "insufficient_data"
    rows = [
        {"txn_date": f"2026-{m:02d}-0{d}", "amount": a, "direction": x, "category": c, "channel": "cash_log"}
        for m in range(1, 8)
        for d, a, x, c in ((1, "20000", "credit", "earnings"), (2, "5000", "debit", "rent"))
    ]
    api.post("/api/v1/transactions/ingest", json={"worker_id": wid, "transactions": rows})
    second = create(api, wid)
    assert second["result"]["affordability"]["maximum_affordable_emi"] == "12500.00"
    assert api.get(f"{URL}/{first['id']}").json()["data"] == first
    items = api.get(URL, params={"worker_id": wid}).json()["data"]["items"]
    assert [i["id"] for i in items] == [second["id"], first["id"]]
    listed = api.get("/api/v1/workers?limit=100").json()["data"]["items"]
    assert next(w for w in listed if w["id"] == wid)["assessment_status"] == second["outcome"]


def test_role_views_share_the_same_numbers(api):
    a = create(api, "ravi")
    lender = api.get(f"{URL}/{a['id']}").json()["data"]["result"]
    worker = api.get(f"{URL}/{a['id']}", headers=as_worker("ravi")).json()["data"]["result"]
    assert worker["affordability"] == lender["affordability"] and worker["stress"] == lender["stress"]
    assert worker["baseline"] is None and worker["record_ids"] is None and lender["record_ids"]
    assert api.get(f"{URL}/{a['id']}", headers=as_worker("meena")).status_code == 404
    assert api.get(f"{URL}/{a['id']}/explanation", headers=as_worker("meena")).status_code == 404


def test_recommendations_endpoint(api, new_worker):
    assert api.get(f"/api/v1/recommendations/{new_worker()}").status_code == 404
    a = create(api, "arjun")
    d = api.get("/api/v1/recommendations/arjun").json()["data"]
    assert d["assessment_id"] == a["id"] and d["recommendations"]


def test_rupee_format():
    cases = {"0": "₹0", "999": "₹999", "4500.00": "₹4,500", "1234567.5": "₹12,34,567.50", "-10300": "-₹10,300"}
    assert {k: format_inr(k) for k in cases} == cases
    assert render(Message("existing_emi", {"amount": "3500.00"})) == "Existing EMIs take ₹3,500 a month."
