from datetime import date
from decimal import Decimal

from app.schemas.common import ApiModel


class PercentileOut(ApiModel):
    method: str
    sorted_values: list[Decimal]
    position: Decimal
    lower_value: Decimal
    upper_value: Decimal
    result: Decimal
    text: str


class MonthChangeOut(ApiModel):
    month: date
    net_income: Decimal
    change: Decimal | None
    change_pct: Decimal | None


class PayoutGapOut(ApiModel):
    source_id: str
    source_name: str
    last_payout: date
    next_payout: date | None
    gap_days: int
    expected_days: int


class SourceShareOut(ApiModel):
    source_id: str | None
    source_name: str
    kind: str
    gross_income: Decimal
    share_pct: Decimal


class SeasonalMonthOut(ApiModel):
    calendar_month: int
    index: Decimal
    pattern: str


class IncomeAnalyticsOut(ApiModel):
    status: str
    months_observed: int
    missing_months: list[date]
    zero_income_months: list[date]
    total_net_income: Decimal
    average_income: Decimal | None
    conservative_income: Decimal | None
    percentile: PercentileOut | None
    minimum_income: Decimal | None
    maximum_income: Decimal | None
    variation_pct: Decimal | None
    volatility: str | None
    monthly: list[MonthChangeOut]
    payout_gaps: list[PayoutGapOut]
    sources: list[SourceShareOut]
    dependency_level: str | None
    seasonality_status: str
    seasonality: list[SeasonalMonthOut]
    notes: list[str]


class MonthlyEarningsOut(ApiModel):
    months_observed: int
    missing_months: list[date]
    monthly: list[MonthChangeOut]


class AverageIncomeOut(ApiModel):
    status: str
    months_observed: int
    average_income: Decimal | None
    notes: list[str]


class ConservativeIncomeOut(AverageIncomeOut):
    conservative_income: Decimal | None
    percentile: PercentileOut | None


class VolatilityOut(ApiModel):
    status: str
    variation_pct: Decimal | None
    volatility: str | None
    minimum_income: Decimal | None
    maximum_income: Decimal | None
    payout_gaps: list[PayoutGapOut]
    zero_income_months: list[date]
    notes: list[str]
