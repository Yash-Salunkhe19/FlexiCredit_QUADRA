"""Repayments reported by workers: storage, uploads, access, review, and complete separation from the financial results."""

import io
import json
import threading
from datetime import datetime, timedelta

import pytest
from alembic import command
from alembic.config import Config
from PIL import Image
from sqlalchemy import func, select, text
from sqlalchemy.exc import IntegrityError

from app.models import MonthlySummary, Obligation, Transaction
from app.models.repayments import RepaymentEvent, RepaymentEvidence, RepaymentSubmission
from app.services import evidence as evidence_service
from app.services import repayments as service
from tests.conftest import LENDER, as_worker

URL = "/api/v1/repayments"
TODAY = datetime.now(service.INDIA).date()
DETAILS = {"amount": "3800.00", "payment_date": str(TODAY), "method": "upi", "details_confirmed": True}


def picture(kind="PNG", size=(60, 90), color="white", **kw) -> bytes:
    out = io.BytesIO()
    Image.new("RGB", size, color).save(out, kind, **kw)
    return out.getvalue()


@pytest.fixture
def send(api, new_worker):
    """Submit for a fresh worker unless one is given."""

    def go(worker=None, image=None, verb="post", url=URL, **changes):
        who = worker or new_worker()
        files = {"receipt": ("photo.png", image, "image/png")} if image is not None else None
        r = getattr(api, verb)(url, data={"details": json.dumps(DETAILS | changes)}, files=files, headers=as_worker(who))
        r.worker = who
        return r

    return go


@pytest.fixture
def pending(send):
    r = send(image=picture())
    assert r.status_code == 201, r.text
    return r.json()["data"]


def verify_body(row, **kw):
    return {
        "version": row["version"],
        "reviewer_name": "Asha",
        "basis": "lender_account_statement",
        "basis_reference": "Statement 12 Dec, line 4",
        "independently_checked": True,
    } | kw


def refused(r, status, code):
    assert (r.status_code, r.json()["error"]["code"]) == (status, code), r.text
    assert r.json()["data"] is None


# --- Migration and database rules ---


def test_the_migration_matches_the_models_and_keeps_existing_data(database, seeded):
    config = Config("alembic.ini")
    command.check(config)  # fails if a model and its table differ
    tables = ("workers", "transactions", "assessments", "obligations", "monthly_summaries")

    def fingerprint():
        with database.connect() as c:
            return [c.scalar(text(f"SELECT md5(string_agg(t::text, '|' ORDER BY t::text)) FROM {t} t")) for t in tables]

    before = fingerprint()
    try:
        command.downgrade(config, "0001")
        assert fingerprint() == before
    finally:
        command.upgrade(config, "head")
    assert fingerprint() == before
    command.check(config)


@pytest.mark.parametrize(
    "bad",
    [
        {"amount": 0},
        {"details_confirmed": False},
        {"status": "approved"},
        {"status": "verified"},
        {"status": "verified", "reviewer_name": "A", "reviewed_at": "2026-12-01"},
        {"status": "rejected", "reviewer_name": "A", "reviewed_at": "2026-12-01"},
        {"reviewer_name": "A"},
        {"worker_id": "missing"},
    ],
)
def test_the_database_itself_refuses_impossible_rows(db, bad):
    row = {"id": "x", "worker_id": "ravi", "amount": 1, "payment_date": "2026-12-01", "method": "upi", "details_confirmed": True}
    row |= {"status": "pending_review", "version": 1} | bad
    with pytest.raises(IntegrityError):
        db.execute(text(f"INSERT INTO repayment_submissions ({','.join(row)}) VALUES ({','.join(':' + k for k in row)})"), row)


# --- Submission ---


def test_a_submission_starts_unverified_with_its_history(send, api):
    seen = {"amount": "₹3,800", "app": "Demo Pay"}
    r = send(image=picture(), upi_reference=" 4123 5678-9012 ", recipient_name="Asha Finance", notes="  ", extracted=seen)
    assert r.status_code == 201
    d = r.json()["data"]
    assert (d["status"], d["amount"], d["payment_date"], d["version"]) == ("pending_review", "3800.00", str(TODAY), 1)
    assert (d["upi_reference"], d["notes"], d["recipient_name"]) == ("412356789012", None, "Asha Finance")
    assert d["extracted"]["amount"] == "₹3,800" and d["extracted"]["upi_reference"] is None
    assert d["evidence"]["media_type"] == "image/png"
    assert [d[k] for k in ("reviewer_name", "reviewer_identity", "reviewed_at", "verification_basis", "possible_duplicates")] == [
        None
    ] * 5
    assert [(e["action"], e["from_status"], e["to_status"], e["actor_role"]) for e in d["history"]] == [
        ("submitted", None, "pending_review", "worker")
    ]


@pytest.mark.parametrize("method", ["upi", "bank_transfer", "cash"])
def test_neither_an_image_nor_ocr_is_needed(send, method):
    r = send(method=method)
    assert r.status_code == 201
    d = r.json()["data"]
    assert (d["method"], d["evidence"], d["extracted"], d["status"]) == (method, None, None, "pending_review")


@pytest.mark.parametrize(
    ("change", "field"),
    [
        ({"amount": "0"}, "amount"),
        ({"amount": "-5"}, "amount"),
        ({"amount": "1.999"}, "amount"),
        ({"amount": "NaN"}, "amount"),
        ({"amount": "1000000.01"}, "amount"),
        ({"amount": None}, "amount"),
        ({"payment_date": "31/12/2026"}, "payment_date"),
        ({"payment_date": str(TODAY + timedelta(days=1))}, "payment_date"),
        ({"payment_date": str(TODAY - timedelta(days=5 * 365 + 1))}, "payment_date"),
        ({"method": "cheque"}, "method"),
        ({"upi_reference": "12345"}, "upi_reference"),
        ({"upi_reference": "<script>alert"}, "upi_reference"),
        ({"recipient_name": "a\x00b"}, "recipient_name"),
        ({"notes": "x" * 501}, "notes"),
        ({"extracted": {"amount": "1", "status": "verified"}}, "extracted.status"),
        ({"details_confirmed": False}, "details_confirmed"),
        # A worker cannot decide the outcome, whatever they send.
        ({"status": "verified"}, "status"),
        ({"reviewer_name": "Asha"}, "reviewer_name"),
        ({"worker_id": "meena"}, "worker_id"),
    ],
)
def test_bad_details_are_refused_and_named(send, db, change, field):
    r = send("ravi", **change)
    refused(r, 422, "unprocessable")
    assert field in [d["field"] for d in r.json()["error"]["details"]]
    assert db.scalar(select(func.count()).select_from(RepaymentSubmission).where(RepaymentSubmission.worker_id == "ravi")) == 0


def test_broken_or_missing_details(api):
    refused(api.post(URL, data={"details": "{no"}, headers=as_worker("ravi")), 422, "unprocessable")
    refused(api.post(URL, data={"other": "1"}, headers=as_worker("ravi")), 422, "validation_error")


# --- The receipt ---


@pytest.mark.parametrize(
    ("kind", "media_type"), [("JPEG", "image/jpeg"), ("MPO", "image/jpeg"), ("PNG", "image/png"), ("WEBP", "image/webp")]
)
def test_accepted_images_come_back_unchanged(send, api, kind, media_type):
    content = picture(kind)
    r = send(image=content)  # always sent as "photo.png", so the type comes from the content
    assert r.status_code == 201, r.text
    d = r.json()["data"]
    got = api.get(f"{URL}/{d['id']}/evidence", headers=as_worker(r.worker))
    assert (got.status_code, got.content, got.headers["Content-Type"]) == (200, content, media_type)
    assert got.headers["Cache-Control"] == "private, no-store"
    assert got.headers["X-Content-Type-Options"] == "nosniff"
    assert "sandbox" in got.headers["Content-Security-Policy"]


def moving() -> bytes:
    out = io.BytesIO()
    frames = [Image.new("RGB", (20, 20), c) for c in ("red", "blue")]
    frames[0].save(out, "WEBP", save_all=True, append_images=frames[1:], duration=100)
    return out.getvalue()


@pytest.mark.parametrize(
    "content",
    [
        b"",
        b"not an image",
        b"%PDF-1.7 something",
        b"<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>",
        b"\x89PNG\r\n\x1a\n" + b"0" * 200,
        picture("GIF"),
        picture("BMP"),
        picture("JPEG", (400, 400))[:-300],
        picture("PNG", (400, 400))[:-60],
        moving(),
    ],
    ids=["empty", "text", "pdf", "svg", "fake png", "gif", "bmp", "cut jpeg", "cut png", "moving"],
)
def test_anything_else_is_refused(send, content):
    refused(send(image=content), 422, "invalid_evidence")


def test_size_limits(send, api, new_worker, monkeypatch):
    limit = evidence_service.MAX_EVIDENCE_BYTES
    exact = picture() + b"\0" * (limit - len(picture()))
    assert send(image=exact).status_code == 201
    refused(send(image=exact + b"\0"), 413, "evidence_too_large")
    refused(send(image=b"\0" * (limit + 100_000)), 413, "evidence_too_large")  # refused before it is read

    def endless():
        yield b"--x\r\n"

    r = api.post(URL, content=endless(), headers=as_worker(new_worker()) | {"Content-Type": "multipart/form-data; boundary=x"})
    refused(r, 411, "length_required")
    monkeypatch.setattr(evidence_service, "MAX_PIXELS", 60 * 90 - 1)
    refused(send(image=picture()), 422, "invalid_evidence")


def test_space_is_limited(send, new_worker, monkeypatch):
    monkeypatch.setattr(service, "MAX_IMAGES_PER_WORKER", 1)
    monkeypatch.setattr(service, "MAX_PER_WORKER", 3)
    who = new_worker()
    first = send(who, image=picture()).json()["data"]
    refused(send(who, image=picture()), 409, "limit_reached")
    # Replacing the only image is not one more.
    assert send(who, image=picture("JPEG"), verb="put", url=f"{URL}/{first['id']}", version=1).status_code == 200
    assert [send(who).status_code for _ in range(3)] == [201, 201, 409]
    monkeypatch.setattr(service, "MAX_IMAGE_BYTES_TOTAL", 1)
    refused(send(image=picture()), 409, "limit_reached")
    assert send().status_code == 201  # still possible without an image


# --- Who may do what ---


def test_another_worker_cannot_see_or_touch_it(api, pending):
    other = as_worker("meena")
    url = f"{URL}/{pending['id']}"
    data = {"details": json.dumps(DETAILS | {"version": 1})}
    for r in (
        api.get(url, headers=other),
        api.get(f"{url}/evidence", headers=other),
        api.put(url, data=data, headers=other),
        api.delete(f"{url}?version=1", headers=other),
        api.get(f"{URL}/missing", headers=other),
    ):
        refused(r, 404, "not_found")
        assert r.json()["error"]["message"] == "The repayment was not found."
    refused(api.get(f"{URL}?worker_id={pending['worker_id']}", headers=other), 403, "forbidden")
    assert api.get(URL, headers=other).json()["data"]["items"] == []


def test_a_worker_cannot_review_even_their_own(api, pending, db):
    me = as_worker(pending["worker_id"])
    for action, body in (
        ("verify", verify_body(pending)),
        ("reject", {"version": 1, "reviewer_name": "Me", "reason": "Because"}),
    ):
        refused(api.post(f"{URL}/{pending['id']}/{action}", json=body, headers=me), 403, "forbidden")
    assert api.get(f"{URL}/{pending['id']}").json()["data"]["status"] == "pending_review"


def test_a_lender_cannot_submit_or_change(api, pending):
    data = {"details": json.dumps(DETAILS | {"version": 1})}
    refused(api.post(URL, data={"details": json.dumps(DETAILS)}), 403, "forbidden")
    refused(api.put(f"{URL}/{pending['id']}", data=data), 403, "forbidden")
    refused(api.delete(f"{URL}/{pending['id']}?version=1"), 403, "forbidden")


def test_no_role_gets_nothing(client, pending):
    client.headers.pop("X-Demo-Role")
    for path in ("", f"/{pending['id']}", f"/{pending['id']}/evidence"):
        refused(client.get(URL + path), 401, "unauthorized")


def test_missing_receipt(api, send):
    d = send().json()["data"]
    refused(api.get(f"{URL}/{d['id']}/evidence"), 404, "not_found")


# --- Changing a pending submission ---


def test_a_pending_submission_can_be_corrected(send, api, pending):
    url, who = f"{URL}/{pending['id']}", pending["worker_id"]
    d = send(who, verb="put", url=url, amount="4000", version=1).json()["data"]
    assert (d["amount"], d["version"], d["status"]) == ("4000.00", 2, "pending_review")
    assert d["evidence"] is not None  # kept unless replaced or removed
    assert d["history"][-1]["details"] == {"changed": ["amount"]}
    refused(send(who, verb="put", url=url, amount="1", version=1), 409, "changed_meanwhile")
    d = send(who, picture("WEBP"), verb="put", url=url, amount="4000", version=2).json()["data"]
    assert d["evidence"]["media_type"] == "image/webp" and d["history"][-1]["details"] == {"changed": ["receipt"]}
    d = send(who, verb="put", url=url, amount="4000", version=3, remove_evidence=True).json()["data"]
    assert d["evidence"] is None and len(d["history"]) == 4


def test_a_pending_submission_can_be_deleted_with_everything_in_it(api, pending, db):
    me, url = as_worker(pending["worker_id"]), f"{URL}/{pending['id']}"
    refused(api.delete(f"{url}?version=9", headers=me), 409, "changed_meanwhile")
    assert api.delete(f"{url}?version=1", headers=me).status_code == 200
    refused(api.get(url, headers=me), 404, "not_found")
    for m in (RepaymentEvidence, RepaymentEvent):
        assert db.scalar(select(func.count()).select_from(m).where(m.submission_id == pending["id"])) == 0


# --- Review ---


def test_verification_records_the_independent_evidence(api, pending, db):
    url = f"{URL}/{pending['id']}"
    r = api.post(f"{url}/verify", json=verify_body(pending))
    assert r.status_code == 200, r.text
    d = r.json()["data"]
    assert (d["status"], d["verification_basis"]) == ("verified", "lender_account_statement")
    assert (d["reviewer_name"], d["reviewer_identity"]) == ("Asha", "self_declared")
    assert d["reviewed_at"] and d["rejection_reason"] is None
    last = d["history"][-1]
    assert (last["action"], last["from_status"], last["to_status"], last["actor_role"]) == (
        "verified", "pending_review", "verified", "lender",
    )  # fmt: skip
    assert last["details"] == {"basis": "lender_account_statement", "basis_reference": "Statement 12 Dec, line 4"}
    assert api.get(url, headers=as_worker(pending["worker_id"])).json()["data"]["status"] == "verified"


@pytest.mark.parametrize(
    "change",
    [
        {"basis": "screenshot"},
        {"basis": None},
        {"basis_reference": " "},
        {"independently_checked": False},
        {"reviewer_name": ""},
        {"version": None},
    ],
)
def test_a_screenshot_alone_cannot_verify(api, pending, change):
    refused(api.post(f"{URL}/{pending['id']}/verify", json=verify_body(pending, **change)), 422, "validation_error")
    assert api.get(f"{URL}/{pending['id']}").json()["data"]["status"] == "pending_review"


def test_rejection_needs_a_reason(api, pending):
    url = f"{URL}/{pending['id']}/reject"
    body = {"version": 1, "reviewer_name": "Asha"}
    for reason in ({}, {"reason": "    "}, {"reason": "no"}):
        refused(api.post(url, json=body | reason), 422, "validation_error")
    d = api.post(url, json=body | {"reason": "Amount does not match"}).json()["data"]
    assert (d["status"], d["rejection_reason"], d["verification_basis"]) == ("rejected", "Amount does not match", None)
    assert d["history"][-1]["details"] == {"reason": "Amount does not match"}


@pytest.mark.parametrize("first", ["verify", "reject"])
def test_a_reviewed_submission_is_final(api, send, pending, first):
    url = f"{URL}/{pending['id']}"
    reject = {"version": 1, "reviewer_name": "Asha", "reason": "Not received"}
    done = api.post(f"{url}/{first}", json=verify_body(pending) if first == "verify" else reject).json()["data"]
    v = done["version"]
    refused(api.post(f"{url}/verify", json=verify_body(done)), 409, "not_pending")
    refused(api.post(f"{url}/reject", json=reject | {"version": v}), 409, "not_pending")
    refused(send(pending["worker_id"], verb="put", url=url, version=v), 409, "not_pending")
    refused(api.delete(f"{url}?version={v}", headers=as_worker(pending["worker_id"])), 409, "not_pending")
    assert api.get(url).json()["data"] == done


def test_a_reviewer_cannot_verify_details_that_changed(send, api, pending):
    assert send(pending["worker_id"], verb="put", url=f"{URL}/{pending['id']}", amount="9000", version=1).status_code == 200
    refused(api.post(f"{URL}/{pending['id']}/verify", json=verify_body(pending)), 409, "changed_meanwhile")


def test_only_one_of_two_simultaneous_reviews_counts(api, pending):
    url, codes = f"{URL}/{pending['id']}", []
    bodies = [("verify", verify_body(pending)), ("reject", {"version": 1, "reviewer_name": "Bo", "reason": "Not received"})] * 3
    threads = [
        threading.Thread(target=lambda a=a, b=b: codes.append(api.post(f"{url}/{a}", json=b).status_code)) for a, b in bodies
    ]
    [t.start() for t in threads]
    [t.join() for t in threads]
    assert sorted(codes) == [200] + [409] * 5
    assert len(api.get(url).json()["data"]["history"]) == 2


# --- Duplicates ---


def test_the_same_reference_cannot_be_used_twice(send, api, new_worker):
    who = new_worker()
    first = send(who, upi_reference="612356789012").json()["data"]
    refused(send(who, upi_reference="6123 5678 9012"), 409, "duplicate_reference")
    second = send(who, upi_reference="999999999999").json()["data"]
    again = send(who, verb="put", url=f"{URL}/{second['id']}", upi_reference="612356789012", version=1)
    refused(again, 409, "duplicate_reference")
    assert send(who, verb="put", url=f"{URL}/{first['id']}", upi_reference="612356789012", version=1).status_code == 200
    # After a rejection the worker may try again, and the reviewer is told.
    api.post(f"{URL}/{first['id']}/reject", json={"version": 2, "reviewer_name": "Asha", "reason": "Wrong amount"})
    retry = send(who, upi_reference="612356789012", amount="3900")
    assert retry.status_code == 201
    seen = api.get(f"{URL}/{retry.json()['data']['id']}").json()["data"]["possible_duplicates"]
    assert [(d["repayment_id"], d["reasons"], d["status"]) for d in seen] == [(first["id"], ["same_reference"], "rejected")]


def test_simultaneous_submissions_of_one_reference(send, new_worker):
    who, codes = new_worker(), []
    threads = [
        threading.Thread(target=lambda: codes.append(send(who, upi_reference="777777777777").status_code)) for _ in range(5)
    ]
    [t.start() for t in threads]
    [t.join() for t in threads]
    assert sorted(codes) == [201] + [409] * 4


def test_likely_duplicates_are_shown_to_the_lender_only(send, api, new_worker):
    a, b, image = new_worker(), new_worker(), picture(color="teal")
    one = send(a, image, upi_reference="555555555555").json()["data"]
    two = send(b, image, upi_reference="555555555555", amount="1").json()["data"]  # another worker: accepted, but flagged
    three = send(a).json()["data"]
    of = lambda d: {x["repayment_id"]: x["reasons"] for x in api.get(f"{URL}/{d['id']}").json()["data"]["possible_duplicates"]}  # noqa: E731
    assert of(two) == {one["id"]: ["same_reference", "same_image"]}
    assert of(three) == {one["id"]: ["same_amount_and_date"]}
    assert of(one) == {two["id"]: ["same_reference", "same_image"], three["id"]: ["same_amount_and_date"]}
    listed = api.get(f"{URL}?worker_id={b}").json()["data"]["items"][0]
    assert listed["possible_duplicates"][0]["worker_id"] == a
    for path in ("", f"/{two['id']}"):
        body = api.get(URL + path, headers=as_worker(b))
        assert a not in body.text and one["id"] not in body.text


# --- Lists ---


def test_the_queue_can_be_filtered(send, api, new_worker):
    who = new_worker()
    rows = [send(who, amount=str(n)).json()["data"] for n in (1, 2, 3)]
    api.post(f"{URL}/{rows[0]['id']}/verify", json=verify_body(rows[0]))
    get = lambda q: api.get(f"{URL}?worker_id={who}{q}").json()["data"]  # noqa: E731
    everything = get("")
    assert [i["amount"] for i in everything["items"]] == ["3.00", "2.00", "1.00"]
    assert (everything["total"], everything["counts"]) == (3, {"pending_review": 2, "verified": 1, "rejected": 0})
    assert get("&status=verified")["total"] == 1 and len(get("&status=pending_review&limit=1&offset=1")["items"]) == 1
    assert get("&status=rejected")["items"] == []
    assert api.get(URL).json()["data"]["total"] >= 3
    refused(api.get(f"{URL}?status=approved"), 422, "validation_error")
    refused(api.get(f"{URL}?worker_id=nobody"), 404, "not_found")
    assert api.get(URL, headers=as_worker(who)).json()["data"]["total"] == 3


# --- Nothing else may change ---


def test_no_status_changes_any_financial_result(send, api, db):
    calls = [
        ("get", "/api/v1/workers/ravi", None),
        ("get", "/api/v1/workers/ravi/financial-profile", None),
        ("get", "/api/v1/workers/ravi/transactions", None),
        ("get", "/api/v1/transactions/monthly-cash-flow?worker_id=ravi", None),
        ("get", "/api/v1/transactions/cleaning-summary?worker_id=ravi", None),
        ("get", "/api/v1/income/ravi/analytics", None),
        ("get", "/api/v1/affordability/ravi", None),
        ("get", "/api/v1/affordability/ravi/resilience", None),
        ("get", "/api/v1/stress-tests/ravi/comparison", None),
        ("get", "/api/v1/stress-tests/ravi/baseline-comparison", None),
        ("get", "/api/v1/alerts/ravi", None),
        ("post", "/api/v1/digital-twin/simulate", {"worker_id": "ravi", "income_decrease_pct": "20"}),
        ("post", "/api/v1/repayment/options", {"worker_id": "ravi"}),
        ("post", "/api/v1/fairness/check", {"worker_ids": ["ravi"]}),
    ]

    def results():
        out = []
        for verb, url, body in calls:
            r = api.get(url) if verb == "get" else api.post(url, json=body)
            assert r.status_code == 200, (url, r.text)
            out.append(r.json()["data"])
        models = (Transaction, Obligation, MonthlySummary)
        return out, [db.scalar(select(func.count()).select_from(m).where(m.worker_id == "ravi")) for m in models]

    before = results()
    rows = [
        send("ravi", picture(), amount=a, upi_reference=f"888888888{a.zfill(5)}").json()["data"]
        for a in ("3500", "38000", "9000")
    ]
    assert results() == before  # unverified
    api.post(f"{URL}/{rows[0]['id']}/verify", json=verify_body(rows[0]))
    api.post(f"{URL}/{rows[1]['id']}/reject", json={"version": 1, "reviewer_name": "Asha", "reason": "Not received"})
    assert {r["status"] for r in api.get(f"{URL}?worker_id=ravi").json()["data"]["items"]} == {
        "verified",
        "rejected",
        "pending_review",
    }
    assert results() == before  # verified and rejected


def test_the_engine_does_not_know_about_reported_repayments():
    import pathlib

    root = pathlib.Path(service.__file__).parent.parent
    allowed = {"repayments.py", "evidence.py", "__init__.py", "router.py", "limits.py"}
    names = ("RepaymentSubmission", "RepaymentEvidence", "repayment_submissions", "models.repayments", "services.repayments")
    users = [p for p in root.rglob("*.py") if any(n in p.read_text(encoding="utf8") for n in names)]
    assert users and {p.name for p in users} <= allowed


def test_a_database_failure_is_reported_without_details(api, monkeypatch):
    from sqlalchemy.exc import OperationalError

    def broken(*_, **__):
        raise OperationalError("SELECT secret", {}, Exception("host password"))

    monkeypatch.setattr(service, "listing", broken)
    r = api.get(URL, headers=LENDER)
    refused(r, 503, "database_unavailable")
    assert "secret" not in r.text and "password" not in r.text


def test_api_type_names_stay_unique(client):
    """Two types of one name would be renamed in the API description, which the frontend's types come from."""
    names = client.get("/api/v1/openapi.json").json()["components"]["schemas"]
    assert "RepaymentOut" in names and not [n for n in names if n.startswith("app__")]
