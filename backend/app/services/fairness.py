from sqlalchemy.orm import Session

from app.engine.fairness import FairnessResult, check_labels, comparable
from app.models import Worker
from app.models.enums import Category
from app.services.affordability import financials_for
from app.services.assessments import evaluate


def check_worker(db: Session, worker: Worker) -> FairnessResult:
    """Run the real pipeline, records included, once per label.

    The label is changed in memory only: autoflush is off and the session is rolled back, so nothing is saved.
    """

    def run(category: Category) -> dict[str, str]:
        worker.category_code = category.value
        return comparable(evaluate(worker, financials_for(db, worker)))

    try:
        with db.no_autoflush:
            return check_labels(run)
    finally:
        db.rollback()
