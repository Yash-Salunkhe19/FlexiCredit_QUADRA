from typing import Annotated

from fastapi import APIRouter, Depends

from app.api.deps import Db, PathWorker
from app.core.responses import ApiResponse, ok
from app.engine.income import IncomeAnalysis
from app.schemas.income import (
    AverageIncomeOut,
    ConservativeIncomeOut,
    IncomeAnalyticsOut,
    MonthlyEarningsOut,
    VolatilityOut,
)
from app.services.income import income_for

router = APIRouter(prefix="/income", tags=["income"])


def _analysis(worker: PathWorker, db: Db) -> IncomeAnalysis:
    return income_for(db, worker)[1]


Analysis = Annotated[IncomeAnalysis, Depends(_analysis)]


@router.get("/{worker_id}/analytics")
def analytics(analysis: Analysis) -> ApiResponse[IncomeAnalyticsOut]:
    return ok(IncomeAnalyticsOut.model_validate(analysis))


@router.get("/{worker_id}/monthly")
def monthly(analysis: Analysis) -> ApiResponse[MonthlyEarningsOut]:
    return ok(MonthlyEarningsOut.model_validate(analysis))


@router.get("/{worker_id}/average")
def average(analysis: Analysis) -> ApiResponse[AverageIncomeOut]:
    return ok(AverageIncomeOut.model_validate(analysis))


@router.get("/{worker_id}/conservative")
def conservative(analysis: Analysis) -> ApiResponse[ConservativeIncomeOut]:
    return ok(ConservativeIncomeOut.model_validate(analysis))


@router.get("/{worker_id}/volatility")
def volatility(analysis: Analysis) -> ApiResponse[VolatilityOut]:
    return ok(VolatilityOut.model_validate(analysis))
