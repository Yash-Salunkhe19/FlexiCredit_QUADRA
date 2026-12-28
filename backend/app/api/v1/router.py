from fastapi import APIRouter

from app.api.v1 import (
    affordability,
    alerts,
    assessments,
    digital_twin,
    fairness,
    health,
    income,
    repayment,
    repayments,
    stress_tests,
    transactions,
    workers,
)

api_router = APIRouter(prefix="/api/v1")
for router in (
    health.router,
    workers.router,
    transactions.router,
    income.router,
    affordability.router,
    stress_tests.router,
    assessments.router,
    assessments.recommendations_router,
    digital_twin.router,
    alerts.router,
    repayment.router,
    repayments.router,
    fairness.router,
):
    api_router.include_router(router)
