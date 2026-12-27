"""The agreed affordability formula, in one place.

Maximum affordable EMI = conservative income - essential expenses - existing EMI - liquidity buffer
"""

from dataclasses import dataclass, field
from decimal import Decimal

from app.engine.money import ZERO, money


@dataclass(frozen=True)
class FinancialInputs:
    """Monthly figures every calculation starts from. None means the evidence is missing."""

    average_income: Decimal | None
    conservative_income: Decimal | None
    essential_expenses: Decimal | None
    existing_emi: Decimal
    liquidity_buffer: Decimal
    proposed_emi: Decimal | None = None
    savings: Decimal | None = None
    notes: list[str] = field(default_factory=list)

    def __post_init__(self) -> None:
        for name in ("average_income", "conservative_income", "essential_expenses", "existing_emi",
                     "liquidity_buffer", "savings"):  # fmt: skip
            value = getattr(self, name)
            # Net earnings can genuinely be negative when work costs exceed payouts.
            if value is not None and value < 0 and not name.endswith("income"):
                raise ValueError(f"{name} must not be negative")
            if value is not None:
                object.__setattr__(self, name, money(value))
        if self.proposed_emi is not None and self.proposed_emi <= 0:
            raise ValueError("proposed_emi must be positive")
        if self.proposed_emi is not None:
            object.__setattr__(self, "proposed_emi", money(self.proposed_emi))


@dataclass(frozen=True)
class Affordability:
    status: str
    conservative_income: Decimal | None
    essential_expenses: Decimal | None
    existing_emi: Decimal
    liquidity_buffer: Decimal
    formula_result: Decimal | None  # signed result of the formula
    maximum_affordable_emi: Decimal | None  # formula_result, never below zero
    monthly_shortfall: Decimal | None  # how far the formula falls below zero, before any new EMI
    proposed_emi: Decimal | None
    repayment_headroom: Decimal | None  # maximum affordable EMI - proposed EMI
    calculation: str
    explanation: str
    notes: list[str]


CAUTION = "This is an estimate from past earnings, not a guarantee that repayments will be manageable."


def calculate_affordability(i: FinancialInputs) -> Affordability:
    missing = [
        label
        for label, value in (
            ("a conservative income estimate", i.conservative_income),
            ("essential expense records", i.essential_expenses),
        )
        if value is None
    ]
    if missing:
        text = f"Affordability cannot be calculated without {' and '.join(missing)}. More information or human review is needed."
        return Affordability(
            "insufficient_data", i.conservative_income, i.essential_expenses, i.existing_emi,
            i.liquidity_buffer, None, None, None, i.proposed_emi, None, "", text, i.notes,
        )  # fmt: skip

    signed = money(i.conservative_income - i.essential_expenses - i.existing_emi - i.liquidity_buffer)
    maximum, shortfall = max(signed, ZERO), max(-signed, ZERO)
    calculation = f"{i.conservative_income} - {i.essential_expenses} - {i.existing_emi} - {i.liquidity_buffer} = {signed}"
    headroom = None if i.proposed_emi is None else money(maximum - i.proposed_emi)
    if maximum == 0:
        status = "no_capacity"
        text = "Conservative income is fully used by essential expenses, existing EMIs and the buffer"
        text += f", with a monthly shortfall of Rs {shortfall}." if shortfall else "."
    elif headroom is None:
        status = "no_proposed_emi"
        text = f"The estimated maximum affordable EMI is Rs {maximum}. No EMI has been proposed."
    elif headroom < 0:
        status = "exceeds_maximum"
        text = f"The proposed EMI of Rs {i.proposed_emi} is Rs {-headroom} above the estimated maximum of Rs {maximum}."
    elif headroom == 0:
        status = "at_maximum"
        text = f"The proposed EMI equals the estimated maximum of Rs {maximum}, leaving no headroom."
    else:
        status = "within_maximum"
        text = (
            f"The proposed EMI of Rs {i.proposed_emi} is within the estimated maximum of Rs {maximum}, "
            f"leaving Rs {headroom} of headroom."
        )
    return Affordability(
        status, i.conservative_income, i.essential_expenses, i.existing_emi, i.liquidity_buffer, signed,
        maximum, shortfall, i.proposed_emi, headroom, calculation, f"{text} {CAUTION}", i.notes,
    )  # fmt: skip
