"""Transaction cleaning: turns raw records into classified, explainable ones.

Pure and deterministic. Raw records are never altered: each gets a classification, a reason and flags.
Rules are applied in this order:

1. Incomplete (no date, amount or direction)      -> excluded and flagged
2. Pending or failed                              -> excluded
3. Same reference, amount and direction           -> duplicate, excluded
4. Same movement reported by a second feed        -> duplicate, excluded
5. Own-account transfer / loan disbursement       -> never income, even if labelled as earnings
6. Refund or reversal                             -> undoes the original, in the original's month
7. Everything else                                -> classified by category (or description keywords)
"""

import re
from collections import Counter
from collections.abc import Sequence
from dataclasses import dataclass, field
from datetime import date
from decimal import Decimal
from enum import StrEnum

from app.engine.money import ZERO
from app.models.enums import Channel, Direction, TxnCategory, TxnStatus

# Two feeds may report the same payout a little apart.
CROSS_FEED_WINDOW_DAYS = 2


class Kind(StrEnum):
    INCOME = "earned_income"
    WORK_COST = "work_cost"
    ESSENTIAL = "essential_expense"
    DISCRETIONARY = "discretionary_expense"
    EMI = "emi_payment"
    SELF_TRANSFER = "self_transfer"
    LOAN = "loan_disbursement"
    EXCLUDED = "excluded"


@dataclass(frozen=True)
class Txn:
    id: str
    txn_date: date | None
    amount: Decimal | None
    direction: Direction | None
    category: TxnCategory | None
    channel: Channel
    status: TxnStatus = TxnStatus.COMPLETED
    description: str = ""
    source_id: str | None = None
    reference_id: str | None = None
    related_reference_id: str | None = None
    counterparty_account: str | None = None


@dataclass
class Cleaned:
    txn: Txn
    kind: Kind
    reason: str
    effect: Decimal = ZERO  # signed contribution to the bucket named by `kind`
    month: date | None = None
    source_id: str | None = None
    flags: list[str] = field(default_factory=list)

    @property
    def included(self) -> bool:
        return self.effect != 0


C = TxnCategory
_KIND = {
    C.EARNINGS: Kind.INCOME,
    C.WORK_COST: Kind.WORK_COST,
    C.RENT: Kind.ESSENTIAL,
    C.GROCERIES: Kind.ESSENTIAL,
    C.UTILITIES: Kind.ESSENTIAL,
    C.HEALTHCARE: Kind.ESSENTIAL,
    C.EDUCATION: Kind.ESSENTIAL,
    C.HOUSEHOLD: Kind.ESSENTIAL,
    C.DISCRETIONARY: Kind.DISCRETIONARY,
    C.EMI: Kind.EMI,
}
_LOAN = re.compile(r"\bloan (disburs\w*|credit|proceeds)|\bdisbursal\b", re.I)
_OWN = re.compile(r"\b(self[ -]transfer|own account)\b", re.I)
_KEYWORDS = [
    (re.compile(r"\b(payout|wages?|earnings?|salary)\b", re.I), Direction.CREDIT, C.EARNINGS),
    (re.compile(r"\b(fuel|petrol|diesel|vehicle (repair|service))\b", re.I), Direction.DEBIT, C.WORK_COST),
    (re.compile(r"\bemi\b", re.I), Direction.DEBIT, C.EMI),
    (re.compile(r"\brent\b", re.I), Direction.DEBIT, C.RENT),
    (re.compile(r"\b(grocer\w*|kirana|ration)\b", re.I), Direction.DEBIT, C.GROCERIES),
    (
        re.compile(r"\b(electricity|water bill|gas bill|mobile recharge)\b", re.I),
        Direction.DEBIT,
        C.UTILITIES,
    ),
    (re.compile(r"\b(hospital|medical|pharmacy|doctor)\b", re.I), Direction.DEBIT, C.HEALTHCARE),
    (re.compile(r"\b(school|tuition)\b", re.I), Direction.DEBIT, C.EDUCATION),
]
_BANK_FEEDS = (Channel.BANK, Channel.ACCOUNT_AGGREGATOR)
# Lower rank wins when the same movement appears in two feeds. Cash logs are never matched.
_FEED_RANK = {Channel.BANK: 1, Channel.ACCOUNT_AGGREGATOR: 2}


def _agree(a: object, b: object) -> bool:
    return a is None or b is None or a == b


def _find_duplicates(txns: Sequence[Txn]) -> dict[str, tuple[str, str]]:
    """Return {duplicate id: (kept id, reason)}; every kept record absorbs at most one per feed."""
    ordered = sorted(txns, key=lambda t: (_FEED_RANK.get(t.channel, 0), t.txn_date, t.id))
    kept: list[Txn] = []
    by_reference: dict[tuple, str] = {}
    absorbed: set[tuple[str, Channel]] = set()
    result: dict[str, tuple[str, str]] = {}
    for t in ordered:
        key = (t.reference_id, t.amount, t.direction)
        if t.reference_id and key in by_reference:
            result[t.id] = (by_reference[key], "duplicate_reference")
            continue
        match = None
        if t.channel in _BANK_FEEDS:
            candidates = [
                k
                for k in kept
                if k.channel not in (t.channel, Channel.CASH)
                and k.amount == t.amount
                and k.direction == t.direction
                and abs((k.txn_date - t.txn_date).days) <= CROSS_FEED_WINDOW_DAYS
                and _agree(k.source_id, t.source_id)
                and _agree(k.category, t.category)
                and (k.id, t.channel) not in absorbed
            ]
            match = min(candidates, key=lambda k: (abs((k.txn_date - t.txn_date).days), k.id), default=None)
        if match:
            absorbed.add((match.id, t.channel))
            result[t.id] = (match.id, "duplicate_across_feeds")
            continue
        kept.append(t)
        if t.reference_id:
            by_reference[key] = t.id
    return result


def _resolve_category(t: Txn, own_accounts: frozenset[str]) -> tuple[TxnCategory | None, list[str]]:
    """Return the category to use, correcting labels that contradict the evidence."""
    if t.category in (C.REFUND, C.REVERSAL):
        return t.category, []
    actual = t.category
    if t.counterparty_account in own_accounts or _OWN.search(t.description):
        actual = C.SELF_TRANSFER
    elif t.direction == Direction.CREDIT and _LOAN.search(t.description):
        actual = C.LOAN_DISBURSEMENT
    elif actual is None:
        actual = next((c for rx, d, c in _KEYWORDS if d == t.direction and rx.search(t.description)), None)
    return actual, ["recategorised"] if actual != t.category and actual is not None else []


def _classify(t: Txn, own_accounts: frozenset[str]) -> Cleaned:
    category, flags = _resolve_category(t, own_accounts)
    month = t.txn_date.replace(day=1)
    if category is None:
        return Cleaned(t, Kind.EXCLUDED, "uncategorised", month=month, flags=["uncategorised"])
    if category in (C.SELF_TRANSFER, C.SAVINGS):
        return Cleaned(t, Kind.SELF_TRANSFER, "own_money_moved", month=month, flags=flags)
    if category == C.LOAN_DISBURSEMENT:
        return Cleaned(t, Kind.LOAN, "loan_is_not_income", month=month, flags=flags)
    kind = _KIND[category]
    expected = Direction.CREDIT if kind == Kind.INCOME else Direction.DEBIT
    if t.direction != expected:
        return Cleaned(t, Kind.EXCLUDED, "direction_mismatch", month=month, flags=["direction_mismatch"])
    if kind == Kind.INCOME and t.source_id is None:
        flags.append("missing_source")
    return Cleaned(t, kind, "counted", t.amount, month, t.source_id, flags)


def clean(transactions: Sequence[Txn], own_accounts: Sequence[str] = ()) -> list[Cleaned]:
    own = frozenset(own_accounts)
    out: dict[str, Cleaned] = {}
    usable: list[Txn] = []
    for t in transactions:
        if t.txn_date is None or t.amount is None or t.direction is None:
            missing = [
                f"missing_{n}" for n, v in (("date", t.txn_date), ("amount", t.amount), ("direction", t.direction)) if v is None
            ]
            out[t.id] = Cleaned(t, Kind.EXCLUDED, "incomplete", flags=missing)
        elif t.status in (TxnStatus.PENDING, TxnStatus.FAILED):
            out[t.id] = Cleaned(t, Kind.EXCLUDED, f"status_{t.status}", month=t.txn_date.replace(day=1))
        else:
            usable.append(t)

    duplicates = _find_duplicates(usable)
    adjustments: list[Txn] = []
    originals: dict[str, Cleaned] = {}
    lookalikes: Counter = Counter()
    for t in sorted(usable, key=lambda t: (t.txn_date, t.id)):
        if t.id in duplicates:
            kept, reason = duplicates[t.id]
            out[t.id] = Cleaned(
                t,
                Kind.EXCLUDED,
                reason,
                month=t.txn_date.replace(day=1),
                flags=["duplicate", f"duplicate_of:{kept}"],
            )
            continue
        if t.category in (C.REFUND, C.REVERSAL):
            adjustments.append(t)
            continue
        if t.status == TxnStatus.REVERSED:
            c = Cleaned(t, Kind.EXCLUDED, "status_reversed", month=t.txn_date.replace(day=1))
        else:
            c = _classify(t, own)
            look = (t.txn_date, t.amount, t.direction, t.source_id, t.description)
            if t.reference_id is None and c.included:
                # Two genuine cash jobs can look identical, so this is flagged for review, not removed.
                if lookalikes[look]:
                    c.flags.append("possible_duplicate")
                lookalikes[look] += 1
        out[t.id] = c
        if t.reference_id:
            originals.setdefault(t.reference_id, c)

    undone: dict[str, Decimal] = {}
    for t in adjustments:
        month = t.txn_date.replace(day=1)
        original = originals.get(t.related_reference_id) if t.related_reference_id else None
        if original is None:
            out[t.id] = Cleaned(t, Kind.EXCLUDED, "unmatched_adjustment", month=month, flags=["unmatched_adjustment"])
        elif not original.included:
            out[t.id] = Cleaned(t, Kind.EXCLUDED, "original_not_counted", month=month)
        elif t.direction == original.txn.direction:
            out[t.id] = Cleaned(t, Kind.EXCLUDED, "direction_mismatch", month=month, flags=["direction_mismatch"])
        else:
            left = original.effect - undone.get(original.txn.id, ZERO)
            amount = min(t.amount, left)
            undone[original.txn.id] = undone.get(original.txn.id, ZERO) + amount
            flags = ["adjustment_exceeds_original"] if t.amount > left else []
            out[t.id] = Cleaned(t, original.kind, f"{t.category}_applied", -amount, original.month, original.source_id, flags)
    return [out[t.id] for t in transactions]
