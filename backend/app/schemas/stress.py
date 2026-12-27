from decimal import Decimal
from typing import Annotated

from pydantic import Field

from app.models.enums import ScenarioName
from app.schemas.common import ApiModel, Identifier, NonNegative, Positive, StrictInput

Factor = Annotated[Decimal, Field(ge=0, le=3, max_digits=6, decimal_places=4)]


class StressRequest(StrictInput):
    worker_id: Identifier
    proposed_emi: Positive | None = None
    scenario_incomes: dict[ScenarioName, NonNegative] = {}
    income_factors: dict[ScenarioName, Factor] = {}


class ScenarioOut(ApiModel):
    name: ScenarioName
    monthly_income: Decimal
    cash_above_buffer: Decimal
    cash_before_buffer: Decimal
    cash_above_buffer_without_new_emi: Decimal
    maximum_emi_in_scenario: Decimal
    status: str
    shortfall_cause: str
    explanation: str


class StressOut(ApiModel):
    status: str
    proposed_emi: Decimal
    scenarios: list[ScenarioOut]
    explanation: str


class BaselineOut(ApiModel):
    status: str
    average_income: Decimal | None
    conservative_income: Decimal | None
    average_based_maximum_emi: Decimal | None
    flexicredit_maximum_emi: Decimal | None
    difference: Decimal | None
    proposed_emi: Decimal | None
    average_based_headroom: Decimal | None
    flexicredit_headroom: Decimal | None
    explanation: str
