from app.engine.fairness import check_labels
from app.models.enums import Category
from tests.conftest import as_worker

URL = "/api/v1/fairness/check"
ALL = ["ravi", "meena", "arjun", "fatima", "suresh", "kavita", "imran"]


def test_detects_a_biased_evaluator():
    def biased(category):
        return {"maximum_affordable_emi": "3000" if category == Category.DAILY_WAGE else "4500", "outcome": "x"}

    r = check_labels(biased)
    assert not r.consistent
    assert [d.field for d in r.differences] == ["maximum_affordable_emi"]
    assert r.differences[0].values[Category.DAILY_WAGE] == "3000"


def test_detects_a_field_present_for_only_some_labels():
    r = check_labels(lambda c: {"a": "1"} | ({"extra": "1"} if c == Category.CAB else {}))
    assert [d.field for d in r.differences] == ["extra"]


def test_detects_bias_planted_in_the_real_pipeline(api, monkeypatch):
    """Proves the check reaches the real pipeline: a category rule added there is caught."""
    from dataclasses import replace

    from app.services import fairness

    original = fairness.financials_for

    def rigged(db, worker):
        f = original(db, worker)
        if worker.category_code != "freelancer":
            return f
        return replace(f, inputs=replace(f.inputs, liquidity_buffer=f.inputs.liquidity_buffer + 1000))

    monkeypatch.setattr(fairness, "financials_for", rigged)
    d = api.post(URL, json={"worker_ids": ["ravi"]}).json()["data"]
    assert d["profiles_with_differences"] == 1
    changed = {x["field"]: x["values"] for x in d["profiles"][0]["differences"]}
    assert changed["maximum_affordable_emi"]["freelancer"] == "3500.00"


def test_identical_finances_give_identical_results(api):
    d = api.post(URL, json={"worker_ids": ALL}).json()["data"]
    assert d["profiles_checked"] == 7 and d["profiles_with_differences"] == 0
    assert "not certify" in d["limitation"]
    ravi = d["profiles"][0]["outcomes"]
    assert set(ravi) == {c.value for c in Category}
    assert ravi["cab_driver"]["maximum_affordable_emi"] == "4500.00"


def test_check_changes_nothing_and_is_lender_only(api):
    api.post(URL, json={"worker_ids": ["ravi"]})
    assert api.get("/api/v1/workers/ravi").json()["data"]["category"] == "delivery_partner"
    assert api.post(URL, json={"worker_ids": ["ravi"]}, headers=as_worker("ravi")).status_code == 403
    assert api.post(URL, json={"worker_ids": ["ghost"]}).status_code == 404
