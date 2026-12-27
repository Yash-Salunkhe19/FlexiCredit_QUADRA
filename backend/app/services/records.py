"""Bridge between stored records and the pure engine."""

from collections.abc import Sequence
from dataclasses import asdict, dataclass

from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.errors import ConflictError, UnprocessableError
from app.engine.cashflow import DataQuality, MonthFlow, data_quality, monthly_flows
from app.engine.cleaning import Cleaned, Txn, clean
from app.models import BalanceSnapshot, MonthlySummary, Transaction, Worker
from app.schemas.transactions import IngestRequest


@dataclass(frozen=True)
class WorkerRecords:
    cleaned: list[Cleaned]
    flows: list[MonthFlow]
    quality: DataQuality


def to_engine(t: Transaction) -> Txn:
    return Txn(
        id=t.id,
        txn_date=t.txn_date,
        amount=t.amount,
        direction=t.direction,
        category=t.category,
        channel=t.channel,
        status=t.status,
        description=t.description,
        source_id=t.source_id,
        reference_id=t.reference_id,
        related_reference_id=t.related_reference_id,
        counterparty_account=t.counterparty_account,
    )


def analyse(transactions: Sequence[Transaction], own_accounts: list[str]) -> WorkerRecords:
    cleaned = clean([to_engine(t) for t in transactions], own_accounts)
    return WorkerRecords(cleaned, monthly_flows(cleaned), data_quality(cleaned))


def load_records(db: Session, worker: Worker) -> WorkerRecords:
    rows = db.scalars(select(Transaction).where(Transaction.worker_id == worker.id).order_by(Transaction.id)).all()
    return analyse(rows, worker.own_accounts)


def refresh_summaries(db: Session, worker: Worker) -> WorkerRecords:
    """Rebuild the stored monthly summaries. The caller commits."""
    records = load_records(db, worker)
    db.execute(delete(MonthlySummary).where(MonthlySummary.worker_id == worker.id))
    db.add_all(MonthlySummary(worker_id=worker.id, **asdict(f)) for f in records.flows)
    db.flush()
    return records


def ingest(db: Session, worker: Worker, data: IngestRequest) -> WorkerRecords:
    """Store the raw records and refresh summaries in one database transaction: all or nothing."""
    known = {s.id for s in worker.income_sources}
    unknown = sorted({t.source_id for t in data.transactions if t.source_id} - known)
    if unknown:
        raise UnprocessableError("Some income sources do not belong to this worker.", [{"source_id": s} for s in unknown])
    # Lock the worker so two simultaneous uploads cannot overwrite each other's summaries.
    db.execute(select(Worker.id).where(Worker.id == worker.id).with_for_update())
    db.add_all(Transaction(worker_id=worker.id, **t.model_dump(exclude_none=True)) for t in data.transactions)
    db.add_all(BalanceSnapshot(worker_id=worker.id, **b.model_dump()) for b in data.balances)
    try:
        db.flush()
    except IntegrityError as exc:
        db.rollback()
        raise ConflictError("A transaction id or balance date in this upload already exists.") from exc
    records = refresh_summaries(db, worker)
    db.commit()
    return records
