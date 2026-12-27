"""Monthly cash-flow summaries and data-quality indicators, built from cleaned records."""

from collections import Counter
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import date
from decimal import Decimal

import pandas as pd

from app.engine.cleaning import Cleaned, Kind
from app.engine.money import from_paise, percent, to_paise

# A record with any of these flags could not be fully trusted.
PROBLEM_FLAGS = {
    "missing_date",
    "missing_amount",
    "missing_direction",
    "uncategorised",
    "direction_mismatch",
    "unmatched_adjustment",
    "adjustment_exceeds_original",
    "missing_source",
    "possible_duplicate",
}
QUALITY_GOOD, QUALITY_FAIR = Decimal(95), Decimal(80)


@dataclass(frozen=True)
class MonthFlow:
    month: date
    gross_income: Decimal
    work_costs: Decimal
    net_income: Decimal
    essential_expenses: Decimal
    discretionary_expenses: Decimal
    emi_payments: Decimal
    net_cash_flow: Decimal


@dataclass(frozen=True)
class DataQuality:
    total_records: int
    counted_records: int
    problem_records: int
    usable_pct: Decimal
    rating: str
    flags: dict[str, int]
    exclusions: dict[str, int]


def next_month(m: date) -> date:
    return date(m.year + m.month // 12, m.month % 12 + 1, 1)


def month_range(first: date, last: date) -> list[date]:
    months = [first]
    while months[-1] < last:
        months.append(next_month(months[-1]))
    return months


def monthly_flows(cleaned: Sequence[Cleaned]) -> list[MonthFlow]:
    """One row per month that has at least one usable record.

    A month with expenses but no earnings is a real zero-income month and is kept. A month with no
    usable records at all is missing data: it is left out here and reported by `missing_months`.
    Amounts are summed as whole paise, so pandas introduces no rounding.
    """
    usable = [c for c in cleaned if c.kind != Kind.EXCLUDED]
    if not usable:
        return []
    frame = pd.DataFrame(
        {
            "month": [c.month for c in usable],
            "kind": [c.kind.value for c in usable],
            "paise": [to_paise(c.effect) for c in usable],
        }
    )
    table = frame.pivot_table(index="month", columns="kind", values="paise", aggfunc="sum", fill_value=0)
    rows = []
    for month, row in table.sort_index().iterrows():

        def get(kind: Kind, row=row) -> int:
            return int(row.get(kind.value, 0))

        gross, work = get(Kind.INCOME), get(Kind.WORK_COST)
        essential, other, emi = get(Kind.ESSENTIAL), get(Kind.DISCRETIONARY), get(Kind.EMI)
        net = gross - work
        values = (gross, work, net, essential, other, emi, net - essential - other - emi)
        rows.append(MonthFlow(month, *(from_paise(v) for v in values)))
    return rows


def missing_months(flows: Sequence[MonthFlow]) -> list[date]:
    if not flows:
        return []
    present = {f.month for f in flows}
    return [m for m in month_range(flows[0].month, flows[-1].month) if m not in present]


def data_quality(cleaned: Sequence[Cleaned]) -> DataQuality:
    problems = sum(1 for c in cleaned if PROBLEM_FLAGS & set(c.flags))
    n = len(cleaned)
    usable = percent(Decimal(n - problems), Decimal(n))
    rating = "no_data" if not n else ("good" if usable >= QUALITY_GOOD else "fair" if usable >= QUALITY_FAIR else "poor")
    return DataQuality(
        total_records=n,
        counted_records=sum(c.included for c in cleaned),
        problem_records=problems,
        usable_pct=usable,
        rating=rating,
        flags=dict(sorted(Counter(f for c in cleaned for f in c.flags if ":" not in f).items())),
        exclusions=dict(sorted(Counter(c.reason for c in cleaned if not c.included).items())),
    )
