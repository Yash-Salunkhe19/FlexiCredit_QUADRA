from dataclasses import asdict
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import NotFoundError
from app.engine.assessment import ENGINE_VERSION, AssessmentResult, assess
from app.engine.messages import Message, render
from app.models import Assessment, Recommendation, Worker
from app.schemas.assessments import AssessmentData, AssessmentOut, MessageOut
from app.services.affordability import WorkerFinancials, financials_for
from app.services.stress import scenario_incomes


def evaluate(worker: Worker, financials: WorkerFinancials) -> AssessmentResult:
    return assess(financials.inputs, financials.income, financials.records.quality, scenario_incomes(worker, financials))


def create_assessment(db: Session, worker: Worker, proposed_emi: Decimal | None) -> Assessment:
    financials = financials_for(db, worker, proposed_emi)
    result = evaluate(worker, financials)
    data = AssessmentData.model_validate(
        {
            "income": result.income,
            "quality": result.quality,
            "affordability": result.affordability,
            "stress": result.stress,
            "baseline": result.baseline,
            "resilience": result.resilience,
            "record_ids": [c.txn.id for c in financials.records.cleaned if c.included],
        }
    )
    row = Assessment(
        worker_id=worker.id,
        engine_version=ENGINE_VERSION,
        outcome=result.outcome,
        result=data.model_dump(mode="json"),
        explanation=[{"section": "explanation", **asdict(m)} for m in result.explanation]
        + [{"section": "risks", **asdict(m)} for m in result.risks],
        recommendations=[Recommendation(code=m.code, params=m.params) for m in result.recommendations],
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


def assessment_out(row: Assessment, role: str) -> AssessmentOut:
    out = AssessmentOut.model_validate(row)
    if role == "worker":  # the worker app shows results, not the lender's method comparison or audit trail
        out.result.baseline = None
        out.result.record_ids = None
    return out


def history(db: Session, worker_id: str, limit: int) -> list[Assessment]:
    return list(
        db.scalars(
            select(Assessment)
            .where(Assessment.worker_id == worker_id)
            .order_by(Assessment.created_at.desc(), Assessment.id)
            .limit(limit)
        )
    )


def latest(db: Session, worker_id: str) -> Assessment:
    rows = history(db, worker_id, 1)
    if not rows:
        raise NotFoundError("This worker has not been assessed yet.")
    return rows[0]


def to_out(code: str, params: dict[str, str], language: str) -> MessageOut:
    return MessageOut(code=code, params=params, text=render(Message(code, params), language))


def section(row: Assessment, name: str, language: str) -> list[MessageOut]:
    return [to_out(m["code"], m["params"], language) for m in row.explanation if m["section"] == name]
