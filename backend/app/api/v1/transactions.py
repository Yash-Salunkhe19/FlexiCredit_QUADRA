from collections import Counter, defaultdict
from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, Query
from sqlalchemy import select

from app.api.deps import Db, User, load_worker
from app.core.responses import ApiResponse, ok
from app.engine.cashflow import missing_months
from app.models import MonthlySummary, Transaction
from app.schemas.transactions import (
    CashFlow,
    CleanedTransactionList,
    CleanedTransactionOut,
    CleaningSummary,
    DataQualityOut,
    IngestRequest,
    IngestResult,
)
from app.schemas.workers import MonthlySummaryOut
from app.services import records as service
from app.services.workers import transaction_out

router = APIRouter(prefix="/transactions", tags=["transactions"])
WorkerId = Annotated[str, Query(max_length=64)]


@router.post("/ingest", status_code=201)
def ingest(data: IngestRequest, db: Db, user: User) -> ApiResponse[IngestResult]:
    """Store synthetic records from any supported feed, then clean and summarise them."""
    worker = load_worker(db, user, data.worker_id)
    result = service.ingest(db, worker, data)
    return ok(
        IngestResult(
            worker_id=worker.id,
            received_transactions=len(data.transactions),
            received_balances=len(data.balances),
            data_quality=DataQualityOut.model_validate(result.quality),
        )
    )


@router.get("")
def list_cleaned(
    worker_id: WorkerId,
    db: Db,
    user: User,
    classification: Annotated[str | None, Query(max_length=40)] = None,
    limit: Annotated[int, Query(ge=1, le=500)] = 100,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> ApiResponse[CleanedTransactionList]:
    """Records with their provenance, how each was classified, and why."""
    worker = load_worker(db, user, worker_id)
    rows = {t.id: t for t in db.scalars(select(Transaction).where(Transaction.worker_id == worker.id))}
    cleaned = [c for c in service.load_records(db, worker).cleaned if classification in (None, c.kind.value)]
    cleaned.sort(key=lambda c: (c.txn.txn_date is not None, c.txn.txn_date, c.txn.id), reverse=True)
    items = [
        CleanedTransactionOut(
            **transaction_out(rows[c.txn.id], user.role).model_dump(),
            classification=c.kind.value,
            reason=c.reason,
            counted_amount=c.effect,
            counted_in_month=c.month,
            flags=c.flags,
        )
        for c in cleaned[offset : offset + limit]
    ]
    return ok(CleanedTransactionList(items=items, total=len(cleaned)))


@router.get("/cleaning-summary")
def cleaning_summary(worker_id: WorkerId, db: Db, user: User) -> ApiResponse[CleaningSummary]:
    worker = load_worker(db, user, worker_id)
    records = service.load_records(db, worker)
    totals: dict[str, Decimal] = defaultdict(Decimal)
    for c in records.cleaned:
        if c.included:
            totals[c.kind.value] += c.effect
    return ok(
        CleaningSummary(
            worker_id=worker.id,
            data_quality=DataQualityOut.model_validate(records.quality),
            totals_by_classification=totals,
            records_by_channel=Counter(c.txn.channel.value for c in records.cleaned),
        )
    )


@router.get("/monthly-cash-flow")
def monthly_cash_flow(worker_id: WorkerId, db: Db, user: User) -> ApiResponse[CashFlow]:
    worker = load_worker(db, user, worker_id)
    rows = db.scalars(select(MonthlySummary).where(MonthlySummary.worker_id == worker.id).order_by(MonthlySummary.month)).all()
    return ok(
        CashFlow(
            worker_id=worker.id,
            months=[MonthlySummaryOut.model_validate(r) for r in rows],
            missing_months=missing_months(rows),
            zero_income_months=[r.month for r in rows if r.gross_income == 0],
        )
    )
