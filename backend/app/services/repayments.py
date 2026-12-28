"""Reported repayments: submission, correction while pending, and review. Never touches financial records or results."""

from collections.abc import Sequence
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import Row, and_, func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, aliased

from app.core.errors import ConflictError, NotFoundError, UnprocessableError
from app.models import Worker
from app.models.repayments import (
    RepaymentAction,
    RepaymentEvent,
    RepaymentEvidence,
    RepaymentStatus,
    RepaymentSubmission,
)
from app.schemas.repayments import (
    EvidenceOut,
    PossibleDuplicate,
    RejectRequest,
    RepaymentDetail,
    RepaymentEventOut,
    RepaymentInput,
    RepaymentUpdate,
    ReportedRepaymentOut,
    VerifyRequest,
)
from app.services.evidence import Checked

INDIA = ZoneInfo("Asia/Kolkata")
OLDEST_PAYMENT = timedelta(days=5 * 365)
# The free database holds 1 GB in all. These limits keep receipts from ever filling it.
MAX_PER_WORKER = 100
MAX_IMAGES_PER_WORKER = 25
MAX_IMAGE_BYTES_TOTAL = 300 * 1024 * 1024

FIELDS = ("amount", "payment_date", "method", "upi_reference", "recipient_name", "notes")
S, E = RepaymentSubmission, RepaymentEvidence


class DuplicateReferenceError(ConflictError):
    code = "duplicate_reference"


class NotPendingError(ConflictError):
    code = "not_pending"


class ChangedError(ConflictError):
    code = "changed_meanwhile"


class LimitError(ConflictError):
    code = "limit_reached"


def _check_date(day: date) -> None:
    today = datetime.now(INDIA).date()
    if day > today:
        raise UnprocessableError("The payment date is in the future.", [{"field": "payment_date"}])
    if day < today - OLDEST_PAYMENT:
        raise UnprocessableError("The payment date is more than five years ago.", [{"field": "payment_date"}])


def _check_reference(db: Session, worker_id: str, reference: str | None, own_id: str | None = None) -> None:
    if reference and db.scalar(
        select(S.id).where(
            S.worker_id == worker_id, S.upi_reference == reference, S.status != RepaymentStatus.REJECTED, S.id != (own_id or "")
        )
    ):
        raise DuplicateReferenceError("You have already submitted a payment with this reference.", [{"field": "upi_reference"}])


def _check_room(db: Session, worker_id: str, image: Checked | None, own_id: str | None = None) -> None:
    if own_id is None and (db.scalar(select(func.count()).where(S.worker_id == worker_id)) or 0) >= MAX_PER_WORKER:
        raise LimitError("This demo keeps at most 100 repayments for each worker.")
    if image is None:
        return
    others = select(func.count()).select_from(E).join(S).where(S.worker_id == worker_id, S.id != (own_id or ""))
    if (db.scalar(others) or 0) >= MAX_IMAGES_PER_WORKER:
        raise LimitError("This demo keeps at most 25 receipts for each worker. Submit without an image.")
    if (db.scalar(select(func.coalesce(func.sum(E.size_bytes), 0))) or 0) + len(image.content) > MAX_IMAGE_BYTES_TOTAL:
        raise LimitError("The demo's space for receipts is full. Submit without an image.")


def _evidence(submission_id: str, image: Checked) -> RepaymentEvidence:
    return RepaymentEvidence(
        submission_id=submission_id,
        content=image.content,
        media_type=image.media_type,
        size_bytes=len(image.content),
        sha256=image.sha256,
    )


def _save(db: Session) -> None:
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        if "reference_in_use" in str(exc.orig):
            raise DuplicateReferenceError(
                "You have already submitted a payment with this reference.", [{"field": "upi_reference"}]
            ) from exc
        raise


def _lock(db: Session, submission_id: str, version: int) -> RepaymentSubmission:
    """The submission, held until the change is saved, if it is still pending and exactly as the caller saw it."""
    row = db.scalar(select(S).where(S.id == submission_id).with_for_update().execution_options(populate_existing=True))
    if row is None:
        raise NotFoundError("The repayment was not found.")
    if row.status != RepaymentStatus.PENDING:
        raise NotPendingError("This repayment has already been reviewed, so it can no longer be changed.")
    if row.version != version:
        raise ChangedError("This repayment was changed in the meantime. Look at the current details first.")
    return row


def submit(db: Session, worker: Worker, data: RepaymentInput, image: Checked | None) -> RepaymentSubmission:
    _check_date(data.payment_date)
    db.execute(
        select(Worker.id).where(Worker.id == worker.id).with_for_update()
    )  # two submissions cannot both take the last place
    _check_reference(db, worker.id, data.upi_reference)
    _check_room(db, worker.id, image)
    row = RepaymentSubmission(worker_id=worker.id, status=RepaymentStatus.PENDING, **data.model_dump())
    row.events.append(
        RepaymentEvent(
            action=RepaymentAction.SUBMITTED,
            to_status=RepaymentStatus.PENDING,
            actor_role="worker",
            actor_name=worker.name,
            details={"receipt": "attached" if image else "none"},
        )
    )
    db.add(row)
    try:
        db.flush()
    except IntegrityError as exc:
        db.rollback()
        raise DuplicateReferenceError(
            "You have already submitted a payment with this reference.", [{"field": "upi_reference"}]
        ) from exc
    if image:
        db.add(_evidence(row.id, image))
    _save(db)
    return row


def edit(db: Session, worker: Worker, submission_id: str, data: RepaymentUpdate, image: Checked | None) -> RepaymentSubmission:
    _check_date(data.payment_date)
    db.execute(select(Worker.id).where(Worker.id == worker.id).with_for_update())
    row = _lock(db, submission_id, data.version)
    _check_reference(db, worker.id, data.upi_reference, row.id)
    _check_room(db, worker.id, image, row.id)
    changed = [f for f in FIELDS if getattr(row, f) != getattr(data, f)]
    for name, value in data.model_dump(include={*FIELDS, "extracted"}).items():
        setattr(row, name, value)
    if image or data.remove_evidence:
        old = db.get(E, row.id)
        if old or image:
            changed.append("receipt")
        if old:
            db.delete(old)
            db.flush()
        if image:
            db.add(_evidence(row.id, image))
    row.version += 1
    row.updated_at = datetime.now(INDIA)
    row.events.append(
        RepaymentEvent(
            action=RepaymentAction.EDITED,
            from_status=RepaymentStatus.PENDING,
            to_status=RepaymentStatus.PENDING,
            actor_role="worker",
            actor_name=worker.name,
            details={"changed": changed},
        )
    )
    _save(db)
    return row


def remove(db: Session, submission_id: str, version: int) -> None:
    db.delete(_lock(db, submission_id, version))
    db.commit()


def _review(db: Session, row: RepaymentSubmission, action: RepaymentAction, reviewer: str, details: dict[str, str]) -> None:
    row.reviewer_name = reviewer
    row.reviewed_at = datetime.now(INDIA)
    row.version += 1
    row.events.append(
        RepaymentEvent(
            action=action,
            from_status=RepaymentStatus.PENDING,
            to_status=row.status,
            actor_role="lender",
            actor_name=reviewer,
            details=details,
        )
    )
    db.commit()


def verify(db: Session, submission_id: str, data: VerifyRequest) -> RepaymentSubmission:
    row = _lock(db, submission_id, data.version)
    row.status = RepaymentStatus.VERIFIED
    row.verification_basis, row.verification_reference = data.basis, data.basis_reference
    _review(db, row, RepaymentAction.VERIFIED, data.reviewer_name, {"basis": data.basis, "basis_reference": data.basis_reference})
    return row


def reject(db: Session, submission_id: str, data: RejectRequest) -> RepaymentSubmission:
    row = _lock(db, submission_id, data.version)
    row.status = RepaymentStatus.REJECTED
    row.rejection_reason = data.reason
    _review(db, row, RepaymentAction.REJECTED, data.reviewer_name, {"reason": data.reason})
    return row


def _duplicates(db: Session, ids: list[str]) -> dict[str, list[PossibleDuplicate]]:
    """Other submissions that look like the same payment. Hints for a person to check, not a verdict."""
    a, b, ea, eb = S, aliased(S), E, aliased(E)
    same_reference = a.upi_reference == b.upi_reference
    same_image = ea.sha256 == eb.sha256
    same_payment = and_(a.worker_id == b.worker_id, a.amount == b.amount, a.payment_date == b.payment_date)
    rows = db.execute(
        select(a.id, b.id, b.worker_id, b.status, same_reference, same_image, same_payment)
        .join(b, a.id != b.id)
        .outerjoin(ea, ea.submission_id == a.id)
        .outerjoin(eb, eb.submission_id == b.id)
        .where(a.id.in_(ids), or_(same_reference, same_image, same_payment))
        .order_by(b.submitted_at)
    )
    found: dict[str, list[PossibleDuplicate]] = {i: [] for i in ids}
    names = ("same_reference", "same_image", "same_amount_and_date")
    for own, other, worker_id, status, *matches in rows:
        reasons = [n for n, match in zip(names, matches, strict=True) if match]
        found[own].append(PossibleDuplicate(repayment_id=other, worker_id=worker_id, status=status, reasons=reasons))
    return found


def _with_context():
    return select(S, Worker.name, E.media_type, E.size_bytes).join(Worker, Worker.id == S.worker_id).outerjoin(E)


def _out(rows: Sequence[Row], db: Session, role: str) -> list[ReportedRepaymentOut]:
    duplicates = _duplicates(db, [r[0].id for r in rows]) if role == "lender" and rows else {}
    columns = [f for f in ReportedRepaymentOut.model_fields if f in S.__table__.columns]
    return [
        ReportedRepaymentOut(
            **{f: getattr(row, f) for f in columns},
            worker_name=name,
            evidence=EvidenceOut(media_type=media_type, size_bytes=size) if size else None,
            reviewer_identity="self_declared" if row.reviewer_name else None,
            possible_duplicates=duplicates.get(row.id),
        )
        for row, name, media_type, size in rows
    ]


def detail(db: Session, submission_id: str, role: str) -> RepaymentDetail:
    # Read back what was stored, so a reply right after a change looks like every later one.
    query = _with_context().where(S.id == submission_id).execution_options(populate_existing=True)
    rows = db.execute(query).all()
    history = [RepaymentEventOut.model_validate(e) for e in rows[0][0].events]
    return RepaymentDetail(**_out(rows, db, role)[0].model_dump(), history=history)


def listing(
    db: Session, role: str, worker_id: str | None, status: RepaymentStatus | None, limit: int, offset: int
) -> tuple[list[ReportedRepaymentOut], int, dict[RepaymentStatus, int]]:
    mine = [S.worker_id == worker_id] if worker_id else []
    found = dict(db.execute(select(S.status, func.count()).where(*mine).group_by(S.status)).all())
    counts = {s: found.get(s, 0) for s in RepaymentStatus}
    query = _with_context().where(*mine, *([S.status == status] if status else []))
    rows = db.execute(query.order_by(S.submitted_at.desc(), S.id).limit(limit).offset(offset)).all()
    return _out(rows, db, role), counts[status] if status else sum(counts.values()), counts
