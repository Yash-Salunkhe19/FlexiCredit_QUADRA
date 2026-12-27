"""Financial Digital Twin: re-runs the same engine on hypothetical inputs. The real profile is never changed.

- one_month: a temporary shock. It affects that month's cash and the scenarios, but not the affordability
  estimate, because one bad month does not change a worker's earning pattern.
- lasting: the change continues, so average and conservative income are scaled and affordability is recalculated.

Income changes combine by multiplication. Simplification: work costs are assumed to fall in proportion to earnings.
"""

from collections.abc import Mapping
from dataclasses import dataclass, field, replace
from decimal import Decimal
from enum import StrEnum

from app.engine.affordability import Affordability, FinancialInputs, calculate_affordability
from app.engine.money import ZERO, money
from app.engine.stress import StressTest, run_stress_test
from app.models.enums import ScenarioName

DEFAULT_WORKING_DAYS = 26


class Duration(StrEnum):
    ONE_MONTH = "one_month"
    LASTING = "lasting"


@dataclass(frozen=True)
class WhatIf:
    income_decrease_pct: Decimal = ZERO
    days_without_work: int = 0
    working_days_per_month: int = DEFAULT_WORKING_DAYS
    payout_reductions_pct: Mapping[str, Decimal] = field(default_factory=dict)  # by income source
    unexpected_expense: Decimal = ZERO  # once
    monthly_expense_increase: Decimal = ZERO
    duration: Duration = Duration.ONE_MONTH


@dataclass(frozen=True)
class MonthProjection:
    income: Decimal
    outgoings: Decimal  # essentials, EMIs (existing and proposed) and any unexpected expense
    cash_flow: Decimal
    savings_before: Decimal | None
    savings_after: Decimal | None
    unfunded_gap: Decimal  # what savings could not cover


@dataclass(frozen=True)
class TwinState:
    month: MonthProjection
    affordability: Affordability
    stress: StressTest


@dataclass(frozen=True)
class TwinResult:
    status: str
    income_factor: Decimal
    current: TwinState | None
    simulated: TwinState | None
    explanation: str


def income_factor(w: WhatIf, source_shares_pct: Mapping[str, Decimal]) -> Decimal:
    if not 0 <= w.days_without_work <= w.working_days_per_month:
        raise ValueError("days_without_work must be between 0 and working_days_per_month")
    unknown = set(w.payout_reductions_pct) - set(source_shares_pct)
    if unknown:
        raise ValueError(f"No earnings are recorded for: {', '.join(sorted(unknown))}")
    lost_share = sum((source_shares_pct[s] * p / 10000 for s, p in w.payout_reductions_pct.items()), ZERO)
    worked = Decimal(w.working_days_per_month - w.days_without_work) / w.working_days_per_month
    return (1 - w.income_decrease_pct / 100) * worked * (1 - lost_share)


def _project(i: FinancialInputs, income: Decimal, one_off: Decimal) -> MonthProjection:
    out = money(i.essential_expenses + i.existing_emi + (i.proposed_emi or ZERO) + one_off)
    cash = money(income - out)
    needed = max(-cash, ZERO)
    if i.savings is None:
        return MonthProjection(income, out, cash, None, None, needed)
    return MonthProjection(income, out, cash, i.savings, money(i.savings + max(cash, -i.savings)), max(needed - i.savings, ZERO))


def _state(i: FinancialInputs, incomes: Mapping[ScenarioName, Decimal], one_off: Decimal) -> TwinState:
    shocked = replace(i, essential_expenses=money(i.essential_expenses + one_off))
    return TwinState(
        _project(i, incomes[ScenarioName.NORMAL], one_off),
        calculate_affordability(i),
        run_stress_test(shocked, incomes),
    )


def simulate(
    i: FinancialInputs,
    incomes: Mapping[ScenarioName, Decimal],
    w: WhatIf,
    source_shares_pct: Mapping[str, Decimal],
) -> TwinResult:
    factor = income_factor(w, source_shares_pct)
    if i.essential_expenses is None or i.conservative_income is None or len(incomes) < len(ScenarioName):
        return TwinResult("insufficient_data", factor, None, None, "There is not enough history to simulate changes.")

    def scale(value: Decimal) -> Decimal:
        return money(value * factor) if value > 0 else value

    changed = replace(i, essential_expenses=money(i.essential_expenses + w.monthly_expense_increase))
    if w.duration == Duration.LASTING:
        after = replace(changed, average_income=scale(i.average_income), conservative_income=scale(i.conservative_income))
        note = "The change is treated as lasting, so affordability was recalculated."
        simulated = _state(after, {n: scale(v) for n, v in incomes.items()}, w.unexpected_expense)
    else:
        note = "The change is treated as one month only, so the longer-term affordability estimate stays the same."
        shocked = _state(changed, {n: scale(v) for n, v in incomes.items()}, w.unexpected_expense)
        simulated = replace(shocked, affordability=calculate_affordability(i))
    m = simulated.month
    text = f"Projected income is Rs {m.income} and cash flow is Rs {m.cash_flow}. {note}"
    if m.unfunded_gap:
        text += f" Rs {m.unfunded_gap} could not be covered from savings."
    return TwinResult("ok", factor.quantize(Decimal("0.0001")), _state(i, incomes, ZERO), simulated, text)
