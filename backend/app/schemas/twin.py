from decimal import Decimal
from typing import Annotated, Self

from pydantic import Field, model_validator

from app.engine.twin import DEFAULT_WORKING_DAYS, Duration
from app.schemas.affordability import AffordabilityOut
from app.schemas.common import ApiModel, Identifier, NonNegative, Positive, StrictInput
from app.schemas.stress import StressOut

Pct = Annotated[Decimal, Field(ge=0, le=100, max_digits=5, decimal_places=2)]


class TwinRequest(StrictInput):
    worker_id: Identifier
    proposed_emi: Positive | None = None
    income_decrease_pct: Pct = Decimal(0)
    days_without_work: Annotated[int, Field(ge=0, le=31)] = 0
    working_days_per_month: Annotated[int, Field(ge=1, le=31)] = DEFAULT_WORKING_DAYS
    payout_reductions_pct: dict[Identifier, Pct] = {}
    unexpected_expense: NonNegative = Decimal(0)
    monthly_expense_increase: NonNegative = Decimal(0)
    duration: Duration = Duration.ONE_MONTH

    @model_validator(mode="after")
    def _days_fit(self) -> Self:
        if self.days_without_work > self.working_days_per_month:
            raise ValueError("days_without_work cannot exceed working_days_per_month")
        return self


class MonthProjectionOut(ApiModel):
    income: Decimal
    outgoings: Decimal
    cash_flow: Decimal
    savings_before: Decimal | None
    savings_after: Decimal | None
    unfunded_gap: Decimal


class TwinStateOut(ApiModel):
    month: MonthProjectionOut
    affordability: AffordabilityOut
    stress: StressOut


class TwinOut(ApiModel):
    status: str
    income_factor: Decimal
    current: TwinStateOut | None
    simulated: TwinStateOut | None
    explanation: str
