"""Expected totals in this file were worked out by hand; see the comments beside each case."""

from datetime import date
from decimal import Decimal

import pytest

from app.engine.cashflow import data_quality, missing_months, monthly_flows
from app.engine.cleaning import Kind, Txn, clean
from app.engine.money import money
from app.models.enums import Channel, Direction, TxnCategory, TxnStatus
from tests.conftest import as_worker

C, CR, DR = TxnCategory, Direction.CREDIT, Direction.DEBIT


def t(id, day, amount, category, direction=CR, channel=Channel.PLATFORM, month=1, **kw):
    kw.setdefault("source_id", "app" if category == C.EARNINGS else None)
    return Txn(
        id,
        date(2026, month, day),
        None if amount is None else Decimal(amount),
        direction,
        category,
        channel,
        **kw,
    )


def one(cleaned, id):
    return next(c for c in cleaned if c.txn.id == id)


def flow(txns, own=()):
    return monthly_flows(clean(txns, own))


def test_hand_calculated_messy_month():
    txns = [
        t("a", 5, 5000, C.EARNINGS, reference_id="R1"),
        t("b", 5, 5000, C.EARNINGS, reference_id="R1"),  # duplicate reference
        t("c", 6, 5000, C.EARNINGS, channel=Channel.BANK, reference_id="N9"),  # bank copy of a
        t("d", 8, 3000, C.EARNINGS, channel=Channel.CASH, source_id="cash"),
        t("e", 9, 2000, C.EARNINGS, reference_id="R2"),
        t("f", 10, 2000, C.REVERSAL, DR, related_reference_id="R2"),  # cancels e
        t("g", 11, 10000, C.SELF_TRANSFER, channel=Channel.BANK),
        t("h", 12, 20000, C.LOAN_DISBURSEMENT, channel=Channel.BANK),
        t("i", 13, 900, C.EARNINGS, status=TxnStatus.FAILED),
        t("j", 14, 1000, C.WORK_COST, DR),
        t("k", 15, 4000, C.RENT, DR),
        t("l", 16, 600, C.DISCRETIONARY, DR, reference_id="S1"),
        t("m", 17, 200, C.REFUND, related_reference_id="S1"),  # partial refund
        t("n", 18, None, C.EARNINGS),  # no amount
        t("o", 19, 1500, C.EMI, DR),
    ]
    (jan,) = flow(txns)
    assert jan.gross_income == 8000  # 5,000 + 3,000
    assert jan.work_costs == 1000
    assert jan.net_income == 7000
    assert jan.essential_expenses == 4000
    assert jan.discretionary_expenses == 400  # 600 - 200
    assert jan.emi_payments == 1500
    assert jan.net_cash_flow == 1100  # 7,000 - 4,000 - 400 - 1,500


def test_mislabelled_transfers_and_loans_never_become_income():
    cleaned = clean(
        [
            t("a", 1, 9000, C.EARNINGS, counterparty_account="ME-2"),
            t("b", 2, 9000, C.EARNINGS, description="Self transfer to wallet"),
            t("c", 3, 9000, C.EARNINGS, description="Loan disbursal XYZ"),
            t("d", 4, 9000, None, description="Loan credit"),
        ],
        ["ME-2"],
    )
    assert [c.kind for c in cleaned] == [Kind.SELF_TRANSFER, Kind.SELF_TRANSFER, Kind.LOAN, Kind.LOAN]
    assert all(not c.included and "recategorised" in c.flags for c in cleaned)


def test_missing_category_uses_keywords_or_is_flagged():
    cleaned = clean(
        [
            t("a", 1, 700, None, description="Weekly payout", source_id="app"),
            t("b", 2, 300, None, DR, description="Petrol pump"),
            t("c", 3, 300, None, description="UPI 8839"),
        ]
    )
    assert [c.kind for c in cleaned] == [Kind.INCOME, Kind.WORK_COST, Kind.EXCLUDED]
    assert cleaned[2].flags == ["uncategorised"]


def test_reversed_status_plus_reversal_entry_is_not_subtracted_twice():
    f = flow(
        [
            t("a", 1, 4000, C.EARNINGS, reference_id="A"),
            t("b", 2, 1000, C.EARNINGS, reference_id="B", status=TxnStatus.REVERSED),
            t("c", 3, 1000, C.REVERSAL, DR, related_reference_id="B"),
        ]
    )
    assert f[0].gross_income == 4000


def test_reversal_is_applied_to_the_original_month_and_capped():
    cleaned = clean(
        [
            t("a", 30, 4000, C.EARNINGS, reference_id="A"),
            t("b", 2, 3000, C.REVERSAL, DR, month=2, related_reference_id="A"),
            t("c", 3, 3000, C.REVERSAL, DR, month=2, related_reference_id="A"),  # only 1,000 is left
            t("d", 4, 500, C.EARNINGS, month=2),
        ]
    )
    f = monthly_flows(cleaned)
    assert [x.gross_income for x in f] == [0, 500]
    assert "adjustment_exceeds_original" in one(cleaned, "c").flags


def test_unmatched_refund_is_flagged_and_not_income():
    (c,) = clean([t("a", 1, 500, C.REFUND)])
    assert not c.included and c.flags == ["unmatched_adjustment"]


def test_cross_feed_matching_is_one_to_one_and_ignores_cash():
    cleaned = clean(
        [
            t("p1", 5, 1000, C.EARNINGS),
            t("b1", 5, 1000, C.EARNINGS, channel=Channel.BANK),
            t("b2", 6, 1000, C.EARNINGS, channel=Channel.BANK),  # a second real payout
            t("b3", 20, 1000, C.EARNINGS, channel=Channel.BANK),  # too far away
            t("a1", 5, 1000, C.EARNINGS, channel=Channel.ACCOUNT_AGGREGATOR),  # third copy of p1
            t("k1", 25, 800, C.EARNINGS, channel=Channel.CASH, source_id=None),
            t("b4", 25, 800, C.EARNINGS, channel=Channel.BANK, source_id=None),
        ]
    )
    counted = {c.txn.id for c in cleaned if c.included}
    assert counted == {"p1", "b2", "b3", "k1", "b4"}


def test_identical_cash_jobs_are_flagged_not_removed():
    cleaned = clean([t(i, 3, 500, C.EARNINGS, channel=Channel.CASH) for i in "ab"])
    assert all(c.included for c in cleaned)
    assert cleaned[1].flags == ["possible_duplicate"]


def test_direction_mismatch_is_excluded():
    (c,) = clean([t("a", 1, 500, C.EARNINGS, DR)])
    assert c.flags == ["direction_mismatch"] and not c.included


def test_zero_income_month_is_kept_but_empty_month_is_missing():
    f = flow([t("a", 1, 100, C.EARNINGS), t("b", 1, 50, C.RENT, DR, month=2), t("c", 1, 100, C.EARNINGS, month=5)])
    assert [(x.month.month, x.net_income) for x in f] == [(1, 100), (2, 0), (5, 100)]
    assert [m.month for m in missing_months(f)] == [3, 4]


def test_quality_and_empty_input():
    q = data_quality(clean([t("a", 1, 100, C.EARNINGS), t("b", 1, None, C.EARNINGS)]))
    assert q.usable_pct == 50 and q.rating == "poor" and q.flags == {"missing_amount": 1}
    assert monthly_flows([]) == [] and data_quality([]).rating == "no_data"


def test_order_does_not_matter_and_paise_are_exact():
    txns = [t(str(i), 1 + i % 28, "0.10", C.EARNINGS, reference_id=str(i)) for i in range(30)]
    assert flow(txns) == flow(txns[::-1])
    assert flow(txns)[0].gross_income == Decimal("3.00")
    with pytest.raises(TypeError):
        money(0.1)


# --- API ---------------------------------------------------------------------------------------------


def payload(wid, *rows):
    return {"worker_id": wid, "transactions": list(rows)}


def row(day, amount, category="earnings", direction="credit", channel="platform_payout", **kw):
    return {
        "txn_date": f"2026-01-{day:02d}",
        "amount": amount,
        "category": category,
        "direction": direction,
        "channel": channel,
        **kw,
    }


def test_ingest_and_summaries(api, new_worker):
    wid = new_worker()
    src = {"source_id": f"{wid}-app"}
    r = api.post(
        "/api/v1/transactions/ingest",
        json=payload(
            wid,
            row(3, "5000.50", reference_id="x", **src),
            row(3, "5000.50", reference_id="x", **src),
            row(4, "9999", "loan_disbursement", channel="mock_bank"),
            row(5, "1200", "groceries", "debit", "household_expense"),
            {"channel": "cash_log", "amount": "400"},
        )
        | {"balances": [{"as_of": "2026-01-31", "savings": "100", "available_balance": "50"}]},
    )
    assert r.status_code == 201, r.text
    assert r.json()["data"]["data_quality"]["exclusions"] == {
        "duplicate_reference": 1,
        "incomplete": 1,
        "loan_is_not_income": 1,
    }
    flow_ = api.get("/api/v1/transactions/monthly-cash-flow", params={"worker_id": wid}).json()["data"]
    assert flow_["months"][0]["net_income"] == "5000.50"
    assert flow_["months"][0]["net_cash_flow"] == "3800.50"
    summary = api.get("/api/v1/transactions/cleaning-summary", params={"worker_id": wid}).json()["data"]
    assert summary["totals_by_classification"] == {"earned_income": "5000.50", "essential_expense": "1200.00"}
    listed = api.get("/api/v1/transactions", params={"worker_id": wid}).json()["data"]
    assert listed["total"] == 5
    assert {i["reason"] for i in listed["items"]} >= {"incomplete", "duplicate_reference", "counted"}


def test_ingest_is_all_or_nothing(api, new_worker):
    wid = new_worker()
    r = api.post(
        "/api/v1/transactions/ingest",
        json=payload(wid, row(1, "10", id=f"{wid}-1"), row(2, "10", id=f"{wid}-1")),
    )
    assert r.status_code == 409
    assert api.get(f"/api/v1/workers/{wid}/transactions").json()["data"]["total"] == 0


def test_ingest_rejects_bad_input(api, new_worker):
    wid = new_worker()
    url = "/api/v1/transactions/ingest"
    assert api.post(url, json=payload(wid, row(1, "-5"))).status_code == 422
    assert api.post(url, json=payload(wid, row(1, "5", source_id="ravi-cash"))).status_code == 422
    assert api.post(url, json=payload("ghost")).status_code == 404
    assert api.post(url, json=payload(wid), headers=as_worker("ravi")).status_code == 403


def test_ravi_noise_is_removed(api):
    q = api.get("/api/v1/transactions/cleaning-summary", params={"worker_id": "ravi"}).json()["data"]
    assert q["data_quality"]["exclusions"] == {
        "duplicate_across_feeds": 1,
        "own_money_moved": 1,
        "status_failed": 1,
    }
    months = api.get("/api/v1/transactions/monthly-cash-flow", params={"worker_id": "ravi"}).json()["data"]["months"]
    assert sorted(Decimal(m["net_income"]) for m in months) == [
        18500,
        24000,
        25500,
        25500,
        26000,
        27000,
        29000,
        31000,
        32000,
        33000,
        35000,
        41500,
    ]
    assert {m["essential_expenses"] for m in months} == {"15000.00"}
