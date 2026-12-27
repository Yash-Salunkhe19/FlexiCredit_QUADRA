"""The demo data command: fills gaps, resets only the synthetic profiles, and refuses anything unclear."""

import pytest
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models import Assessment, Transaction, Worker
from app.services.assessments import create_assessment
from scripts import demo_data


def counts(db) -> dict[str, tuple[int, int]]:
    db.expire_all()
    of = lambda m, w: db.scalar(select(func.count()).select_from(m).where(m.worker_id == w))  # noqa: E731
    return {w: (of(Transaction, w), of(Assessment, w)) for w in db.scalars(select(Worker.id))}


def test_prepare_fills_gaps_once(db):
    assert demo_data.main([]) == 0
    first = counts(db)
    assert set(demo_data.IDS) <= set(first)
    assert all(first[w][0] > 0 and first[w][1] >= 1 for w in demo_data.IDS)
    assert demo_data.main([]) == 0
    assert counts(db) == first


def test_reset_restores_the_profiles_and_leaves_others_alone(db, new_worker):
    demo_data.main([])
    other = new_worker()
    ravi = db.get_one(Worker, "ravi")
    records = counts(db)["ravi"][0]
    create_assessment(db, ravi, ravi.proposed_emi)
    ravi.name = "Changed"
    db.commit()
    before = counts(db)
    assert before["ravi"][1] >= 2

    assert demo_data.main(["--reset", db.bind.url.database]) == 0
    after = counts(db)
    assert all(after[w][1] == 1 for w in demo_data.IDS)
    assert after["ravi"][0] == records
    assert after[other] == before[other]
    assert db.get_one(Worker, "ravi").name == "Ravi"


@pytest.mark.parametrize("args", [["--reset"], ["--reset", "another_database"], ["--rest"], ["--reset", "a", "b"]])
def test_unclear_requests_change_nothing(db, args, capsys):
    demo_data.main([])
    before = counts(db)
    assert demo_data.main(args) == 1
    assert "Nothing was changed" in capsys.readouterr().out
    assert counts(db) == before


def test_never_runs_in_production(db, monkeypatch):
    before = counts(db)
    production = get_settings().model_copy(update={"app_env": "production"})
    monkeypatch.setattr(demo_data, "get_settings", lambda: production)
    assert demo_data.main(["--reset", db.bind.url.database]) == 1
    assert counts(db) == before


def test_a_failed_reset_keeps_the_old_data(db, monkeypatch):
    demo_data.main([])
    before = counts(db)

    def broken(_):
        raise RuntimeError("stopped halfway")

    monkeypatch.setattr(demo_data, "seed", broken)
    with pytest.raises(RuntimeError):
        demo_data.main(["--reset", db.bind.url.database])
    with Session(db.bind) as fresh:
        assert counts(fresh) == before
