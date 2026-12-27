"""Financial resilience indicator (0-100). Not a credit score, bureau score or default probability.

| Factor           | Points | Rule                                                                     |
| savings_cover    | 40     | savings / (essential expenses + existing EMI), full points at 3 months   |
| stress_scenarios | 40     | buffer kept with the proposed EMI: normal 10, lean 15, severe 15         |
| income_stability | 20     | falls evenly from 20 at 0% variation to 0 at 50% variation               |

Levels: below 40 low, 40 to below 70 moderate, 70 or more strong. These are prototype choices, not
statistically calibrated.
"""

from dataclasses import dataclass
from decimal import ROUND_HALF_UP, Decimal

from app.engine.affordability import FinancialInputs
from app.engine.money import ZERO, money
from app.engine.stress import StressTest
from app.models.enums import ScenarioName

SAVINGS_POINTS, SAVINGS_TARGET_MONTHS = Decimal(40), Decimal(3)
SCENARIO_POINTS = {ScenarioName.NORMAL: Decimal(10), ScenarioName.LEAN: Decimal(15), ScenarioName.SEVERE: Decimal(15)}
STABILITY_POINTS, STABILITY_ZERO_AT_PCT = Decimal(20), Decimal(50)
MODERATE_FROM, STRONG_FROM = Decimal(40), Decimal(70)
DISCLAIMER = "This describes financial cushion only. It is not a credit score or a probability of default."


@dataclass(frozen=True)
class ResilienceFactor:
    name: str
    points: Decimal
    maximum_points: Decimal
    detail: str


@dataclass(frozen=True)
class Resilience:
    status: str  # ok | insufficient_data
    score: Decimal | None
    level: str | None  # low | moderate | strong
    savings_cover_months: Decimal | None
    factors: list[ResilienceFactor]
    disclaimer: str = DISCLAIMER


def _round(value: Decimal) -> Decimal:
    return value.quantize(Decimal("0.1"), ROUND_HALF_UP)


def measure_resilience(i: FinancialInputs, stress: StressTest, variation_pct: Decimal | None) -> Resilience:
    if i.savings is None or i.essential_expenses is None or variation_pct is None or stress.status != "ok":
        return Resilience("insufficient_data", None, None, None, [])
    needs = money(i.essential_expenses + i.existing_emi)
    cover = i.savings / needs if needs else SAVINGS_TARGET_MONTHS
    savings = SAVINGS_POINTS * min(cover / SAVINGS_TARGET_MONTHS, Decimal(1))
    kept = [s.name for s in stress.scenarios if s.cash_above_buffer >= 0]
    scenarios = sum((SCENARIO_POINTS[n] for n in kept), ZERO)
    stability = STABILITY_POINTS * max(1 - variation_pct / STABILITY_ZERO_AT_PCT, ZERO)
    factors = [
        ResilienceFactor(
            "savings_cover", _round(savings), SAVINGS_POINTS, f"Savings cover {_round(cover)} month(s) of essentials and EMIs."
        ),
        ResilienceFactor(
            "stress_scenarios",
            _round(scenarios),
            sum(SCENARIO_POINTS.values()),
            f"The buffer is kept in: {', '.join(n.value for n in kept) or 'no scenario'}.",
        ),
        ResilienceFactor("income_stability", _round(stability), STABILITY_POINTS, f"Monthly earnings vary by {variation_pct}%."),
    ]
    score = sum((f.points for f in factors), ZERO)  # sum of the displayed points, so it always adds up
    level = "strong" if score >= STRONG_FROM else "moderate" if score >= MODERATE_FROM else "low"
    return Resilience("ok", _round(score), level, _round(cover), factors)
