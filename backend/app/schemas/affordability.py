from decimal import Decimal
from typing import Annotated

from pydantic import Field

from app.schemas.common import ApiModel, Identifier, Positive, StrictInput


class AffordabilityRequest(StrictInput):
    worker_id: Identifier
    proposed_emi: Positive | None = None


class CompareRequest(StrictInput):
    worker_id: Identifier
    proposed_emis: Annotated[list[Positive], Field(min_length=1, max_length=20)]


class AffordabilityOut(ApiModel):
    status: str
    conservative_income: Decimal | None
    essential_expenses: Decimal | None
    existing_emi: Decimal
    liquidity_buffer: Decimal
    formula_result: Decimal | None
    maximum_affordable_emi: Decimal | None
    monthly_shortfall: Decimal | None
    proposed_emi: Decimal | None
    repayment_headroom: Decimal | None
    calculation: str
    explanation: str
    notes: list[str]


class EmiComparison(ApiModel):
    proposed_emi: Decimal
    status: str
    repayment_headroom: Decimal | None


class CompareOut(ApiModel):
    worker_id: str
    maximum_affordable_emi: Decimal | None
    comparisons: list[EmiComparison]


class ResilienceFactorOut(ApiModel):
    name: str
    points: Decimal
    maximum_points: Decimal
    detail: str


class ResilienceOut(ApiModel):
    status: str
    score: Decimal | None
    level: str | None
    savings_cover_months: Decimal | None
    factors: list[ResilienceFactorOut]
    disclaimer: str
