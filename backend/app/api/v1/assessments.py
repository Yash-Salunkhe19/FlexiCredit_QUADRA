from typing import Annotated

from fastapi import APIRouter, Depends, Query

from app.api.deps import Db, PathWorker, User, load_worker
from app.core.errors import NotFoundError
from app.core.responses import ApiResponse, ok
from app.models import Assessment
from app.models.enums import Language
from app.schemas.assessments import (
    AssessmentHistory,
    AssessmentListItem,
    AssessmentOut,
    AssessmentRequest,
    ExplanationOut,
    RecommendationsOut,
)
from app.services import assessments as service

router = APIRouter(prefix="/assessments", tags=["assessments"])
recommendations_router = APIRouter(prefix="/recommendations", tags=["recommendations"])


def _load(assessment_id: str, db: Db, user: User) -> Assessment:
    row = db.get(Assessment, assessment_id)
    # Same answer for "missing" and "someone else's", so ids cannot be probed.
    if row is None or (user.role == "worker" and row.worker_id != user.worker_id):
        raise NotFoundError("The assessment was not found.")
    return row


Loaded = Annotated[Assessment, Depends(_load)]


@router.post("", status_code=201)
def create(data: AssessmentRequest, db: Db, user: User) -> ApiResponse[AssessmentOut]:
    """Run the full engine and save the result as an unchangeable snapshot. Never approves or rejects."""
    worker = load_worker(db, user, data.worker_id)
    return ok(service.assessment_out(service.create_assessment(db, worker, data.proposed_emi), user.role))


@router.get("")
def history(
    worker_id: Annotated[str, Query(max_length=64)], db: Db, user: User, limit: Annotated[int, Query(ge=1, le=100)] = 20
) -> ApiResponse[AssessmentHistory]:
    worker = load_worker(db, user, worker_id)
    items = [
        AssessmentListItem(
            id=r.id,
            created_at=r.created_at,
            engine_version=r.engine_version,
            outcome=r.outcome,
            maximum_affordable_emi=r.result["affordability"]["maximum_affordable_emi"],
            proposed_emi=r.result["affordability"]["proposed_emi"],
        )
        for r in service.history(db, worker.id, limit)
    ]
    return ok(AssessmentHistory(worker_id=worker.id, items=items))


@router.get("/{assessment_id}")
def get_assessment(row: Loaded, user: User) -> ApiResponse[AssessmentOut]:
    return ok(service.assessment_out(row, user.role))


@router.get("/{assessment_id}/explanation")
def get_explanation(row: Loaded, language: Language = Language.EN) -> ApiResponse[ExplanationOut]:
    return ok(
        ExplanationOut(
            assessment_id=row.id,
            language=language,
            outcome=row.outcome,
            summary=service.to_out(f"outcome_{row.outcome}", {}, language).text,
            explanation=service.section(row, "explanation", language),
            risks=service.section(row, "risks", language),
            recommendations=[service.to_out(r.code, r.params, language) for r in row.recommendations],
        )
    )


@recommendations_router.get("/{worker_id}")
def recommendations(worker: PathWorker, db: Db, language: Language | None = None) -> ApiResponse[RecommendationsOut]:
    """Recommendations from the latest assessment, in the worker's language unless another is requested."""
    row = service.latest(db, worker.id)
    lang = language or worker.preferred_language
    return ok(
        RecommendationsOut(
            worker_id=worker.id,
            assessment_id=row.id,
            outcome=row.outcome,
            recommendations=[service.to_out(r.code, r.params, lang) for r in row.recommendations],
        )
    )
