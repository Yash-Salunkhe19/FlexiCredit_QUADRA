"""Explanations as data: a message code plus the verified numbers it mentions.

Calculation code emits messages; `render` turns them into a language. Wording can therefore never change
a number, and a translation can never affect a calculation.
"""

import re
from dataclasses import dataclass, field
from decimal import Decimal

from app.engine.money import money
from app.engine.translations import TEMPLATES, TERMS


@dataclass(frozen=True)
class Message:
    code: str
    params: dict[str, str] = field(default_factory=dict)


def message(code: str, **params: object) -> Message:
    return Message(code, {k: str(v) for k, v in params.items()})


def format_inr(value: Decimal | str) -> str:
    """Indian digit grouping: 1234567.5 -> ₹12,34,567.50; whole rupees omit the paise."""
    amount = money(value)
    whole, paise = str(abs(amount)).split(".")
    head, tail = whole[:-3], whole[-3:]
    groups = re.findall(r"\d{1,2}", head[::-1])
    grouped = ",".join([*(g[::-1] for g in reversed(groups)), tail])
    return f"{'-' if amount < 0 else ''}₹{grouped}{'' if paise == '00' else '.' + paise}"


class _Params(dict):
    """Lets a template write {x:inr} for money and {x:term} for a translated word."""

    def __init__(self, params: dict[str, str], language: str):
        super().__init__({k: _Value(v, language) for k, v in params.items()})


class _Value(str):
    language: str

    def __new__(cls, value: str, language: str):
        obj = super().__new__(cls, value)
        obj.language = language
        return obj

    def __format__(self, spec: str) -> str:
        if spec == "inr":
            return format_inr(str(self))
        if spec == "term":
            return TERMS[self.language][str(self)]
        return str(self)


def render(m: Message, language: str = "en") -> str:
    return TEMPLATES[language][m.code].format_map(_Params(m.params, language))
