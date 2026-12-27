"""Decimal-safe money helpers. Amounts are rupees with two decimals; ratios are Decimals too."""

from collections.abc import Iterable
from decimal import ROUND_HALF_UP, Decimal

ZERO = Decimal("0.00")
_PAISA = Decimal("0.01")


def money(value: Decimal | int | str) -> Decimal:
    if isinstance(value, float):
        raise TypeError("Money must not be created from a float")
    return Decimal(value).quantize(_PAISA, ROUND_HALF_UP)


def total(values: Iterable[Decimal]) -> Decimal:
    return money(sum(values, ZERO))


def to_paise(value: Decimal) -> int:
    return int(money(value) * 100)


def from_paise(value: int) -> Decimal:
    return money(Decimal(int(value)) / 100)


def percent(part: Decimal, whole: Decimal) -> Decimal:
    """Percentage with one decimal; zero when there is nothing to divide by."""
    return (part * 100 / whole).quantize(Decimal("0.1"), ROUND_HALF_UP) if whole else Decimal("0.0")
