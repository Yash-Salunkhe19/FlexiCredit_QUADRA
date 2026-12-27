from dataclasses import dataclass, replace
from decimal import Decimal

from sqlalchemy.orm import Session

from app.engine.affordability import FinancialInputs
from app.engine.income import IncomeAnalysis
from app.engine.money import ZERO, money, total
from app.models import Worker
from app.services.income import income_for
from app.services.records import WorkerRecords


@dataclass(frozen=True)
class WorkerFinancials:
    """Everything the engine needs about one worker, resolved once."""

    records: WorkerRecords
    income: IncomeAnalysis
    inputs: FinancialInputs


def financials_for(db: Session, worker: Worker, proposed_emi: Decimal | None = None) -> WorkerFinancials:
    """Resolve engine inputs from cleaned records.

    - Essential expenses: average per observed month.
    - Existing EMI: declared active obligations, or the latest month's recorded EMI payments if those are
      higher, so an undeclared loan is not overlooked.
    """
    records, income = income_for(db, worker)
    flows, notes = records.flows, list(income.notes)

    essential = None
    if any(f.essential_expenses > 0 for f in flows):
        essential = money(sum(f.essential_expenses for f in flows) / len(flows))
    else:
        notes.append("No essential expenses are recorded.")

    declared = total(o.monthly_amount for o in worker.obligations if o.is_active)
    recorded = max(flows[-1].emi_payments, ZERO) if flows else ZERO
    if recorded > declared:
        notes.append(
            f"Recorded EMI payments (Rs {recorded}) are higher than declared obligations (Rs {declared}); "
            "the higher figure is used."
        )
    inputs = FinancialInputs(
        average_income=income.average_income,
        conservative_income=income.conservative_income,
        essential_expenses=essential,
        existing_emi=max(declared, recorded),
        liquidity_buffer=worker.liquidity_buffer,
        proposed_emi=worker.proposed_emi,
        savings=worker.balances[-1].savings if worker.balances else None,
        notes=notes,
    )
    if proposed_emi is not None:
        inputs = replace(inputs, proposed_emi=proposed_emi)
    return WorkerFinancials(records, income, inputs)
