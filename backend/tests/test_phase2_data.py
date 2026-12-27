from collections import defaultdict
from decimal import Decimal

import pytest
from sqlalchemy import select, text
from sqlalchemy.exc import IntegrityError

from app.models import Transaction, Worker
from app.services.seed import PROFILES, seed
from tests.conftest import as_worker

RAVI_SORTED = [18500, 24000, 25500, 25500, 26000, 27000, 29000, 31000, 32000, 33000, 35000, 41500]


def test_migrations_match_models(database):
    from alembic.autogenerate import compare_metadata
    from alembic.migration import MigrationContext

    import app.models  # noqa: F401
    from app.db.base import Base

    with database.connect() as c:
        assert compare_metadata(MigrationContext.configure(c), Base.metadata) == []


def test_ravi_transactions_reproduce_agreed_monthly_net_earnings(db):
    rows = db.scalars(select(Transaction).where(Transaction.worker_id == "ravi")).all()
    noise = {"ravi-bank-0001"}
    net, essentials, emi = defaultdict(Decimal), defaultdict(Decimal), defaultdict(Decimal)
    for t in rows:
        m = t.txn_date.strftime("%Y-%m")
        if t.category == "earnings" and t.status == "completed" and t.reference_id not in noise:
            net[m] += t.amount
        elif t.category == "work_cost":
            net[m] -= t.amount
        elif t.category in ("rent", "groceries", "utilities", "household"):
            essentials[m] += t.amount
        elif t.category == "emi_payment":
            emi[m] += t.amount
    assert sorted(net.values()) == RAVI_SORTED
    assert set(essentials.values()) == {Decimal(15000)} and len(essentials) == 12
    assert set(emi.values()) == {Decimal(3500)}


def test_ravi_profile_api(api):
    data = api.get("/api/v1/workers/ravi/financial-profile").json()["data"]
    assert data["worker"]["liquidity_buffer"] == "2500.00"
    assert data["worker"]["proposed_emi"] == "3800.00"
    assert data["total_existing_emi"] == "3500.00"
    assert data["worker"]["is_synthetic"] is True
    assert len(data["income_sources"]) == 3


def test_relationships_and_all_categories(db):
    ravi = db.get(Worker, "ravi")
    assert ravi.category.label == "Delivery partner"
    assert {s.name for s in ravi.scenarios} == {"normal", "lean", "severe"}
    assert {p.category for p in PROFILES} == {
        "delivery_partner",
        "cab_driver",
        "freelancer",
        "daily_wage_earner",
    }


def test_seed_is_repeatable(db):
    assert seed(db) == []


def test_create_list_and_search(api, new_worker):
    wid = new_worker(name="Zubeda Unique")
    listing = api.get("/api/v1/workers", params={"search": "zubeda"}).json()["data"]
    assert listing["total"] == 1 and listing["items"][0]["id"] == wid
    assert listing["items"][0]["assessment_status"] == "not_assessed"
    cabs = api.get("/api/v1/workers", params={"category": "cab_driver"}).json()["data"]["items"]
    assert {"meena", "imran"} <= {w["id"] for w in cabs}
    assert api.get("/api/v1/workers", params={"search": "%"}).json()["data"]["total"] == 0


def test_duplicate_worker_id_conflicts(api, new_worker):
    wid = new_worker()
    r = api.post(
        "/api/v1/workers",
        json={"id": wid, "name": "Again", "category": "freelancer", "liquidity_buffer": "0"},
    )
    assert r.status_code == 409 and r.json()["error"]["code"] == "conflict"


@pytest.mark.parametrize(
    "change",
    [
        {"category": "astronaut"},
        {"liquidity_buffer": "-1"},
        {"proposed_emi": "0"},
        {"name": ""},
        {"liquidity_buffer": "1.234"},
        {"liquidity_buffer": "NaN"},
        {"surprise": 1},
        {"id": "bad id!"},
    ],
)
def test_invalid_worker_rejected(api, change):
    body = {"name": "X", "category": "freelancer", "liquidity_buffer": "100"} | change
    r = api.post("/api/v1/workers", json=body)
    assert r.status_code == 422 and r.json()["error"]["details"]


def test_database_rejects_bad_rows(db):
    for row in (
        Transaction(worker_id="ravi", amount=Decimal(-5), channel="cash_log"),
        Transaction(worker_id="missing", amount=Decimal(5), channel="cash_log"),
        Transaction(id="ravi-0001", worker_id="ravi", amount=Decimal(5), channel="cash_log"),
    ):
        db.add(row)
        with pytest.raises(IntegrityError):
            db.flush()
        db.rollback()
        db.expunge_all()


def test_demo_access_scoping(api):
    url = "/api/v1/workers/ravi/financial-profile"
    assert api.get(url, headers=as_worker("ravi")).status_code == 200
    assert api.get(url, headers=as_worker("meena")).status_code == 403
    assert api.get("/api/v1/workers", headers=as_worker("ravi")).status_code == 403
    assert api.get(url, headers={"X-Demo-Role": "admin"}).status_code == 401
    assert api.get("/api/v1/workers/ghost").status_code == 404


def test_transactions_are_role_appropriate(api):
    url = "/api/v1/workers/ravi/transactions?limit=500"
    lender = api.get(url).json()["data"]
    worker = api.get(url, headers=as_worker("ravi")).json()["data"]
    assert lender["total"] == worker["total"] > 100
    assert all(t["description"] is None for t in lender["items"])
    assert all(t["description"] for t in worker["items"])
    accounts = {t["counterparty_account"] for t in lender["items"]} - {None}
    assert accounts == {"****0002"}


def test_deleting_worker_cascades(db, api, new_worker):
    wid = new_worker()
    db.execute(text("DELETE FROM workers WHERE id = :i"), {"i": wid})
    count = db.scalar(text("SELECT count(*) FROM income_sources WHERE worker_id = :i"), {"i": wid})
    assert count == 0
    db.rollback()
