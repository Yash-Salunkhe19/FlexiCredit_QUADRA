"""Rule-based Shock Detector. Each alert states the rule's own figures; nothing here predicts default.

| Rule                | Warning                            | Critical                  |
| income_drop         | 20% below the previous 3 months    | 40% below                 |
| expense_spike       | 25% above the previous 3 months    | 50% above                 |
| payout_gap          | longer than 1.5x the usual gap     | longer than 3x            |
| low_savings         | below one month of needs           | below the required buffer |
| negative_cash_flow  | spending above earnings last month | gap larger than savings   |
"""

from collections.abc import Sequence
from dataclasses import dataclass
from datetime import date
from decimal import Decimal
from enum import StrEnum

from app.engine.affordability import FinancialInputs
from app.engine.assessment import one_month_needs
from app.engine.cashflow import MonthFlow
from app.engine.income import IncomeAnalysis
from app.engine.messages import Message, message
from app.engine.money import ZERO, money, percent

COMPARISON_MONTHS = 3
INCOME_DROP = (Decimal(20), Decimal(40))
EXPENSE_SPIKE = (Decimal(25), Decimal(50))
CRITICAL_GAP_FACTOR = 3


class Severity(StrEnum):
    WARNING = "warning"
    CRITICAL = "critical"


@dataclass(frozen=True)
class Alert:
    rule: str
    severity: Severity
    on: date | None  # month or date concerned
    is_current: bool
    message: Message


def _grade(value: Decimal, limits: tuple[Decimal, Decimal]) -> Severity | None:
    return Severity.CRITICAL if value >= limits[1] else Severity.WARNING if value >= limits[0] else None


def _monthly(flows: Sequence[MonthFlow]) -> list[Alert]:
    alerts = []
    for n in range(COMPARISON_MONTHS, len(flows)):
        now, before = flows[n], flows[n - COMPARISON_MONTHS : n]
        current = n == len(flows) - 1

        usual = money(sum(f.net_income for f in before) / COMPARISON_MONTHS)
        drop = percent(usual - now.net_income, usual) if usual > 0 else ZERO
        if severity := _grade(drop, INCOME_DROP):
            m = message("alert_income_drop", month=now.month.strftime("%m/%Y"), amount=now.net_income, usual=usual, pct=drop)
            alerts.append(Alert("income_drop", severity, now.month, current, m))

        spent = now.essential_expenses + now.discretionary_expenses
        usual = money(sum(f.essential_expenses + f.discretionary_expenses for f in before) / COMPARISON_MONTHS)
        rise = percent(spent - usual, usual) if usual > 0 else ZERO
        if severity := _grade(rise, EXPENSE_SPIKE):
            m = message("alert_expense_spike", month=now.month.strftime("%m/%Y"), amount=spent, usual=usual, pct=rise)
            alerts.append(Alert("expense_spike", severity, now.month, current, m))
    return alerts


def _gaps(income: IncomeAnalysis) -> list[Alert]:
    alerts = []
    for g in income.payout_gaps:
        ongoing = g.next_payout is None
        severity = Severity.CRITICAL if g.gap_days > CRITICAL_GAP_FACTOR * g.expected_days else Severity.WARNING
        code = "alert_payout_missing" if ongoing else "alert_payout_gap"
        m = message(code, name=g.source_name, days=g.gap_days, expected=g.expected_days)
        alerts.append(Alert("payout_gap", severity, g.last_payout, ongoing, m))
    return alerts


def _liquidity(flows: Sequence[MonthFlow], i: FinancialInputs) -> list[Alert]:
    alerts = []
    needs = one_month_needs(i)
    if i.savings is not None:
        if i.savings < i.liquidity_buffer:
            m = message("alert_savings_below_buffer", savings=i.savings, buffer=i.liquidity_buffer)
            alerts.append(Alert("low_savings", Severity.CRITICAL, None, True, m))
        elif needs is not None and i.savings < needs:
            m = message("alert_savings_below_month", savings=i.savings, needed=needs)
            alerts.append(Alert("low_savings", Severity.WARNING, None, True, m))
    if flows and flows[-1].net_cash_flow < 0:
        gap = -flows[-1].net_cash_flow
        severity = Severity.CRITICAL if gap > (i.savings or ZERO) else Severity.WARNING
        m = message("alert_negative_cash_flow", month=flows[-1].month.strftime("%m/%Y"), amount=gap)
        alerts.append(Alert("negative_cash_flow", severity, flows[-1].month, True, m))
    return alerts


def detect_shocks(flows: Sequence[MonthFlow], income: IncomeAnalysis, i: FinancialInputs) -> list[Alert]:
    """Current alerts first, then critical before warning, then newest first."""
    alerts = [*_monthly(flows), *_gaps(income), *_liquidity(flows, i)]
    return sorted(
        alerts,
        key=lambda a: (
            not a.is_current, a.severity != Severity.CRITICAL, -(a.on or date.max).toordinal(), a.rule, str(a.message.params),
        ),
    )  # fmt: skip
