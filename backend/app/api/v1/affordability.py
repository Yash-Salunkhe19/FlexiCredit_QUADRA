from dataclasses import replace

from fastapi import APIRouter

from app.api.deps import Db, PathWorker, User, load_worker
from app.core.responses import ApiResponse, ok
from app.engine.affordability import calculate_affordability
from app.schemas.affordability import (
    AffordabilityOut,
    AffordabilityRequest,
    CompareOut,
    CompareRequest,
    EmiComparison,
    ResilienceOut,
)
from app.services.affordability import financials_for
from app.services.assessments import evaluate

router = APIRouter(prefix="/affordability", tags=["affordability"])


@router.post("/calculate")
def calculate(data: AffordabilityRequest, db: Db, user: User) -> ApiResponse[AffordabilityOut]:
    """Calculate affordability, optionally for a different proposed EMI. Nothing is stored."""
    worker = load_worker(db, user, data.worker_id)
    result = calculate_affordability(financials_for(db, worker, data.proposed_emi).inputs)
    return ok(AffordabilityOut.model_validate(result))


@router.post("/compare")
def compare(data: CompareRequest, db: Db, user: User) -> ApiResponse[CompareOut]:
    """Compare one or more proposed EMIs against the maximum affordable EMI."""
    worker = load_worker(db, user, data.worker_id)
    inputs = financials_for(db, worker).inputs
    results = [calculate_affordability(replace(inputs, proposed_emi=e)) for e in data.proposed_emis]
    return ok(
        CompareOut(
            worker_id=worker.id,
            maximum_affordable_emi=results[0].maximum_affordable_emi,
            comparisons=[EmiComparison.model_validate(r) for r in results],
        )
    )


@router.get("/{worker_id}")
def get_affordability(worker: PathWorker, db: Db) -> ApiResponse[AffordabilityOut]:
    """Current affordability for the worker's stored proposed EMI."""
    return ok(AffordabilityOut.model_validate(calculate_affordability(financials_for(db, worker).inputs)))


@router.get("/{worker_id}/resilience")
def get_resilience(worker: PathWorker, db: Db) -> ApiResponse[ResilienceOut]:
    """Explainable cushion indicator. Not a credit score."""
    return ok(ResilienceOut.model_validate(evaluate(worker, financials_for(db, worker)).resilience))
