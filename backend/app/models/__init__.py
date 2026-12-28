"""Database models. Import every model here so migrations see it."""

from app.models.repayments import RepaymentEvent, RepaymentEvidence, RepaymentSubmission
from app.models.tables import (
    Assessment,
    BalanceSnapshot,
    IncomeSource,
    MonthlySummary,
    Obligation,
    Recommendation,
    StressScenario,
    Transaction,
    Worker,
    WorkerCategory,
)

__all__ = [
    "Assessment",
    "BalanceSnapshot",
    "IncomeSource",
    "MonthlySummary",
    "Obligation",
    "Recommendation",
    "RepaymentEvent",
    "RepaymentEvidence",
    "RepaymentSubmission",
    "StressScenario",
    "Transaction",
    "Worker",
    "WorkerCategory",
]
