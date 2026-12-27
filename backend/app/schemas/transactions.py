from datetime import date
from decimal import Decimal
from typing import Annotated

from pydantic import Field

from app.models.enums import Channel, Direction, TxnCategory, TxnStatus
from app.schemas.common import ApiModel, Identifier, Positive, StrictInput
from app.schemas.workers import BalanceIn, MonthlySummaryOut, TransactionOut

Ref = Annotated[str, Field(min_length=1, max_length=80)]


class TransactionIn(StrictInput):
    """Only the feed is mandatory. Incomplete records are stored and flagged, never guessed."""

    id: Identifier | None = None
    source_id: Identifier | None = None
    txn_date: date | None = None
    amount: Positive | None = None
    direction: Direction | None = None
    category: TxnCategory | None = None
    channel: Channel
    description: Annotated[str, Field(max_length=255)] = ""
    status: TxnStatus = TxnStatus.COMPLETED
    reference_id: Ref | None = None
    related_reference_id: Ref | None = None
    counterparty_account: Ref | None = None


class IngestRequest(StrictInput):
    worker_id: Identifier
    transactions: Annotated[list[TransactionIn], Field(max_length=5000)] = []
    balances: Annotated[list[BalanceIn], Field(max_length=100)] = []


class DataQualityOut(ApiModel):
    total_records: int
    counted_records: int
    problem_records: int
    usable_pct: Decimal
    rating: str
    flags: dict[str, int]
    exclusions: dict[str, int]


class IngestResult(ApiModel):
    worker_id: str
    received_transactions: int
    received_balances: int
    data_quality: DataQualityOut


class CleanedTransactionOut(TransactionOut):
    classification: str
    reason: str
    counted_amount: Decimal
    counted_in_month: date | None
    flags: list[str]


class CleanedTransactionList(ApiModel):
    items: list[CleanedTransactionOut]
    total: int


class CleaningSummary(ApiModel):
    worker_id: str
    data_quality: DataQualityOut
    totals_by_classification: dict[str, Decimal]
    records_by_channel: dict[str, int]


class CashFlow(ApiModel):
    worker_id: str
    months: list[MonthlySummaryOut]
    missing_months: list[date]
    zero_income_months: list[date]
