import random
from datetime import date
from decimal import Decimal

import numpy as np
import pytest

from app.engine.income import SourceInfo, percentile_25
from tests.builders import RAVI_NET, analyse, income_history


def D(*v):
    return [Decimal(str(x)) for x in v]


def test_ravi_p25_and_average():
    a = analyse(income_history(RAVI_NET))
    assert a.conservative_income == Decimal("25500.00")
    assert a.average_income == Decimal("29000.00")
    assert (a.minimum_income, a.maximum_income) == (18500, 41500)
    # Hand check: squared deviations (thousands) sum to 394; sqrt(394/12)/29 = 19.8%
    assert a.variation_pct == Decimal("19.8") and a.volatility == "moderate"


@pytest.mark.parametrize(
    "values, expected",
    [
        ([10, 20, 30, 40], "17.50"),  # position 0.75: 10 + 0.75 x 10. Nearest-rank would give 10
        ([10, 20, 30, 40, 50], "20.00"),
        ([1, 2], "1.25"),
        ([7], "7.00"),
        ([100, 200, 300, 400, 500, 600, 700], "250.00"),
        (["0.01", "0.02"], "0.01"),  # 0.0125 rounds to 0.01
    ],
)
def test_known_percentiles(values, expected):
    assert percentile_25(D(*values)).result == Decimal(expected)


def test_percentile_matches_exact_decimal_arithmetic_on_many_inputs():
    rng = random.Random(7)
    for _ in range(300):
        v = sorted(Decimal(rng.randrange(0, 10**10)) / 100 for _ in range(rng.randrange(1, 40)))
        pos = Decimal(len(v) - 1) / 4
        low = int(pos)
        exact = v[low] + (v[min(low + 1, len(v) - 1)] - v[low]) * (pos - low)
        result = percentile_25(v).result
        assert abs(result - exact) <= Decimal("0.005")
        assert float(result) == pytest.approx(np.percentile([float(x) for x in v], 25), abs=0.006)


def test_percentile_of_nothing_is_an_error():
    with pytest.raises(ValueError):
        percentile_25([])


def test_insufficient_history_never_substitutes_the_average():
    a = analyse(income_history([20000] * 5))
    assert a.status == "insufficient_history"
    assert a.conservative_income is None and a.average_income == 20000
    assert any("at least 6" in n for n in a.notes)
    assert analyse(income_history([20000] * 6)).conservative_income == 20000


def test_no_income_at_all():
    assert analyse([]).status == "no_data"
    a = analyse(income_history([0, 0, 0, 0, 0, 0, 0]))
    assert a.status == "no_data" and a.conservative_income is None


def test_missing_months_are_reported_and_zero_months_count():
    a = analyse(income_history([100, 100, None, 100, 0, 0, 100, 100]))
    assert a.missing_months == [date(2025, 3, 1)]
    assert a.months_observed == 7 and len(a.zero_income_months) == 2
    # Net for a zero month is 0 (its rent record is a household expense, not a deduction from earnings).
    # Sorted: 0 0 100 100 100 100 100, position 1.5 -> 50
    assert a.conservative_income == 50


def test_household_spending_does_not_reduce_net_earnings():
    a = analyse(income_history([0, 100, 100, 100, 100, 100]))
    assert a.minimum_income == 0 and a.maximum_income == 100


def test_volatility_levels_and_changes():
    assert analyse(income_history([100] * 6)).volatility == "low"
    a = analyse(income_history([100, 10, 200, 20, 150, 30]))
    assert a.volatility == "high"
    assert a.monthly[0].change is None and a.monthly[1].change_pct == Decimal("-90.0")


def test_payout_gaps_include_the_still_open_one():
    txns = income_history([100, 100, None, 100])  # Jan 5, Feb 5, Apr 5
    late = income_history([None] * 5 + [50], source="other")  # another source on 5 Jun
    late = [type(x)(**{**x.__dict__, "id": "z"}) for x in late]
    a = analyse(txns + late, [SourceInfo("app", "App", "gig_platform", 30), SourceInfo("other", "O", "cash")])
    assert [(g.last_payout, g.next_payout, g.gap_days) for g in a.payout_gaps] == [
        (date(2025, 2, 5), date(2025, 4, 5), 59),
        (date(2025, 4, 5), None, 61),
    ]


def test_source_distribution_and_dependency():
    big = income_history([900] * 6)
    small = [type(x)(**{**x.__dict__, "id": "s" + x.id}) for x in income_history([100] * 6, source="b")]
    a = analyse(big + small, [SourceInfo("app", "App", "gig_platform"), SourceInfo("b", "B", "cash")])
    assert [(s.source_id, s.share_pct) for s in a.sources] == [("app", 90), ("b", 10)]
    assert a.dependency_level == "high"


def test_seasonality_needs_two_full_years_and_agreement():
    year = [100] * 9 + [300, 300, 100]
    assert analyse(income_history(year)).seasonality_status == "insufficient_history"
    a = analyse(income_history(year * 2))
    assert a.seasonality_status == "pattern_observed"
    assert [s.calendar_month for s in a.seasonality if s.pattern == "higher"] == [10, 11]
    one_off = [100] * 23 + [400]  # December was high only once
    assert all(s.pattern != "higher" for s in analyse(income_history(one_off)).seasonality)


def test_api_ravi(api):
    base = "/api/v1/income/ravi"
    c = api.get(f"{base}/conservative").json()["data"]
    assert c["conservative_income"] == "25500.00" and c["average_income"] == "29000.00"
    assert c["percentile"]["position"] == "2.75" and "25th percentile" in c["percentile"]["text"]
    full = api.get(f"{base}/analytics").json()["data"]
    assert full["months_observed"] == 12 and full["payout_gaps"] == []
    assert [s["share_pct"] for s in full["sources"]] == ["55.0", "30.0", "15.0"]
    assert len(api.get(f"{base}/monthly").json()["data"]["monthly"]) == 12
    assert api.get(f"{base}/average").json()["data"]["average_income"] == "29000.00"
    assert api.get(f"{base}/volatility").json()["data"]["volatility"] == "moderate"


def test_api_other_profiles(api):
    def get(w):
        return api.get(f"/api/v1/income/{w}/analytics").json()["data"]

    assert get("imran")["status"] == "insufficient_history" and get("imran")["conservative_income"] is None
    assert get("meena")["volatility"] == "low" and get("meena")["dependency_level"] == "high"
    arjun = get("arjun")
    assert arjun["volatility"] == "high" and len(arjun["zero_income_months"]) == 1 and arjun["payout_gaps"]
    assert get("kavita")["seasonality_status"] == "pattern_observed"


def test_duplicate_upload_does_not_change_income(api, new_worker):
    wid = new_worker()
    rows = [
        {"txn_date": f"2026-{m:02d}-05", "amount": "1000", "direction": "credit", "category": "earnings",
         "channel": "platform_payout", "source_id": f"{wid}-app", "reference_id": f"r{m}"}
        for m in range(1, 8)
    ]  # fmt: skip
    for _ in range(2):
        r = api.post("/api/v1/transactions/ingest", json={"worker_id": wid, "transactions": rows})
        assert r.status_code == 201
        d = api.get(f"/api/v1/income/{wid}/analytics").json()["data"]
        assert d["conservative_income"] == "1000.00" and d["total_net_income"] == "7000.00"
