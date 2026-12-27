from decimal import Decimal
from typing import Annotated

from pydantic import Field

from app.engine.repayment import MAX_MONTHS, Constraint
from app.models.enums import ScenarioName
from app.schemas.common import ApiModel, Identifier, Positive, StrictInput


class RepaymentRequest(StrictInput):
    """Loan terms left out are taken from the worker's proposed EMI, tenure and rate."""

    worker_id: Identifier
    principal: Positive | None = None
    annual_rate_pct: Annotated[Decimal, Field(ge=0, le=100, decimal_places=2)] | None = None
    tenures_months: Annotated[
        list[Annotated[int, Field(ge=1, le=MAX_MONTHS)]], Field(min_length=1, max_length=12)
    ] = [6, 12, 18, 24]  # fmt: skip
    instalments: Annotated[list[Positive], Field(max_length=12)] = []
    due_days: Annotated[list[Annotated[int, Field(ge=1, le=28)]], Field(min_length=1, max_length=28)] = [
        1, 5, 10, 15, 20, 25, 28,
    ]  # fmt: skip
    constraint: Constraint = Constraint.CONSERVATIVE


class RepaymentOptionOut(ApiModel):
    tenure_months: int
    emi: Decimal
    total_repayment: Decimal
    total_interest: Decimal
    headroom: Decimal
    fits: list[Constraint]
    scenario_positions: dict[ScenarioName, Decimal]
    trade_off: str


class InstalmentOptionOut(ApiModel):
    emi: Decimal
    months_needed: int | None
    total_repayment: Decimal | None
    total_interest: Decimal | None
    fits: list[Constraint]


class DueDateOut(ApiModel):
    day: int
    average_income_before: Decimal
    share_of_monthly_income_pct: Decimal
    months_checked: int


class RepaymentPlanOut(ApiModel):
    status: str
    constraint: Constraint
    emi_limit: Decimal | None
    options: list[RepaymentOptionOut]
    instalments: list[InstalmentOptionOut]
    due_dates: list[DueDateOut]
    recommended_tenure_months: int | None
    recommended_due_day: int | None
    amount_that_would_fit: Decimal | None
    explanation: str


class RepaymentOut(ApiModel):
    worker_id: str
    principal: Decimal
    annual_rate_pct: Decimal
    principal_basis: str
    plan: RepaymentPlanOut
