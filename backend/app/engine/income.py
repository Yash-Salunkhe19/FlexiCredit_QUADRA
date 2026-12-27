"""Income intelligence: average, conservative (P25) income, volatility, payout gaps, dependency, seasons."""

from collections import defaultdict
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from datetime import date
from decimal import ROUND_HALF_UP, Decimal

import numpy as np

from app.engine.cashflow import MonthFlow, missing_months
from app.engine.cleaning import Cleaned, Kind
from app.engine.money import money, percent, to_paise, total

# Documented prototype assumptions (see README, "Assumptions").
MIN_MONTHS_FOR_P25 = 6
MIN_MONTHS_FOR_SEASONALITY = 24
GAP_FACTOR = Decimal("1.5")  # a gap longer than 1.5x the expected interval is reported
VOLATILITY_MODERATE_PCT, VOLATILITY_HIGH_PCT = Decimal(15), Decimal(30)
DEPENDENCY_MODERATE_PCT, DEPENDENCY_HIGH_PCT = Decimal(50), Decimal(75)
SEASON_HIGH, SEASON_LOW = Decimal("1.2"), Decimal("0.8")


@dataclass(frozen=True)
class SourceInfo:
    id: str
    name: str
    kind: str
    expected_payout_days: int | None = None


@dataclass(frozen=True)
class PercentileDetail:
    method: str
    sorted_values: list[Decimal]
    position: Decimal  # zero-based position in the sorted list
    lower_value: Decimal
    upper_value: Decimal
    result: Decimal
    text: str


@dataclass(frozen=True)
class MonthChange:
    month: date
    net_income: Decimal
    change: Decimal | None
    change_pct: Decimal | None


@dataclass(frozen=True)
class PayoutGap:
    source_id: str
    source_name: str
    last_payout: date
    next_payout: date | None  # None: still waiting at the end of the data
    gap_days: int
    expected_days: int


@dataclass(frozen=True)
class SourceShare:
    source_id: str | None
    source_name: str
    kind: str
    gross_income: Decimal
    share_pct: Decimal


@dataclass(frozen=True)
class SeasonalMonth:
    calendar_month: int
    index: Decimal  # 1.00 is an average month
    pattern: str


@dataclass(frozen=True)
class IncomeAnalysis:
    status: str  # ok | insufficient_history | no_data
    months_observed: int
    missing_months: list[date]
    zero_income_months: list[date]
    total_net_income: Decimal
    average_income: Decimal | None
    conservative_income: Decimal | None
    percentile: PercentileDetail | None
    minimum_income: Decimal | None
    maximum_income: Decimal | None
    variation_pct: Decimal | None  # coefficient of variation
    volatility: str | None
    monthly: list[MonthChange]
    payout_gaps: list[PayoutGap]
    sources: list[SourceShare]
    dependency_level: str | None
    seasonality_status: str
    seasonality: list[SeasonalMonth]
    notes: list[str]


def percentile_25(values: Sequence[Decimal]) -> PercentileDetail:
    """25th percentile using NumPy's `linear` method.

    NumPy runs on whole paise. With q = 0.25 the interpolation weight is always 0, 1/4, 1/2 or 3/4,
    all exact in binary, so the result is exact before it is rounded to the paisa.
    """
    if not values:
        raise ValueError("At least one value is required")
    ordered = sorted(values)
    paise = np.array([to_paise(v) for v in ordered], dtype=np.int64)
    result = money(Decimal(str(float(np.percentile(paise, 25, method="linear")))) / 100)
    position = Decimal(len(ordered) - 1) / 4
    low = int(position)
    lower, upper = ordered[low], ordered[min(low + 1, len(ordered) - 1)]
    return PercentileDetail(
        method="numpy.percentile(method='linear')",
        sorted_values=ordered,
        position=position,
        lower_value=lower,
        upper_value=upper,
        result=result,
        text=(
            f"{len(ordered)} monthly net earnings were sorted from lowest to highest. The 25th percentile "
            f"sits at position 0.25 x ({len(ordered)} - 1) = {position} (counting from 0), between "
            f"Rs {lower} and Rs {upper}, giving Rs {result}."
        ),
    )


def _level(value: Decimal, moderate: Decimal, high: Decimal) -> str:
    return "high" if value >= high else "moderate" if value >= moderate else "low"


def _changes(flows: Sequence[MonthFlow]) -> list[MonthChange]:
    out, previous = [], None
    for f in flows:
        change = None if previous is None else f.net_income - previous
        pct = percent(change, previous) if change is not None and previous > 0 else None
        out.append(MonthChange(f.month, f.net_income, change, pct))
        previous = f.net_income
    return out


def _gaps(cleaned: Sequence[Cleaned], sources: Mapping[str, SourceInfo]) -> list[PayoutGap]:
    payouts: dict[str, set[date]] = defaultdict(set)
    data_end = max((c.txn.txn_date for c in cleaned if c.kind != Kind.EXCLUDED), default=None)
    for c in cleaned:
        if c.kind == Kind.INCOME and c.effect > 0 and c.source_id:
            payouts[c.source_id].add(c.txn.txn_date)
    gaps = []
    for sid, days in payouts.items():
        info = sources.get(sid)
        if not info or not info.expected_payout_days:
            continue
        limit = info.expected_payout_days * GAP_FACTOR
        ordered = sorted(days)
        for a, b in zip(ordered, [*ordered[1:], None], strict=True):
            length = ((b or data_end) - a).days
            if length > limit:
                gaps.append(PayoutGap(sid, info.name, a, b, length, info.expected_payout_days))
    return sorted(gaps, key=lambda g: (g.last_payout, g.source_id))


def _shares(cleaned: Sequence[Cleaned], sources: Mapping[str, SourceInfo]) -> list[SourceShare]:
    by_source: dict[str | None, Decimal] = defaultdict(Decimal)
    for c in cleaned:
        if c.kind == Kind.INCOME:
            by_source[c.source_id] += c.effect
    whole = total(by_source.values())
    rows = []
    for sid, amount in by_source.items():
        info = sources.get(sid) if sid else None
        name, kind = (info.name, info.kind) if info else ("Unknown source", "unknown")
        rows.append(SourceShare(sid, name, kind, money(amount), percent(amount, whole)))
    return sorted(rows, key=lambda r: (-r.gross_income, r.source_id or ""))


def _seasonality(flows: Sequence[MonthFlow], average: Decimal) -> tuple[str, list[SeasonalMonth]]:
    by_month: dict[int, list[Decimal]] = defaultdict(list)
    for f in flows:
        by_month[f.month.month].append(f.net_income)
    if len(flows) < MIN_MONTHS_FOR_SEASONALITY or any(len(by_month[m]) < 2 for m in range(1, 13)):
        return "insufficient_history", []
    if average <= 0:
        return "no_pattern", []
    result = []
    for m in range(1, 13):
        ratios = [v / average for v in by_month[m]]
        index = (sum(ratios) / len(ratios)).quantize(Decimal("0.01"), ROUND_HALF_UP)
        # A month only counts as a pattern when every year observed agrees.
        pattern = (
            "higher" if all(r >= SEASON_HIGH for r in ratios) else "lower" if all(r <= SEASON_LOW for r in ratios) else "typical"
        )
        result.append(SeasonalMonth(m, index, pattern))
    found = any(s.pattern != "typical" for s in result)
    return ("pattern_observed" if found else "no_pattern"), result


def analyse_income(cleaned: Sequence[Cleaned], flows: Sequence[MonthFlow], sources: Sequence[SourceInfo] = ()) -> IncomeAnalysis:
    lookup = {s.id: s for s in sources}
    values = [f.net_income for f in flows]
    n = len(values)
    missing = missing_months(flows)
    zero = [f.month for f in flows if f.gross_income == 0]
    notes = []
    if missing:
        notes.append(f"{len(missing)} month(s) have no records and were left out, not treated as zero.")
    if zero:
        notes.append(f"{len(zero)} month(s) had spending but no earnings and count as zero income.")

    if n == 0 or not any(f.gross_income for f in flows):
        return IncomeAnalysis(
            "no_data", n, missing, zero, money(0), None, None, None, None, None, None, None,
            _changes(flows), [], [], None, "insufficient_history", [],
            [*notes, "No earned income was found in the records."],
        )  # fmt: skip

    exact_average = sum(values) / n
    average = money(exact_average)
    detail = percentile_25(values) if n >= MIN_MONTHS_FOR_P25 else None
    if detail is None:
        notes.append(
            f"Only {n} month(s) of history: at least {MIN_MONTHS_FOR_P25} are needed for a conservative "
            "income estimate. The average is shown for information and is not used in its place."
        )
    variation = None
    if exact_average > 0:
        variance = sum((v - exact_average) ** 2 for v in values) / n
        variation = percent(variance.sqrt(), exact_average)
    shares = _shares(cleaned, lookup)
    season_status, season = _seasonality(flows, exact_average)
    return IncomeAnalysis(
        status="ok" if detail else "insufficient_history",
        months_observed=n,
        missing_months=missing,
        zero_income_months=zero,
        total_net_income=total(values),
        average_income=average,
        conservative_income=detail.result if detail else None,
        percentile=detail,
        minimum_income=min(values),
        maximum_income=max(values),
        variation_pct=variation,
        volatility=None if variation is None else _level(variation, VOLATILITY_MODERATE_PCT, VOLATILITY_HIGH_PCT),
        monthly=_changes(flows),
        payout_gaps=_gaps(cleaned, lookup),
        sources=shares,
        dependency_level=_level(shares[0].share_pct, DEPENDENCY_MODERATE_PCT, DEPENDENCY_HIGH_PCT) if shares else None,
        seasonality_status=season_status,
        seasonality=season,
        notes=notes,
    )
