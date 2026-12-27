from datetime import datetime
from decimal import Decimal

from app.models.enums import Language
from app.schemas.affordability import AffordabilityOut, ResilienceOut
from app.schemas.common import ApiModel, Identifier, Positive, StrictInput
from app.schemas.income import IncomeAnalyticsOut
from app.schemas.stress import BaselineOut, StressOut
from app.schemas.transactions import DataQualityOut


class AssessmentRequest(StrictInput):
    worker_id: Identifier
    proposed_emi: Positive | None = None


class MessageOut(ApiModel):
    code: str
    params: dict[str, str]
    text: str


class AssessmentData(ApiModel):
    """The figures saved with an assessment."""

    income: IncomeAnalyticsOut
    quality: DataQualityOut
    affordability: AffordabilityOut
    stress: StressOut
    baseline: BaselineOut | None
    record_ids: list[str] | None
    resilience: ResilienceOut | None = None  # absent from snapshots made by engine 1.0.0


class AssessmentOut(ApiModel):
    id: str
    worker_id: str
    created_at: datetime
    engine_version: str
    outcome: str
    result: AssessmentData


class ExplanationOut(ApiModel):
    assessment_id: str
    language: Language
    outcome: str
    summary: str
    explanation: list[MessageOut]
    risks: list[MessageOut]
    recommendations: list[MessageOut]


class AssessmentListItem(ApiModel):
    id: str
    created_at: datetime
    engine_version: str
    outcome: str
    maximum_affordable_emi: Decimal | None
    proposed_emi: Decimal | None


class AssessmentHistory(ApiModel):
    worker_id: str
    items: list[AssessmentListItem]


class RecommendationsOut(ApiModel):
    worker_id: str
    assessment_id: str
    outcome: str
    recommendations: list[MessageOut]
