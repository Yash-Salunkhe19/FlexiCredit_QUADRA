"""Synthetic demonstration data. Every person, platform and amount here is invented.

Run with: python -m app.services.seed   (safe to repeat: existing workers are left untouched)
"""

from dataclasses import dataclass, field
from datetime import date
from decimal import Decimal

from sqlalchemy.orm import Session

from app.models import (
    BalanceSnapshot,
    IncomeSource,
    Obligation,
    StressScenario,
    Transaction,
    Worker,
)
from app.models.enums import (
    Category,
    Channel,
    Direction,
    Language,
    ScenarioName,
    SourceKind,
    TxnCategory,
    TxnStatus,
)
from app.services.records import refresh_summaries

LAST_MONTH = date(2026, 11, 1)

# Ravi's twelve monthly NET earnings in calendar order (Dec 2025 - Nov 2026). Sorted, they are the
# agreed proposal values. The order itself is illustrative: the proposal only gives the sorted list.
RAVI_NET = [29000, 31000, 35000, 27000, 25500, 24000, 18500, 25500, 26000, 32000, 41500, 33000]


@dataclass
class Source:
    key: str
    name: str
    kind: SourceKind
    channel: Channel
    days: tuple[int, ...]  # days of the month on which it pays
    share: int  # percent of gross income
    payout_days: int


@dataclass
class Profile:
    id: str
    name: str
    category: Category
    city: str
    language: Language
    net: list[int]  # monthly net earnings, oldest first
    sources: list[Source]
    essentials: dict[TxnCategory, int]
    work_cost: int = 0
    existing_emi: int = 0
    buffer: int = 2500
    savings: int = 0
    balance: int = 0
    proposed_emi: int | None = None
    tenure: int | None = 12
    rate: str | None = "24.00"
    scenarios: dict[ScenarioName, int] = field(default_factory=dict)
    extra_expense: dict[int, int] = field(default_factory=dict)  # month index -> healthcare shock


G, C, F, W = SourceKind.GIG_PLATFORM, SourceKind.CASH, SourceKind.CLIENT, SourceKind.EMPLOYER
P, CASH, BANK = Channel.PLATFORM, Channel.CASH, Channel.BANK
T = TxnCategory


def _basics(rent: int, groceries: int, utilities: int, household: int) -> dict[TxnCategory, int]:
    return {T.RENT: rent, T.GROCERIES: groceries, T.UTILITIES: utilities, T.HOUSEHOLD: household}


PROFILES = [
    Profile(
        "ravi",
        "Ravi",
        Category.DELIVERY,
        "Pune",
        Language.HI,
        RAVI_NET,
        [
            Source("swiftdrop", "SwiftDrop (synthetic)", G, P, (7, 14, 21, 28), 55, 7),
            Source("quickcart", "QuickCart (synthetic)", G, P, (10, 25), 30, 15),
            Source("cash", "Cash deliveries", C, CASH, (5, 18), 15, 15),
        ],
        _basics(7000, 4500, 1500, 2000),
        work_cost=3000,
        existing_emi=3500,
        buffer=2500,
        savings=6000,
        balance=3200,
        proposed_emi=3800,
        scenarios={ScenarioName.NORMAL: 29000, ScenarioName.LEAN: 22000, ScenarioName.SEVERE: 14500},
    ),
    Profile(  # stable weekly earnings
        "meena",
        "Meena",
        Category.CAB,
        "Mumbai",
        Language.MR,
        [36000, 36500, 35500, 36000, 37000, 36000, 35000, 36500, 36000, 36500, 37000, 36000],
        [Source("cityride", "CityRide (synthetic)", G, P, (7, 14, 21, 28), 100, 7)],
        _basics(9000, 6000, 2000, 2500),
        work_cost=9000,
        existing_emi=4000,
        buffer=4000,
        savings=60000,
        balance=12000,
        proposed_emi=6000,
    ),
    Profile(  # highly irregular, with a real zero-income month
        "arjun",
        "Arjun",
        Category.FREELANCER,
        "Bengaluru",
        Language.EN,
        [62000, 18000, 45000, 9000, 70000, 0, 38000, 55000, 12000, 48000, 30000, 21000],
        [
            Source("clienta", "Design client A", F, BANK, (12,), 65, 30),
            Source("clientb", "Design client B", F, BANK, (26,), 35, 30),
        ],
        _basics(12000, 5000, 2500, 1500),
        buffer=5000,
        savings=40000,
        balance=15000,
        proposed_emi=5000,
    ),
    Profile(  # several platforms
        "fatima",
        "Fatima",
        Category.DELIVERY,
        "Hyderabad",
        Language.EN,
        [27000, 28500, 26000, 30000, 31000, 29000, 27500, 28000, 32000, 30500, 33000, 31500],
        [
            Source("swiftdrop", "SwiftDrop (synthetic)", G, P, (7, 14, 21, 28), 40, 7),
            Source("quickcart", "QuickCart (synthetic)", G, P, (10, 25), 35, 15),
            Source("parcelgo", "ParcelGo (synthetic)", G, P, (15, 28), 25, 15),
        ],
        _basics(6500, 4500, 1500, 1500),
        work_cost=3500,
        buffer=3000,
        savings=25000,
        balance=8000,
        proposed_emi=5000,
    ),
    Profile(  # cash first, recent income loss and a medical expense
        "suresh",
        "Suresh",
        Category.DAILY_WAGE,
        "Nagpur",
        Language.HI,
        [15000, 15500, 14500, 16000, 15000, 14000, 13000, 12500, 15000, 15500, 14500, 8000],
        [Source("sitework", "Construction site wages", C, CASH, (4, 8, 12, 16, 20, 24, 28), 100, 5)],
        _basics(3500, 4500, 800, 1000),
        existing_emi=1500,
        buffer=1500,
        savings=1000,
        balance=900,
        proposed_emi=2000,
        extra_expense={11: 6000},
    ),
    Profile(  # 24 months with a repeating festive-season peak
        "kavita",
        "Kavita",
        Category.FREELANCER,
        "Jaipur",
        Language.HI,
        [
            38000,
            20000,
            19000,
            21000,
            22000,
            20000,
            18000,
            17000,
            19000,
            24000,
            45000,
            48000,
            40000,
            21000,
            20000,
            22000,
            23000,
            21000,
            19000,
            18000,
            20000,
            26000,
            47000,
            50000,
        ],
        [Source("events", "Event decoration clients", F, BANK, (9, 23), 100, 15)],
        _basics(5500, 4000, 1200, 1300),
        buffer=3000,
        savings=30000,
        balance=10000,
        proposed_emi=3000,
    ),
    Profile(  # too little history for a P25 estimate
        "imran",
        "Imran",
        Category.CAB,
        "Delhi",
        Language.HI,
        [24000, 26000, 25000, 27000],
        [Source("cityride", "CityRide (synthetic)", G, P, (7, 14, 21, 28), 100, 7)],
        _basics(6000, 4500, 1500, 1500),
        work_cost=6000,
        buffer=2500,
        savings=5000,
        balance=3000,
        proposed_emi=3000,
    ),
]


def _month(index_from_end: int) -> date:
    n = LAST_MONTH.year * 12 + LAST_MONTH.month - 1 - index_from_end
    return date(n // 12, n % 12 + 1, 1)


def _split(total: int, parts: int) -> list[int]:
    base = total // parts
    return [base] * (parts - 1) + [total - base * (parts - 1)]


def _transactions(p: Profile) -> list[Transaction]:
    rows: list[Transaction] = []

    def add(day: date, amount: int, direction: Direction, category: T, channel: Channel, text: str, **kw):
        n = len(rows) + 1
        kw.setdefault("reference_id", f"{p.id}-ref-{n:04d}")
        rows.append(
            Transaction(
                id=f"{p.id}-{n:04d}",
                worker_id=p.id,
                txn_date=day,
                amount=Decimal(amount),
                direction=direction,
                category=category,
                channel=channel,
                description=text,
                **kw,
            )
        )

    for i, net in enumerate(p.net):
        month = _month(len(p.net) - 1 - i)
        gross = net + p.work_cost if net else 0
        remaining = gross
        for s_index, s in enumerate(p.sources):
            amount = remaining if s_index == len(p.sources) - 1 else gross * s.share // 100
            remaining -= amount
            if amount:
                for day, part in zip(s.days, _split(amount, len(s.days)), strict=True):
                    add(
                        month.replace(day=day),
                        part,
                        Direction.CREDIT,
                        T.EARNINGS,
                        s.channel,
                        f"Payout from {s.name}",
                        source_id=f"{p.id}-{s.key}",
                    )
        if gross and p.work_cost:
            add(month.replace(day=27), p.work_cost, Direction.DEBIT, T.WORK_COST, BANK, "Fuel and upkeep")
        for category, amount in p.essentials.items():
            add(month.replace(day=2), amount, Direction.DEBIT, category, Channel.HOUSEHOLD, category.value)
        if i in p.extra_expense:
            add(
                month.replace(day=17),
                p.extra_expense[i],
                Direction.DEBIT,
                T.HEALTHCARE,
                Channel.HOUSEHOLD,
                "Hospital visit",
            )
        if p.existing_emi:
            add(month.replace(day=5), p.existing_emi, Direction.DEBIT, T.EMI, Channel.EMI, "Existing loan EMI")

    if p.id == "ravi":  # noise the cleaning step must remove without changing any total
        first = next(r for r in rows if r.source_id == "ravi-swiftdrop" and r.txn_date.month == 11)
        add(
            first.txn_date,
            int(first.amount),
            Direction.CREDIT,
            T.EARNINGS,
            BANK,
            "NEFT credit SwiftDrop",
            source_id=first.source_id,
            reference_id="ravi-bank-0001",
        )
        add(
            date(2026, 11, 12),
            2000,
            Direction.CREDIT,
            T.SELF_TRANSFER,
            BANK,
            "Transfer from own account",
            counterparty_account="RAVI-SAVINGS-0002",
        )
        add(
            date(2026, 10, 9),
            1200,
            Direction.DEBIT,
            T.DISCRETIONARY,
            BANK,
            "Phone accessory",
            reference_id="ravi-shop-1",
        )
        add(
            date(2026, 10, 13),
            1200,
            Direction.CREDIT,
            T.REFUND,
            BANK,
            "Refund phone accessory",
            related_reference_id="ravi-shop-1",
        )
        add(
            date(2026, 9, 21),
            1500,
            Direction.CREDIT,
            T.EARNINGS,
            P,
            "Failed payout",
            source_id="ravi-swiftdrop",
            status=TxnStatus.FAILED,
        )
    return rows


def seed(db: Session) -> list[str]:
    """Insert any missing demonstration workers and return the ids that were added."""
    added = []
    for p in PROFILES:
        if db.get(Worker, p.id):
            continue
        db.add(
            Worker(
                id=p.id,
                name=p.name,
                category_code=p.category.value,
                city=p.city,
                preferred_language=p.language,
                own_accounts=[f"{p.id.upper()}-SAVINGS-0002"],
                liquidity_buffer=Decimal(p.buffer),
                proposed_emi=Decimal(p.proposed_emi) if p.proposed_emi else None,
                proposed_tenure_months=p.tenure,
                proposed_annual_rate_pct=Decimal(p.rate) if p.rate else None,
                income_sources=[
                    IncomeSource(id=f"{p.id}-{s.key}", name=s.name, kind=s.kind, expected_payout_days=s.payout_days)
                    for s in p.sources
                ],
                obligations=[Obligation(name="Existing loan", monthly_amount=Decimal(p.existing_emi))] if p.existing_emi else [],
                balances=[
                    BalanceSnapshot(
                        as_of=date(2026, 11, 30),
                        savings=Decimal(p.savings),
                        available_balance=Decimal(p.balance),
                    )
                ],
                scenarios=[StressScenario(name=n, monthly_income=Decimal(v)) for n, v in p.scenarios.items()],
            )
        )
        db.flush()
        db.add_all(_transactions(p))
        db.flush()
        refresh_summaries(db, db.get_one(Worker, p.id))
        db.flush()
        added.append(p.id)
    db.commit()
    return added


if __name__ == "__main__":
    from app.db.session import get_engine

    with Session(get_engine()) as session:
        print("Added synthetic workers:", seed(session) or "none (already present)")
