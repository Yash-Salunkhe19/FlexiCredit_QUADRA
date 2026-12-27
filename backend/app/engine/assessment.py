"""Combines the calculated results into one assessment. It performs no new financial calculation of its own
beyond comparing figures that the other engine modules produced."""

from collections.abc import Mapping
from dataclasses import dataclass
from decimal import Decimal

from app.engine.affordability import Affordability, FinancialInputs, calculate_affordability
from app.engine.cashflow import DataQuality
from app.engine.income import IncomeAnalysis
from app.engine.messages import Message, message
from app.engine.money import money
from app.engine.resilience import Resilience, measure_resilience
from app.engine.stress import Baseline, StressTest, compare_with_baseline, run_stress_test
from app.models.enums import ScenarioName

ENGINE_VERSION = "1.1.0"
FULL_HISTORY_MONTHS = 12


@dataclass(frozen=True)
class AssessmentResult:
    outcome: str
    income: IncomeAnalysis
    quality: DataQuality
    affordability: Affordability
    stress: StressTest
    baseline: Baseline
    resilience: Resilience
    explanation: list[Message]
    risks: list[Message]
    recommendations: list[Message]


def _outcome(a: Affordability, s: StressTest) -> str:
    if a.status == "insufficient_data" or s.status != "ok":
        return "insufficient_data"
    if a.status in ("no_capacity", "exceeds_maximum"):
        return "outside_capacity"
    if a.status == "no_proposed_emi":
        return "no_proposed_emi"
    return "conditional" if any(r.cash_above_buffer < 0 for r in s.scenarios) else "within_capacity"


def one_month_needs(i: FinancialInputs) -> Decimal | None:
    return None if i.essential_expenses is None else money(i.essential_expenses + i.existing_emi)


def _explain(outcome: str, inc: IncomeAnalysis, q: DataQuality, a: Affordability, s: StressTest) -> list[Message]:
    m = [
        message("records_used", counted=q.counted_records, total=q.total_records, months=inc.months_observed),
        message("data_quality", rating=q.rating, usable_pct=q.usable_pct),
    ]
    m += [message("income_source", share_pct=x.share_pct, name=x.source_name) for x in inc.sources]
    if inc.average_income is not None:
        m.append(message("average_income", amount=inc.average_income))
    if inc.conservative_income is not None:
        m.append(message("conservative_income", amount=inc.conservative_income))
    if inc.variation_pct is not None:
        m.append(message("income_variation", level=inc.volatility, variation_pct=inc.variation_pct,
                         minimum=inc.minimum_income, maximum=inc.maximum_income))  # fmt: skip
    if a.essential_expenses is not None:
        m.append(message("essential_expenses", amount=a.essential_expenses))
    m.append(message("existing_emi", amount=a.existing_emi))
    m.append(message("liquidity_buffer", amount=a.liquidity_buffer))
    if a.status == "no_capacity":
        m.append(message("no_capacity", shortfall=a.monthly_shortfall))
    elif a.maximum_affordable_emi is not None:
        m.append(message("maximum_emi", amount=a.maximum_affordable_emi))
    if a.status in ("within_maximum", "at_maximum"):
        m.append(message(a.status, emi=a.proposed_emi, headroom=a.repayment_headroom))
    elif a.status == "exceeds_maximum":
        m.append(message(a.status, emi=a.proposed_emi, excess=-a.repayment_headroom))
    for r in s.scenarios:
        code = "scenario_ok" if r.cash_above_buffer >= 0 else "scenario_short"
        m.append(message(code, scenario=r.name, income=r.monthly_income, amount=abs(r.cash_above_buffer)))
    return [*m, message(f"outcome_{outcome}"), message("limitation")]


def _risks(i: FinancialInputs, inc: IncomeAnalysis, q: DataQuality, s: StressTest) -> list[Message]:
    m = []
    for r in s.scenarios:
        if r.shortfall_cause != "none":
            code = "risk_scenario_new_emi" if r.shortfall_cause == "new_emi" else "risk_scenario_existing"
            m.append(message(code, scenario=r.name, amount=-r.cash_above_buffer))
    if inc.volatility == "high":
        m.append(message("risk_volatile_income", variation_pct=inc.variation_pct))
    if inc.dependency_level == "high":
        m.append(message("risk_dependency", share_pct=inc.sources[0].share_pct, name=inc.sources[0].source_name))
    if inc.payout_gaps:
        m.append(message("risk_payout_gaps", count=len(inc.payout_gaps)))
    needed = one_month_needs(i)
    if i.savings is not None and needed is not None and i.savings < needed:
        m.append(message("risk_low_savings", savings=i.savings, needed=needed))
    if inc.months_observed < FULL_HISTORY_MONTHS:
        m.append(message("risk_short_history", months=inc.months_observed))
    if q.rating in ("fair", "poor"):
        m.append(message("risk_data_quality"))
    return m


def _recommend(outcome: str, i: FinancialInputs, a: Affordability, s: StressTest) -> list[Message]:
    if outcome == "insufficient_data":
        return [message("rec_more_records")]
    m = []
    if a.maximum_affordable_emi:
        m.append(message("rec_stay_within_maximum", amount=a.maximum_affordable_emi))
        lean = next(r for r in s.scenarios if r.name == ScenarioName.LEAN)
        if lean.maximum_emi_in_scenario == 0:
            m.append(message("rec_lean_has_no_room"))
        elif lean.maximum_emi_in_scenario < a.maximum_affordable_emi:
            m.append(message("rec_emi_for_lean", amount=lean.maximum_emi_in_scenario))
    else:
        m.append(message("rec_no_new_emi", shortfall=a.monthly_shortfall))
    needed = one_month_needs(i)
    if i.savings is not None and needed is not None and i.savings < needed:
        m.append(message("rec_build_savings", amount=money(needed - i.savings)))
    return [*m, message("rec_lender_approval")]


def assess(
    inputs: FinancialInputs,
    income: IncomeAnalysis,
    quality: DataQuality,
    scenario_incomes: Mapping[ScenarioName, Decimal],
) -> AssessmentResult:
    affordability = calculate_affordability(inputs)
    stress = run_stress_test(inputs, scenario_incomes)
    outcome = _outcome(affordability, stress)
    return AssessmentResult(
        outcome=outcome,
        income=income,
        quality=quality,
        affordability=affordability,
        stress=stress,
        baseline=compare_with_baseline(inputs),
        resilience=measure_resilience(inputs, stress, income.variation_pct),
        explanation=_explain(outcome, income, quality, affordability, stress),
        risks=_risks(inputs, income, quality, stress),
        recommendations=_recommend(outcome, inputs, affordability, stress),
    )
