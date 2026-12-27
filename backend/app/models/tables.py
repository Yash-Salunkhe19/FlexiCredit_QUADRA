import uuid
from datetime import date, datetime
from decimal import Decimal
from enum import StrEnum

from sqlalchemy import CheckConstraint, DateTime, Enum, ForeignKey, Numeric, String, UniqueConstraint, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base
from app.models.enums import (
    Channel,
    Direction,
    Language,
    ScenarioName,
    SourceKind,
    TxnCategory,
    TxnStatus,
)

Money = Numeric(14, 2)


def _id() -> str:
    return uuid.uuid4().hex


def _enum(cls: type[StrEnum], name: str) -> Enum:
    return Enum(
        cls,
        name=name,
        native_enum=False,
        create_constraint=True,
        length=40,
        values_callable=lambda c: [m.value for m in c],
    )


class WorkerCategory(Base):
    __tablename__ = "worker_categories"
    code: Mapped[str] = mapped_column(String(40), primary_key=True)
    label: Mapped[str] = mapped_column(String(80))


class Worker(Base):
    __tablename__ = "workers"
    __table_args__ = (
        CheckConstraint("liquidity_buffer >= 0", name="buffer_non_negative"),
        CheckConstraint("proposed_emi > 0", name="proposed_emi_positive"),
        CheckConstraint("is_synthetic", name="synthetic_only"),
    )
    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=_id)
    name: Mapped[str] = mapped_column(String(120))
    category_code: Mapped[str] = mapped_column(ForeignKey("worker_categories.code"), index=True)
    city: Mapped[str | None] = mapped_column(String(80))
    preferred_language: Mapped[Language] = mapped_column(_enum(Language, "language"), default=Language.EN)
    is_synthetic: Mapped[bool] = mapped_column(default=True)
    own_accounts: Mapped[list[str]] = mapped_column(JSONB, default=list)
    liquidity_buffer: Mapped[Decimal] = mapped_column(Money)
    proposed_emi: Mapped[Decimal | None] = mapped_column(Money)
    proposed_tenure_months: Mapped[int | None]
    proposed_annual_rate_pct: Mapped[Decimal | None] = mapped_column(Numeric(5, 2))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    category: Mapped[WorkerCategory] = relationship(lazy="joined")
    income_sources: Mapped[list["IncomeSource"]] = relationship(cascade="all, delete-orphan", order_by="IncomeSource.id")
    obligations: Mapped[list["Obligation"]] = relationship(cascade="all, delete-orphan", order_by="Obligation.id")
    balances: Mapped[list["BalanceSnapshot"]] = relationship(cascade="all, delete-orphan", order_by="BalanceSnapshot.as_of")
    scenarios: Mapped[list["StressScenario"]] = relationship(cascade="all, delete-orphan", order_by="StressScenario.id")


class IncomeSource(Base):
    __tablename__ = "income_sources"
    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=_id)
    worker_id: Mapped[str] = mapped_column(ForeignKey("workers.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(120))
    kind: Mapped[SourceKind] = mapped_column(_enum(SourceKind, "source_kind"))
    expected_payout_days: Mapped[int | None]


class Transaction(Base):
    """A record exactly as received. Date, amount, etc. may be missing: cleaning flags such records."""

    __tablename__ = "transactions"
    __table_args__ = (CheckConstraint("amount > 0", name="amount_positive"),)
    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=_id)
    worker_id: Mapped[str] = mapped_column(ForeignKey("workers.id", ondelete="CASCADE"), index=True)
    source_id: Mapped[str | None] = mapped_column(ForeignKey("income_sources.id"))
    txn_date: Mapped[date | None] = mapped_column(index=True)
    amount: Mapped[Decimal | None] = mapped_column(Money)
    direction: Mapped[Direction | None] = mapped_column(_enum(Direction, "direction"))
    category: Mapped[TxnCategory | None] = mapped_column(_enum(TxnCategory, "category"))
    channel: Mapped[Channel] = mapped_column(_enum(Channel, "channel"))
    description: Mapped[str] = mapped_column(String(255), default="")
    status: Mapped[TxnStatus] = mapped_column(_enum(TxnStatus, "status"), default=TxnStatus.COMPLETED)
    reference_id: Mapped[str | None] = mapped_column(String(80), index=True)
    related_reference_id: Mapped[str | None] = mapped_column(String(80))
    counterparty_account: Mapped[str | None] = mapped_column(String(80))


class MonthlySummary(Base):
    __tablename__ = "monthly_summaries"
    __table_args__ = (UniqueConstraint("worker_id", "month"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    worker_id: Mapped[str] = mapped_column(ForeignKey("workers.id", ondelete="CASCADE"), index=True)
    month: Mapped[date]
    gross_income: Mapped[Decimal] = mapped_column(Money)
    work_costs: Mapped[Decimal] = mapped_column(Money)
    net_income: Mapped[Decimal] = mapped_column(Money)
    essential_expenses: Mapped[Decimal] = mapped_column(Money)
    discretionary_expenses: Mapped[Decimal] = mapped_column(Money)
    emi_payments: Mapped[Decimal] = mapped_column(Money)
    net_cash_flow: Mapped[Decimal] = mapped_column(Money)


class Obligation(Base):
    __tablename__ = "obligations"
    __table_args__ = (CheckConstraint("monthly_amount > 0", name="monthly_amount_positive"),)
    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=_id)
    worker_id: Mapped[str] = mapped_column(ForeignKey("workers.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(120))
    monthly_amount: Mapped[Decimal] = mapped_column(Money)
    remaining_months: Mapped[int | None]
    is_active: Mapped[bool] = mapped_column(default=True)


class BalanceSnapshot(Base):
    __tablename__ = "balance_snapshots"
    __table_args__ = (UniqueConstraint("worker_id", "as_of"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    worker_id: Mapped[str] = mapped_column(ForeignKey("workers.id", ondelete="CASCADE"), index=True)
    as_of: Mapped[date]
    savings: Mapped[Decimal] = mapped_column(Money)
    available_balance: Mapped[Decimal] = mapped_column(Money)


class StressScenario(Base):
    """Per-worker scenario income. Workers without rows use the documented default factors."""

    __tablename__ = "stress_scenarios"
    __table_args__ = (
        UniqueConstraint("worker_id", "name"),
        CheckConstraint("monthly_income >= 0", name="income_non_negative"),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    worker_id: Mapped[str] = mapped_column(ForeignKey("workers.id", ondelete="CASCADE"), index=True)
    name: Mapped[ScenarioName] = mapped_column(_enum(ScenarioName, "scenario_name"))
    monthly_income: Mapped[Decimal] = mapped_column(Money)


class Assessment(Base):
    """An immutable snapshot of one engine run."""

    __tablename__ = "assessments"
    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=_id)
    worker_id: Mapped[str] = mapped_column(ForeignKey("workers.id", ondelete="CASCADE"), index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.clock_timestamp(), index=True)
    engine_version: Mapped[str] = mapped_column(String(20))
    outcome: Mapped[str] = mapped_column(String(40))
    result: Mapped[dict] = mapped_column(JSONB)
    explanation: Mapped[list] = mapped_column(JSONB)
    recommendations: Mapped[list["Recommendation"]] = relationship(cascade="all, delete-orphan", order_by="Recommendation.id")


class Recommendation(Base):
    __tablename__ = "recommendations"
    id: Mapped[int] = mapped_column(primary_key=True)
    assessment_id: Mapped[str] = mapped_column(ForeignKey("assessments.id", ondelete="CASCADE"), index=True)
    code: Mapped[str] = mapped_column(String(60))
    params: Mapped[dict] = mapped_column(JSONB, default=dict)
