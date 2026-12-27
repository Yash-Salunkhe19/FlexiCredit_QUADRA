from fastapi import APIRouter

from app.api.deps import Db, PathWorker, User, load_worker
from app.core.responses import ApiResponse, ok
from app.engine.stress import compare_with_baseline
from app.schemas.stress import BaselineOut, StressOut, StressRequest
from app.services.affordability import financials_for
from app.services.stress import stress_for

router = APIRouter(prefix="/stress-tests", tags=["stress tests"])


@router.post("/run")
def run(data: StressRequest, db: Db, user: User) -> ApiResponse[StressOut]:
    """Run the three scenarios, optionally with other incomes, factors or EMI. Nothing is stored."""
    worker = load_worker(db, user, data.worker_id)
    financials = financials_for(db, worker, data.proposed_emi)
    return ok(StressOut.model_validate(stress_for(worker, financials, data.scenario_incomes, data.income_factors)))


@router.get("/{worker_id}/comparison")
def comparison(worker: PathWorker, db: Db) -> ApiResponse[StressOut]:
    return ok(StressOut.model_validate(stress_for(worker, financials_for(db, worker))))


@router.get("/{worker_id}/baseline-comparison")
def baseline(worker: PathWorker, db: Db) -> ApiResponse[BaselineOut]:
    """Average-income estimate beside the conservative-income assessment."""
    return ok(BaselineOut.model_validate(compare_with_baseline(financials_for(db, worker).inputs)))
