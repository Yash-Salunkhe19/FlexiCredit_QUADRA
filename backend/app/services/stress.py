from collections.abc import Mapping
from decimal import Decimal

from app.engine.stress import StressTest, resolve_scenario_incomes, run_stress_test
from app.models import Worker
from app.models.enums import ScenarioName
from app.services.affordability import WorkerFinancials


def scenario_incomes(
    worker: Worker,
    financials: WorkerFinancials,
    incomes: Mapping[ScenarioName, Decimal] | None = None,
    factors: Mapping[ScenarioName, Decimal] | None = None,
) -> dict[ScenarioName, Decimal]:
    """Priority: incomes in the request, factors in the request, the worker's stored scenarios, defaults.

    Defaults are only used with enough history: an average of a few months is not a basis for a stress test.
    """
    stored = {s.name: s.monthly_income for s in worker.scenarios if s.name not in (factors or {})}
    average = financials.income.average_income if financials.income.status == "ok" else None
    return resolve_scenario_incomes(average, {**stored, **(incomes or {})}, factors)


def stress_for(worker: Worker, financials: WorkerFinancials, incomes=None, factors=None) -> StressTest:
    return run_stress_test(financials.inputs, scenario_incomes(worker, financials, incomes, factors))
