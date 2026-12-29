"""Repayments a worker reports, with their receipts and review history.

These tables are deliberately separate from `transactions`. Nothing in app/engine reads them, so a reported repayment, whatever
its status, never changes income, obligations, affordability or any other result.
"""

from datetime import date, datetime
from decimal import Decimal
from enum import StrEnum

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, LargeBinary, String, func, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base
from app.models.tables import Money, _enum, _id

MAX_EVIDENCE_BYTES = 5 * 1024 * 1024


class RepaymentStatus(StrEnum):
    PENDING = "pending_review"
    VERIFIED = "verified"
    REJECTED = "rejected"


class PaymentMethod(StrEnum):
    UPI = "upi"
    BANK_TRANSFER = "bank_transfer"
    CASH = "cash"


class VerificationBasis(StrEnum):
    """What a reviewer checked. All are independent of the worker: the uploaded receipt is not on this list on purpose."""

    LENDER_ACCOUNT = "lender_account_statement"
    PROVIDER = "payment_provider_confirmation"
    RECIPIENT = "recipient_confirmation"


class RepaymentAction(StrEnum):
    SUBMITTED = "submitted"
    EDITED = "edited"
    VERIFIED = "verified"
    REJECTED = "rejected"


class RepaymentSubmission(Base):
    __tablename__ = "repayment_submissions"
    __table_args__ = (
        CheckConstraint("amount > 0", name="amount_positive"),
        CheckConstraint("details_confirmed", name="confirmed_by_worker"),
        CheckConstraint("version > 0", name="version_positive"),
        # A status can never be stored without the review that explains it.
        CheckConstraint(
            "CASE status"
            " WHEN 'pending_review' THEN num_nonnulls(reviewer_name, reviewed_at, verification_basis,"
            " verification_reference, rejection_reason) = 0"
            " WHEN 'verified' THEN num_nulls(reviewer_name, reviewed_at, verification_basis, verification_reference) = 0"
            " AND rejection_reason IS NULL"
            " ELSE num_nulls(reviewer_name, reviewed_at, rejection_reason) = 0"
            " AND num_nonnulls(verification_basis, verification_reference) = 0 END",
            name="review_matches_status",
        ),
        # A worker may use a reference once. A rejected submission does not block a corrected one.
        Index(
            "uq_repayment_submissions_reference_in_use",
            "worker_id",
            "upi_reference",
            unique=True,
            postgresql_where=text("status <> 'rejected'"),
        ),
        Index("ix_repayment_submissions_status_submitted_at", "status", "submitted_at"),
    )
    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=_id)
    worker_id: Mapped[str] = mapped_column(ForeignKey("workers.id", ondelete="CASCADE"), index=True)
    amount: Mapped[Decimal] = mapped_column(Money)
    payment_date: Mapped[date]
    method: Mapped[PaymentMethod] = mapped_column(_enum(PaymentMethod, "payment_method"))
    upi_reference: Mapped[str | None] = mapped_column(String(35), index=True)
    recipient_name: Mapped[str | None] = mapped_column(String(120))
    notes: Mapped[str | None] = mapped_column(String(500))
    extracted: Mapped[dict | None] = mapped_column(JSONB(none_as_null=True))  # as read from the image on the worker's device
    details_confirmed: Mapped[bool]
    status: Mapped[RepaymentStatus] = mapped_column(_enum(RepaymentStatus, "repayment_status"), default=RepaymentStatus.PENDING)
    version: Mapped[int] = mapped_column(default=1)  # so that nobody reviews or edits something they have not seen
    submitted_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    reviewer_name: Mapped[str | None] = mapped_column(String(120))  # typed by the reviewer; the demo cannot check who it is
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    verification_basis: Mapped[VerificationBasis | None] = mapped_column(_enum(VerificationBasis, "verification_basis"))
    verification_reference: Mapped[str | None] = mapped_column(String(120))
    rejection_reason: Mapped[str | None] = mapped_column(String(500))

    events: Mapped[list["RepaymentEvent"]] = relationship(
        cascade="all, delete-orphan", passive_deletes=True, order_by="RepaymentEvent.id"
    )


class RepaymentEvidence(Base):
    """The receipt image, kept in the database because the host's own disk is erased on every restart."""

    __tablename__ = "repayment_evidence"
    __table_args__ = (
        CheckConstraint(f"size_bytes BETWEEN 1 AND {MAX_EVIDENCE_BYTES}", name="size_in_range"),
        CheckConstraint("size_bytes = octet_length(content)", name="size_matches"),
        CheckConstraint("media_type IN ('image/jpeg', 'image/png', 'image/webp')", name="media_type_allowed"),
    )
    submission_id: Mapped[str] = mapped_column(ForeignKey("repayment_submissions.id", ondelete="CASCADE"), primary_key=True)
    content: Mapped[bytes] = mapped_column(LargeBinary)
    media_type: Mapped[str] = mapped_column(String(20))
    size_bytes: Mapped[int]
    sha256: Mapped[str] = mapped_column(String(64), index=True)


class RepaymentEvent(Base):
    """Audit trail. Rows are only ever added; they go only together with a pending submission its worker deletes."""

    __tablename__ = "repayment_events"
    id: Mapped[int] = mapped_column(primary_key=True)
    submission_id: Mapped[str] = mapped_column(ForeignKey("repayment_submissions.id", ondelete="CASCADE"), index=True)
    action: Mapped[RepaymentAction] = mapped_column(_enum(RepaymentAction, "repayment_action"))
    from_status: Mapped[RepaymentStatus | None] = mapped_column(_enum(RepaymentStatus, "from_status"))
    to_status: Mapped[RepaymentStatus] = mapped_column(_enum(RepaymentStatus, "to_status"))
    actor_role: Mapped[str] = mapped_column(String(20))
    actor_name: Mapped[str] = mapped_column(String(120))
    details: Mapped[dict] = mapped_column(JSONB, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.clock_timestamp())
