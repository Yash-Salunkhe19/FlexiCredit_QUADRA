"""Prepare the synthetic demo data. Run from the backend folder.

python scripts/demo_data.py                    add missing profiles, and a first assessment where there is none
python scripts/demo_data.py --reset DATABASE   put the seven synthetic profiles back to their starting state

A reset deletes every record and saved assessment of the seven profiles, so the database must be named to confirm.
Other workers are never touched. Neither command runs when APP_ENV is production.
"""

import pathlib
import sys

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent))

from app.core.config import get_settings  # noqa: E402
from app.db.base import Base  # noqa: E402
from app.db.session import get_engine  # noqa: E402
from app.models import Assessment, Transaction, Worker  # noqa: E402
from app.services.assessments import create_assessment  # noqa: E402
from app.services.seed import PROFILES, seed  # noqa: E402

IDS = [p.id for p in PROFILES]


def clear(db: Session) -> None:
    """Delete the synthetic profiles and everything stored about them."""
    mine = select(Assessment.id).where(Assessment.worker_id.in_(IDS))
    for table in reversed(Base.metadata.sorted_tables):
        if "worker_id" in table.c:
            db.execute(delete(table).where(table.c.worker_id.in_(IDS)))
        elif "assessment_id" in table.c:
            db.execute(delete(table).where(table.c.assessment_id.in_(mine)))
    db.execute(delete(Worker).where(Worker.id.in_(IDS)))


def prepare(db: Session) -> tuple[list[str], list[str]]:
    """Add what is missing. Returns the profiles added and the profiles assessed."""
    added = seed(db)
    assessed = []
    for worker_id in IDS:
        if not db.scalar(select(func.count()).select_from(Assessment).where(Assessment.worker_id == worker_id)):
            worker = db.get_one(Worker, worker_id)
            create_assessment(db, worker, worker.proposed_emi)
            assessed.append(worker_id)
    return added, assessed


def main(args: list[str]) -> int:
    if get_settings().app_env == "production":
        print("Stopped: APP_ENV is production. This command is only for synthetic demo data.")
        return 1
    engine = get_engine()
    name = engine.url.database
    if args and (args[0] != "--reset" or args[1:] != [name]):
        print(f"Nothing was changed. The configured database is {name}. To reset its synthetic profiles, run:")
        print(f"  python scripts/demo_data.py --reset {name}")
        return 1
    with Session(engine) as db:
        if args:
            clear(db)  # committed together with the new profiles, so a failure leaves the old ones in place
        added, assessed = prepare(db)
        print(f"Database {name}: {len(added)} profiles added, {len(assessed)} first assessments saved.")
        for model in (Worker, Transaction, Assessment):
            print(f"  {model.__tablename__}: {db.scalar(select(func.count()).select_from(model))}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
