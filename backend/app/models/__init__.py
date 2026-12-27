"""Database models. Import every model here so migrations see it."""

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
    "StressScenario",
    "Transaction",
    "Worker",
    "WorkerCategory",
]
