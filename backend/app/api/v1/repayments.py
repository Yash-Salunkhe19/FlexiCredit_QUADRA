"""Repayments reported by workers, and their review. Separate from bank-style records and from every calculation."""

from typing import Annotated

from fastapi import APIRouter, Depends, File, Form, Query, UploadFile
from fastapi.responses import Response
from pydantic import ValidationError

from app.api.deps import Db, DemoUser, Lender, User, load_worker
from app.core.errors import ForbiddenError, NotFoundError, UnprocessableError
from app.core.responses import ApiResponse, ok
from app.models.repayments import MAX_EVIDENCE_BYTES, RepaymentEvidence, RepaymentStatus, RepaymentSubmission
from app.schemas.common import StrictInput
from app.schemas.repayments import (
    RejectRequest,
    RepaymentDetail,
    RepaymentInput,
    RepaymentList,
    RepaymentUpdate,
    VerifyRequest,
    Version,
)
from app.services import repayments as service
from app.services.evidence import Checked, check_image

router = APIRouter(prefix="/repayments", tags=["repayments"])


def worker_only(user: User) -> DemoUser:
    if user.role != "worker":
        raise ForbiddenError("Only the worker can submit or change a reported repayment.")
    return user


def _load(repayment_id: str, db: Db, user: User) -> RepaymentSubmission:
    row = db.get(RepaymentSubmission, repayment_id)
    # Same answer for "missing" and "someone else's", so ids cannot be probed.
    if row is None or (user.role == "worker" and row.worker_id != user.worker_id):
        raise NotFoundError("The repayment was not found.")
    return row


OwnWorker = Annotated[DemoUser, Depends(worker_only)]
Loaded = Annotated[RepaymentSubmission, Depends(_load)]
Details = Annotated[str, Form(max_length=8000, description="The fields as JSON")]
Receipt = Annotated[UploadFile | None, File(description="JPG, PNG or WEBP, at most 5 MB")]


def _parse[T: StrictInput](model: type[T], details: str) -> T:
    try:
        return model.model_validate_json(details)
    except ValidationError as exc:
        problems = [
            {"field": ".".join(map(str, e["loc"])), "message": e["msg"], "type": e["type"]}
            for e in exc.errors(include_input=False)
        ]
        raise UnprocessableError("Some details are missing or not valid.", problems) from exc


def _image(receipt: UploadFile | None) -> Checked | None:
    return check_image(receipt.file.read(MAX_EVIDENCE_BYTES + 1)) if receipt else None


@router.post("", status_code=201)
def submit(db: Db, user: OwnWorker, details: Details, receipt: Receipt = None) -> ApiResponse[RepaymentDetail]:
    """Report a repayment. It always starts as pending_review; `details` is a RepaymentInput as JSON."""
    worker = load_worker(db, user, user.worker_id or "")
    row = service.submit(db, worker, _parse(RepaymentInput, details), _image(receipt))
    return ok(service.detail(db, row.id, user.role))


@router.get("")
def list_repayments(
    db: Db,
    user: User,
    worker_id: Annotated[str | None, Query(max_length=64)] = None,
    status: RepaymentStatus | None = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> ApiResponse[RepaymentList]:
    """A worker always gets only their own. A lender gets everyone's unless a worker is chosen."""
    chosen = worker_id or user.worker_id
    if chosen:
        load_worker(db, user, chosen)
    items, total, counts = service.listing(db, user.role, chosen, status, limit, offset)
    return ok(RepaymentList(items=items, total=total, counts=counts))


@router.get("/{repayment_id}")
def get_repayment(row: Loaded, db: Db, user: User) -> ApiResponse[RepaymentDetail]:
    """One repayment with its full history."""
    return ok(service.detail(db, row.id, user.role))


@router.get("/{repayment_id}/evidence", response_class=Response, responses={200: {"content": {"image/*": {}}}})
def get_evidence(row: Loaded, db: Db) -> Response:
    evidence = db.get(RepaymentEvidence, row.id)
    if evidence is None:
        raise NotFoundError("This repayment has no receipt image.")
    return Response(
        evidence.content,
        media_type=evidence.media_type,
        headers={
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
            "Content-Security-Policy": "default-src 'none'; sandbox",
            "Content-Disposition": "inline",
        },
    )


@router.put("/{repayment_id}")
def edit(row: Loaded, db: Db, user: OwnWorker, details: Details, receipt: Receipt = None) -> ApiResponse[RepaymentDetail]:
    """Correct a repayment that is still pending. `details` is a RepaymentUpdate as JSON."""
    worker = load_worker(db, user, row.worker_id)
    service.edit(db, worker, row.id, _parse(RepaymentUpdate, details), _image(receipt))
    return ok(service.detail(db, row.id, user.role))


@router.delete("/{repayment_id}")
def delete(row: Loaded, db: Db, _: OwnWorker, version: Annotated[Version, Query()]) -> ApiResponse[None]:
    """Withdraw a repayment that is still pending, together with its receipt."""
    service.remove(db, row.id, version)
    return ok(None)


@router.post("/{repayment_id}/verify")
def verify(row: Loaded, data: VerifyRequest, db: Db, user: Lender) -> ApiResponse[RepaymentDetail]:
    """Record that the payment was confirmed with evidence that does not come from the worker."""
    service.verify(db, row.id, data)
    return ok(service.detail(db, row.id, user.role))


@router.post("/{repayment_id}/reject")
def reject(row: Loaded, data: RejectRequest, db: Db, user: Lender) -> ApiResponse[RepaymentDetail]:
    service.reject(db, row.id, data)
    return ok(service.detail(db, row.id, user.role))
