"""Normal / lean / severe stress test, and the average-income baseline comparison."""

from collections.abc import Mapping
from dataclasses import dataclass
from decimal import Decimal

from app.engine.affordability import Affordability, FinancialInputs, calculate_affordability
from app.engine.money import ZERO, money
from app.models.enums import ScenarioName

# Share of average income used when a worker has no scenario incomes of their own. Prototype assumption.
DEFAULT_FACTORS: dict[ScenarioName, Decimal] = {
    ScenarioName.NORMAL: Decimal("1.00"),
    ScenarioName.LEAN: Decimal("0.75"),
    ScenarioName.SEVERE: Decimal("0.50"),
}

DISCLAIMER = (
    "A negative figure is a projected shortfall against the required buffer. "
    "It does not by itself mean a missed payment or default."
)


@dataclass(frozen=True)
class ScenarioResult:
    name: ScenarioName
    monthly_income: Decimal
    cash_above_buffer: Decimal  # the agreed scenario cash position
    cash_before_buffer: Decimal  # same, without setting the buffer aside
    cash_above_buffer_without_new_emi: Decimal
    maximum_emi_in_scenario: Decimal
    status: str  # above_buffer | uses_buffer | cash_shortfall
    shortfall_cause: str  # none | new_emi | existing_commitments
    explanation: str


@dataclass(frozen=True)
class StressTest:
    status: str  # ok | insufficient_data
    proposed_emi: Decimal
    scenarios: list[ScenarioResult]
    explanation: str


@dataclass(frozen=True)
class Baseline:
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


def resolve_scenario_incomes(
    average: Decimal | None,
    own: Mapping[ScenarioName, Decimal] | None = None,
    factors: Mapping[ScenarioName, Decimal] | None = None,
) -> dict[ScenarioName, Decimal]:
    """Explicit scenario incomes win; anything not given is a share of average income."""
    own, factors = own or {}, {**DEFAULT_FACTORS, **(factors or {})}
    result = {}
    for name in ScenarioName:
        if name in own:
            result[name] = money(own[name])
        elif average is not None:
            result[name] = money(max(average, ZERO) * factors[name])
    return result


def _scenario(name: ScenarioName, income: Decimal, i: FinancialInputs, emi: Decimal) -> ScenarioResult:
    without = money(income - i.essential_expenses - i.existing_emi - i.liquidity_buffer)
    position = money(without - emi)
    before_buffer = money(position + i.liquidity_buffer)
    if position >= 0:
        status, cause = "above_buffer", "none"
        text = f"Rs {position} would remain above the required buffer."
    else:
        status = "uses_buffer" if before_buffer >= 0 else "cash_shortfall"
        cause = "existing_commitments" if without < 0 else "new_emi"
        text = f"Projected Rs {-position} short of the required buffer"
        text += (
            ", which the buffer itself could absorb."
            if before_buffer >= 0
            else f"; Rs {-before_buffer} would still be missing after using the whole buffer."
        )
        text += (
            " The shortfall exists even without the new EMI."
            if without < 0
            else " Without the new EMI there would be no shortfall."
        )
    return ScenarioResult(
        name, income, position, before_buffer, without, max(without, ZERO), status, cause,
        f"{name.value.capitalize()} month (income Rs {income}): {text}",
    )  # fmt: skip


def run_stress_test(i: FinancialInputs, incomes: Mapping[ScenarioName, Decimal]) -> StressTest:
    emi = i.proposed_emi or ZERO
    if i.essential_expenses is None or not all(n in incomes for n in ScenarioName):
        return StressTest("insufficient_data", emi, [], "Income or expense records are missing, so no stress test was run.")
    if any(v < 0 for v in incomes.values()):
        raise ValueError("Scenario income must not be negative")
    results = [_scenario(n, money(incomes[n]), i, emi) for n in ScenarioName]
    short = [r.name.value for r in results if r.cash_above_buffer < 0]
    text = (
        f"There is a projected shortfall in the {' and '.join(short)} scenario{'s' if len(short) > 1 else ''}."
        if short
        else "The buffer is kept in all three scenarios."
    )
    return StressTest("ok", emi, results, f"{text} {DISCLAIMER}")


def compare_with_baseline(i: FinancialInputs) -> Baseline:
    """Same formula twice; only the income figure differs, so the difference is due to that alone."""
    flexi: Affordability = calculate_affordability(i)
    if i.average_income is None or flexi.maximum_affordable_emi is None:
        return Baseline(
            "insufficient_data", i.average_income, i.conservative_income, None, None, None, i.proposed_emi,
            None, None, "There is not enough evidence to compare the two methods.",
        )  # fmt: skip
    signed = i.average_income - i.essential_expenses - i.existing_emi - i.liquidity_buffer
    average_max = money(max(signed, ZERO))
    difference = money(average_max - flexi.maximum_affordable_emi)
    if difference > 0:
        effect = f"Using average income would show Rs {difference} more monthly capacity than the conservative method."
    elif difference < 0:
        effect = f"Here the conservative method shows Rs {-difference} more capacity than average income."
    else:
        effect = "Both methods give the same capacity for this profile."
    return Baseline(
        "ok", i.average_income, i.conservative_income, average_max, flexi.maximum_affordable_emi, difference,
        i.proposed_emi, None if i.proposed_emi is None else money(average_max - i.proposed_emi),
        flexi.repayment_headroom,
        f"{effect} This is a simplified prototype baseline, not a description of how every lender assesses income.",
    )  # fmt: skip
