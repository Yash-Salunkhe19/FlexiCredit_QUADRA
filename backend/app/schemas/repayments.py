from datetime import date, datetime
from decimal import Decimal
from typing import Annotated, Literal

from pydantic import AfterValidator, BeforeValidator, Field

from app.models.repayments import PaymentMethod, RepaymentAction, RepaymentStatus, VerificationBasis
from app.schemas.common import ApiModel, Positive, StrictInput

MAX_AMOUNT = Decimal("1000000.00")


def _printable(value: str) -> str:
    if any(ord(c) < 32 and c not in "\n\r\t" or ord(c) == 127 for c in value):
        raise ValueError("The text contains characters that cannot be stored.")
    return value


def _blank_is_none(value: object) -> object:
    return None if isinstance(value, str) and not value.strip() else value


def _reference(value: object) -> object:
    """Apps show references with spaces or dashes. Without them, the same payment is always recognised."""
    if not isinstance(value, str):
        return value
    return "".join(c for c in value if not c.isspace() and c != "-").upper() or None


def _optional(limit: int):
    """Text that may be left out. Spaces alone count as left out."""
    return Annotated[Annotated[str, Field(max_length=limit), AfterValidator(_printable)] | None, BeforeValidator(_blank_is_none)]


Name = Annotated[str, Field(min_length=2, max_length=120), AfterValidator(_printable)]
Version = Annotated[int, Field(ge=1)]


class Extracted(StrictInput):
    """What the worker's device read from the image. Kept for the reviewer to compare; never trusted as a fact."""

    amount: _optional(40) = None
    payment_date: _optional(40) = None
    upi_reference: _optional(60) = None
    recipient_name: _optional(120) = None
    app: _optional(40) = None


class RepaymentInput(StrictInput):
    amount: Annotated[Positive, Field(le=MAX_AMOUNT)]
    payment_date: date
    method: PaymentMethod
    upi_reference: Annotated[
        Annotated[str, Field(min_length=6, max_length=35, pattern=r"^[A-Z0-9]+$")] | None, BeforeValidator(_reference)
    ] = None
    recipient_name: _optional(120) = None
    notes: _optional(500) = None
    extracted: Extracted | None = None
    details_confirmed: Literal[True]


class RepaymentUpdate(RepaymentInput):
    version: Version
    remove_evidence: bool = False


class VerifyRequest(StrictInput):
    """There is no option for "the screenshot": a receipt from the worker cannot confirm itself."""

    version: Version
    reviewer_name: Name
    basis: VerificationBasis
    basis_reference: Annotated[str, Field(min_length=3, max_length=120), AfterValidator(_printable)]
    independently_checked: Literal[True]


class RejectRequest(StrictInput):
    version: Version
    reviewer_name: Name
    reason: Annotated[str, Field(min_length=5, max_length=500), AfterValidator(_printable)]


class EvidenceOut(ApiModel):
    media_type: str
    size_bytes: int


class PossibleDuplicate(ApiModel):
    repayment_id: str
    worker_id: str
    status: RepaymentStatus
    reasons: list[Literal["same_reference", "same_image", "same_amount_and_date"]]


class ReportedRepaymentOut(ApiModel):
    """A repayment the worker reports. It is not a bank record and is not used in any calculation."""

    id: str
    worker_id: str
    worker_name: str
    amount: Decimal
    payment_date: date
    method: PaymentMethod
    upi_reference: str | None
    recipient_name: str | None
    notes: str | None
    extracted: Extracted | None
    status: RepaymentStatus
    version: int
    submitted_at: datetime
    updated_at: datetime
    evidence: EvidenceOut | None
    reviewer_name: str | None
    reviewer_identity: Literal["self_declared"] | None
    reviewed_at: datetime | None
    verification_basis: VerificationBasis | None
    verification_reference: str | None
    rejection_reason: str | None
    possible_duplicates: list[PossibleDuplicate] | None  # for the lender only


class RepaymentEventOut(ApiModel):
    action: RepaymentAction
    from_status: RepaymentStatus | None
    to_status: RepaymentStatus
    actor_role: str
    actor_name: str
    details: dict[str, str | list[str]]
    created_at: datetime


class RepaymentDetail(ReportedRepaymentOut):
    history: list[RepaymentEventOut]


class RepaymentList(ApiModel):
    items: list[ReportedRepaymentOut]
    total: int
    counts: dict[RepaymentStatus, int]  # for the same worker filter, whatever status is shown
