from datetime import date
from decimal import Decimal
from typing import Annotated

from pydantic import Field

from app.models.enums import (
    Category,
    Channel,
    Direction,
    Language,
    ScenarioName,
    SourceKind,
    TxnCategory,
    TxnStatus,
)
from app.schemas.common import ApiModel, Identifier, NonNegative, Positive, StrictInput

Name = Annotated[str, Field(min_length=1, max_length=120)]


class IncomeSourceIn(StrictInput):
    id: Identifier | None = None
    name: Name
    kind: SourceKind
    expected_payout_days: Annotated[int, Field(ge=1, le=90)] | None = None


class ObligationIn(StrictInput):
    name: Name
    monthly_amount: Positive
    remaining_months: Annotated[int, Field(ge=1, le=480)] | None = None


class BalanceIn(StrictInput):
    as_of: date
    savings: NonNegative
    available_balance: NonNegative


class WorkerCreate(StrictInput):
    id: Identifier | None = None
    name: Name
    category: Category
    city: Annotated[str, Field(max_length=80)] | None = None
    preferred_language: Language = Language.EN
    own_accounts: list[Annotated[str, Field(min_length=1, max_length=80)]] = []
    liquidity_buffer: NonNegative
    proposed_emi: Positive | None = None
    proposed_tenure_months: Annotated[int, Field(ge=1, le=120)] | None = None
    proposed_annual_rate_pct: Annotated[Decimal, Field(ge=0, le=100, decimal_places=2)] | None = None
    income_sources: list[IncomeSourceIn] = []
    obligations: list[ObligationIn] = []
    balance: BalanceIn | None = None
    scenario_incomes: dict[ScenarioName, NonNegative] = {}


class IncomeSourceOut(ApiModel):
    id: str
    name: str
    kind: SourceKind
    expected_payout_days: int | None


class ObligationOut(ApiModel):
    id: str
    name: str
    monthly_amount: Decimal
    remaining_months: int | None
    is_active: bool


class BalanceOut(ApiModel):
    as_of: date
    savings: Decimal
    available_balance: Decimal


class WorkerOut(ApiModel):
    id: str
    name: str
    category: str
    category_label: str
    city: str | None
    preferred_language: Language
    is_synthetic: bool
    liquidity_buffer: Decimal
    proposed_emi: Decimal | None
    proposed_tenure_months: int | None
    proposed_annual_rate_pct: Decimal | None


class WorkerListItem(WorkerOut):
    assessment_status: str = "not_assessed"


class WorkerList(ApiModel):
    items: list[WorkerListItem]
    total: int


class MonthlySummaryOut(ApiModel):
    month: date
    gross_income: Decimal
    work_costs: Decimal
    net_income: Decimal
    essential_expenses: Decimal
    discretionary_expenses: Decimal
    emi_payments: Decimal
    net_cash_flow: Decimal


class FinancialProfile(ApiModel):
    worker: WorkerOut
    income_sources: list[IncomeSourceOut]
    obligations: list[ObligationOut]
    total_existing_emi: Decimal
    latest_balance: BalanceOut | None
    transaction_count: int
    monthly_summaries: list[MonthlySummaryOut]


class TransactionOut(ApiModel):
    id: str
    worker_id: str
    source_id: str | None
    txn_date: date | None
    amount: Decimal | None
    direction: Direction | None
    category: TxnCategory | None
    channel: Channel
    description: str | None
    status: TxnStatus
    reference_id: str | None
    related_reference_id: str | None
    counterparty_account: str | None


class TransactionList(ApiModel):
    items: list[TransactionOut]
    total: int
