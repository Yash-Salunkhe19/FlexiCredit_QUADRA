from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.errors import ConflictError
from app.models import (
    Assessment,
    BalanceSnapshot,
    IncomeSource,
    MonthlySummary,
    Obligation,
    StressScenario,
    Transaction,
    Worker,
)
from app.schemas.workers import (
    BalanceOut,
    FinancialProfile,
    IncomeSourceOut,
    MonthlySummaryOut,
    ObligationOut,
    TransactionOut,
    WorkerCreate,
    WorkerListItem,
    WorkerOut,
)


def worker_out(w: Worker) -> WorkerOut:
    return WorkerOut(
        id=w.id,
        name=w.name,
        category=w.category_code,
        category_label=w.category.label,
        city=w.city,
        preferred_language=w.preferred_language,
        is_synthetic=w.is_synthetic,
        liquidity_buffer=w.liquidity_buffer,
        proposed_emi=w.proposed_emi,
        proposed_tenure_months=w.proposed_tenure_months,
        proposed_annual_rate_pct=w.proposed_annual_rate_pct,
    )


def create_worker(db: Session, data: WorkerCreate) -> Worker:
    fields = data.model_dump(
        exclude={"category", "income_sources", "obligations", "balance", "scenario_incomes"},
        exclude_none=True,
    )
    worker = Worker(
        **fields,
        category_code=data.category.value,
        income_sources=[IncomeSource(**s.model_dump(exclude_none=True)) for s in data.income_sources],
        obligations=[Obligation(**o.model_dump()) for o in data.obligations],
        balances=[BalanceSnapshot(**data.balance.model_dump())] if data.balance else [],
        scenarios=[StressScenario(name=n, monthly_income=v) for n, v in data.scenario_incomes.items()],
    )
    db.add(worker)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise ConflictError("A worker or income source with this identifier already exists.") from exc
    db.refresh(worker)
    return worker


def list_workers(
    db: Session, category: str | None, search: str | None, limit: int, offset: int
) -> tuple[list[WorkerListItem], int]:
    query = select(Worker)
    if category:
        query = query.where(Worker.category_code == category)
    if search:
        query = query.where(Worker.name.icontains(search, autoescape=True))
    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    workers = db.scalars(query.order_by(Worker.name, Worker.id).limit(limit).offset(offset)).all()
    latest = dict(
        db.execute(
            select(Assessment.worker_id, Assessment.outcome)
            .where(Assessment.worker_id.in_([w.id for w in workers]))
            .distinct(Assessment.worker_id)
            .order_by(Assessment.worker_id, Assessment.created_at.desc())
        )
        .tuples()
        .all()
    )
    items = [WorkerListItem(**worker_out(w).model_dump(), assessment_status=latest.get(w.id, "not_assessed")) for w in workers]
    return items, total


def list_transactions(db: Session, worker_id: str, limit: int, offset: int) -> tuple[list[Transaction], int]:
    query = select(Transaction).where(Transaction.worker_id == worker_id)
    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    rows = db.scalars(query.order_by(Transaction.txn_date.desc().nulls_first(), Transaction.id).limit(limit).offset(offset)).all()
    return list(rows), total


def transaction_out(t: Transaction, role: str) -> TransactionOut:
    """Lenders see provenance but not free-text descriptions or full account identifiers."""
    out = TransactionOut.model_validate(t)
    if role == "lender":
        out.description = None
        if out.counterparty_account:
            out.counterparty_account = "****" + out.counterparty_account[-4:]
    return out


def financial_profile(db: Session, w: Worker) -> FinancialProfile:
    summaries = db.scalars(select(MonthlySummary).where(MonthlySummary.worker_id == w.id).order_by(MonthlySummary.month)).all()
    count = db.scalar(select(func.count()).select_from(Transaction).where(Transaction.worker_id == w.id)) or 0
    return FinancialProfile(
        worker=worker_out(w),
        income_sources=[IncomeSourceOut.model_validate(s) for s in w.income_sources],
        obligations=[ObligationOut.model_validate(o) for o in w.obligations],
        total_existing_emi=sum((o.monthly_amount for o in w.obligations if o.is_active), start=0),
        latest_balance=BalanceOut.model_validate(w.balances[-1]) if w.balances else None,
        transaction_count=count,
        monthly_summaries=[MonthlySummaryOut.model_validate(s) for s in summaries],
    )
