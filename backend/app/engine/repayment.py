"""Adaptive repayment comparison: durations, instalment amounts and due dates. Hypothetical only.

Uses the standard reducing-balance EMI. Totals are EMI x months; a real schedule may differ by a few paise.
"""

from collections import defaultdict
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from datetime import date, timedelta
from decimal import Decimal
from enum import StrEnum

from app.engine.affordability import Affordability
from app.engine.cashflow import month_range
from app.engine.cleaning import Cleaned, Kind
from app.engine.money import ZERO, money, percent
from app.engine.stress import ScenarioResult
from app.models.enums import ScenarioName

MAX_MONTHS = 120
DUE_DATE_WINDOW_DAYS = 7
ROUNDING_RESIDUE = Decimal(1)


class Constraint(StrEnum):
    """How cautious the recommendation should be."""

    CONSERVATIVE = "conservative"  # within the maximum affordable EMI
    LEAN = "lean"  # also keeps the buffer in a lean month
    SEVERE = "severe"  # also keeps the buffer in a severe month


@dataclass(frozen=True)
class RepaymentOption:
    tenure_months: int
    emi: Decimal
    total_repayment: Decimal
    total_interest: Decimal
    headroom: Decimal
    fits: list[Constraint]
    scenario_positions: dict[ScenarioName, Decimal]
    trade_off: str


@dataclass(frozen=True)
class InstalmentOption:
    emi: Decimal
    months_needed: int | None  # None: does not repay the loan within MAX_MONTHS
    total_repayment: Decimal | None
    total_interest: Decimal | None
    fits: list[Constraint]


@dataclass(frozen=True)
class DueDateOption:
    day: int
    average_income_before: Decimal  # received in the 7 days up to and including the due date
    share_of_monthly_income_pct: Decimal
    months_checked: int


@dataclass(frozen=True)
class RepaymentPlan:
    status: str  # ok | no_option_fits | insufficient_data
    constraint: Constraint
    emi_limit: Decimal | None
    options: list[RepaymentOption]
    instalments: list[InstalmentOption]
    due_dates: list[DueDateOption]
    recommended_tenure_months: int | None
    recommended_due_day: int | None
    amount_that_would_fit: Decimal | None  # largest loan the limit supports at the longest tenure compared
    explanation: str


def _annuity(annual_rate_pct: Decimal, months: int) -> Decimal:
    """Present value of 1 rupee paid monthly."""
    r = annual_rate_pct / 1200
    return Decimal(months) if r == 0 else (1 - (1 + r) ** -months) / r


def emi_for(principal: Decimal, annual_rate_pct: Decimal, months: int) -> Decimal:
    return money(principal / _annuity(annual_rate_pct, months))


def principal_for(emi: Decimal, annual_rate_pct: Decimal, months: int) -> Decimal:
    return money(emi * _annuity(annual_rate_pct, months))


def _repay_with(principal: Decimal, annual_rate_pct: Decimal, emi: Decimal) -> tuple[int, Decimal] | None:
    """Pay `emi` each month until cleared (the last instalment settles the balance). Returns months and total paid."""
    balance, paid = principal, ZERO
    for month in range(1, MAX_MONTHS + 1):
        balance = money(balance * (1 + annual_rate_pct / 1200))
        # Rounding residue is added to the last instalment instead of creating an extra month.
        payment = balance if balance - emi < ROUNDING_RESIDUE else emi
        balance, paid = balance - payment, paid + payment
        if balance == 0:
            return month, paid
    return None


def due_date_options(cleaned: Sequence[Cleaned], days: Sequence[int]) -> list[DueDateOption]:
    received: dict[date, Decimal] = defaultdict(Decimal)
    for c in cleaned:
        if c.kind == Kind.INCOME and c.effect > 0:
            received[c.txn.txn_date] += c.effect
    used = [c.txn.txn_date for c in cleaned if c.kind != Kind.EXCLUDED]
    if not received:
        return []
    first, last = min(used), max(used)
    months = month_range(first.replace(day=1), last.replace(day=1))
    monthly_average = sum(received.values()) / len(months)
    options = []
    for day in sorted(set(days)):
        windows = []
        for m in months:
            due = m.replace(day=day)
            start = due - timedelta(days=DUE_DATE_WINDOW_DAYS - 1)
            if start >= first and due <= last:  # only windows fully covered by the records
                windows.append(sum((v for d, v in received.items() if start <= d <= due), ZERO))
        if windows:
            average = money(sum(windows) / len(windows))
            options.append(DueDateOption(day, average, percent(average, monthly_average), len(windows)))
    return sorted(options, key=lambda o: (-o.average_income_before, o.day))


def plan_repayment(
    principal: Decimal,
    annual_rate_pct: Decimal,
    tenures: Sequence[int],
    instalments: Sequence[Decimal],
    affordability: Affordability,
    scenarios: Sequence[ScenarioResult],
    due_dates: list[DueDateOption],
    constraint: Constraint,
) -> RepaymentPlan:
    maximum = affordability.maximum_affordable_emi
    if maximum is None or not scenarios:
        return RepaymentPlan(
            "insufficient_data", constraint, None, [], [], [], None, None, None,
            "There is not enough history to compare repayment options.",
        )  # fmt: skip
    in_scenario = {s.name: s.maximum_emi_in_scenario for s in scenarios}
    limits: Mapping[Constraint, Decimal] = {
        Constraint.CONSERVATIVE: maximum,
        Constraint.LEAN: min(maximum, in_scenario[ScenarioName.LEAN]),
        Constraint.SEVERE: min(maximum, in_scenario[ScenarioName.SEVERE]),
    }

    def fits(emi: Decimal) -> list[Constraint]:
        return [c for c in Constraint if emi <= limits[c]]

    options = []
    for n in sorted(set(tenures)):
        emi = emi_for(principal, annual_rate_pct, n)
        interest = max(money(emi * n - principal), ZERO)
        options.append(
            RepaymentOption(
                n, emi, money(emi * n), interest, money(maximum - emi), fits(emi),
                {s.name: money(s.cash_above_buffer_without_new_emi - emi) for s in scenarios},
                f"Rs {emi} a month for {n} months costs about Rs {interest} in interest.",
            )
        )  # fmt: skip
    instalment_options = []
    for emi in sorted(set(instalments)):
        repaid = _repay_with(principal, annual_rate_pct, emi)
        months, paid = repaid or (None, None)
        interest = None if paid is None else paid - principal
        instalment_options.append(InstalmentOption(emi, months, paid, interest, fits(emi)))

    limit = limits[constraint]
    # Shortest tenure that fits: the least interest among the affordable choices.
    best = next((o for o in options if constraint in o.fits), None)
    longest = options[-1].tenure_months
    amount = principal_for(limit, annual_rate_pct, longest)
    if best:
        text = (
            f"{best.tenure_months} months is the shortest option compared that stays within the Rs {limit} limit, "
            "so it costs the least interest of those that fit. A longer duration lowers the EMI but costs more overall."
        )
        failing = [n.value for n, v in best.scenario_positions.items() if v < 0]
        if failing:
            text += f" It would still fall short of the buffer in the {' and '.join(failing)} scenario."
    else:
        text = f"None of the durations compared stays within the Rs {limit} limit."
        if limit > 0:
            text += f" Over {longest} months, that limit supports a loan of about Rs {amount}."
    text += " Hypothetical only: any actual change needs the lender's approval."
    return RepaymentPlan(
        "ok" if best else "no_option_fits", constraint, limit, options, instalment_options, due_dates,
        best.tenure_months if best else None, due_dates[0].day if due_dates else None, amount, text,
    )  # fmt: skip
