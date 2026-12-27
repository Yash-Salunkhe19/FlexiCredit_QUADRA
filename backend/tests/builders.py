"""Small builders for engine tests."""

from datetime import date
from decimal import Decimal

from app.engine.affordability import FinancialInputs
from app.engine.cashflow import monthly_flows
from app.engine.cleaning import Txn, clean
from app.engine.income import SourceInfo, analyse_income
from app.models.enums import Channel, Direction, TxnCategory

RAVI_NET = [29000, 31000, 35000, 27000, 25500, 24000, 18500, 25500, 26000, 32000, 41500, 33000]


def month_of(i: int, start: int = 2025 * 12) -> date:
    n = start + i
    return date(n // 12, n % 12 + 1, 1)


def income_history(values, day=5, source="app"):
    """One payout per month; None leaves the month empty, 0 leaves only an expense record."""
    txns = []
    for i, v in enumerate(values):
        if v is None:
            continue
        d = month_of(i).replace(day=day)
        category, direction = TxnCategory.EARNINGS, Direction.CREDIT
        if v == 0:
            category, direction, v = TxnCategory.RENT, Direction.DEBIT, 1
        txns.append(Txn(f"t{i:03d}", d, Decimal(v), direction, category, Channel.PLATFORM, source_id=source))
    return txns


APP = SourceInfo("app", "App", "gig_platform", 30)


def analyse(txns, sources=(APP,)):
    cleaned = clean(txns)
    return analyse_income(cleaned, monthly_flows(cleaned), sources)


def ravi_inputs(**changes):
    values = {
        "average_income": 29000, "conservative_income": 25500, "essential_expenses": 15000,
        "existing_emi": 3500, "liquidity_buffer": 2500, "proposed_emi": 3800, "savings": 6000,
    } | changes  # fmt: skip
    return FinancialInputs(**{k: None if v is None else Decimal(str(v)) for k, v in values.items()})
