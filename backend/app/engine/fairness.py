"""Fairness check: does changing only the worker-category label change the assessment?

It covers one narrow question. It cannot show that the input data, the P25 method or the thresholds are
fair to every group, and it is not a certification of being unbiased.
"""

from collections.abc import Callable, Mapping
from dataclasses import dataclass

from app.engine.assessment import AssessmentResult
from app.models.enums import Category

LIMITATION = (
    "This checks only whether the category label alone changes a result on synthetic profiles. "
    "It does not certify the system as unbiased."
)


@dataclass(frozen=True)
class Difference:
    field: str
    values: dict[Category, str]


@dataclass(frozen=True)
class FairnessResult:
    consistent: bool
    outcomes: dict[Category, dict[str, str]]
    differences: list[Difference]


def comparable(r: AssessmentResult) -> dict[str, str]:
    a = r.affordability
    return {
        "outcome": r.outcome,
        "average_income": str(r.income.average_income),
        "conservative_income": str(a.conservative_income),
        "maximum_affordable_emi": str(a.maximum_affordable_emi),
        "repayment_headroom": str(a.repayment_headroom),
        **{f"{s.name}_cash_above_buffer": str(s.cash_above_buffer) for s in r.stress.scenarios},
        "resilience_score": str(r.resilience.score),
        "risks": ", ".join(m.code for m in r.risks),
        "recommendations": ", ".join(m.code for m in r.recommendations),
    }


def check_labels(evaluate: Callable[[Category], Mapping[str, str]]) -> FairnessResult:
    """`evaluate` runs the whole assessment for one profile under the given label."""
    outcomes = {c: dict(evaluate(c)) for c in Category}
    fields = dict.fromkeys(f for o in outcomes.values() for f in o)
    differences = [
        Difference(f, {c: o.get(f, "missing") for c, o in outcomes.items()})
        for f in fields
        if len({o.get(f, "missing") for o in outcomes.values()}) > 1
    ]
    return FairnessResult(not differences, outcomes, differences)
