"""reported repayments, their receipts and review history

Only adds three tables. No existing table, row or permission is changed.

Revision ID: 0002
Revises: 0001
"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None

STATUSES = ("pending_review", "verified", "rejected")


def _choice(name: str, *values: str) -> sa.Enum:
    return sa.Enum(*values, name=name, native_enum=False, create_constraint=True, length=40)


def upgrade() -> None:
    op.create_table(
        "repayment_submissions",
        sa.Column("id", sa.String(64), nullable=False),
        sa.Column("worker_id", sa.String(64), nullable=False),
        sa.Column("amount", sa.Numeric(14, 2), nullable=False),
        sa.Column("payment_date", sa.Date(), nullable=False),
        sa.Column("method", _choice("payment_method", "upi", "bank_transfer", "cash"), nullable=False),
        sa.Column("upi_reference", sa.String(35), nullable=True),
        sa.Column("recipient_name", sa.String(120), nullable=True),
        sa.Column("notes", sa.String(500), nullable=True),
        sa.Column("extracted", postgresql.JSONB(), nullable=True),
        sa.Column("details_confirmed", sa.Boolean(), nullable=False),
        sa.Column("status", _choice("repayment_status", *STATUSES), nullable=False),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("submitted_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("reviewer_name", sa.String(120), nullable=True),
        sa.Column("reviewed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "verification_basis",
            _choice("verification_basis", "lender_account_statement", "payment_provider_confirmation", "recipient_confirmation"),
            nullable=True,
        ),
        sa.Column("verification_reference", sa.String(120), nullable=True),
        sa.Column("rejection_reason", sa.String(500), nullable=True),
        sa.CheckConstraint("amount > 0", name=op.f("ck_repayment_submissions_amount_positive")),
        sa.CheckConstraint("details_confirmed", name=op.f("ck_repayment_submissions_confirmed_by_worker")),
        sa.CheckConstraint("version > 0", name=op.f("ck_repayment_submissions_version_positive")),
        sa.CheckConstraint(
            "CASE status"
            " WHEN 'pending_review' THEN num_nonnulls(reviewer_name, reviewed_at, verification_basis,"
            " verification_reference, rejection_reason) = 0"
            " WHEN 'verified' THEN num_nulls(reviewer_name, reviewed_at, verification_basis, verification_reference) = 0"
            " AND rejection_reason IS NULL"
            " ELSE num_nulls(reviewer_name, reviewed_at, rejection_reason) = 0"
            " AND num_nonnulls(verification_basis, verification_reference) = 0 END",
            name=op.f("ck_repayment_submissions_review_matches_status"),
        ),
        sa.ForeignKeyConstraint(
            ["worker_id"], ["workers.id"], name=op.f("fk_repayment_submissions_worker_id"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_repayment_submissions")),
    )
    op.create_index(op.f("ix_repayment_submissions_worker_id"), "repayment_submissions", ["worker_id"])
    op.create_index(op.f("ix_repayment_submissions_upi_reference"), "repayment_submissions", ["upi_reference"])
    op.create_index("ix_repayment_submissions_status_submitted_at", "repayment_submissions", ["status", "submitted_at"])
    op.create_index(
        "uq_repayment_submissions_reference_in_use",
        "repayment_submissions",
        ["worker_id", "upi_reference"],
        unique=True,
        postgresql_where=sa.text("status <> 'rejected'"),
    )
    op.create_table(
        "repayment_evidence",
        sa.Column("submission_id", sa.String(64), nullable=False),
        sa.Column("content", sa.LargeBinary(), nullable=False),
        sa.Column("media_type", sa.String(20), nullable=False),
        sa.Column("size_bytes", sa.Integer(), nullable=False),
        sa.Column("sha256", sa.String(64), nullable=False),
        sa.CheckConstraint("size_bytes BETWEEN 1 AND 5242880", name=op.f("ck_repayment_evidence_size_in_range")),
        sa.CheckConstraint("size_bytes = octet_length(content)", name=op.f("ck_repayment_evidence_size_matches")),
        sa.CheckConstraint(
            "media_type IN ('image/jpeg', 'image/png', 'image/webp')", name=op.f("ck_repayment_evidence_media_type_allowed")
        ),
        sa.ForeignKeyConstraint(
            ["submission_id"], ["repayment_submissions.id"], name=op.f("fk_repayment_evidence_submission_id"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("submission_id", name=op.f("pk_repayment_evidence")),
    )
    op.create_index(op.f("ix_repayment_evidence_sha256"), "repayment_evidence", ["sha256"])
    op.create_table(
        "repayment_events",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("submission_id", sa.String(64), nullable=False),
        sa.Column("action", _choice("repayment_action", "submitted", "edited", "verified", "rejected"), nullable=False),
        sa.Column("from_status", _choice("from_status", *STATUSES), nullable=True),
        sa.Column("to_status", _choice("to_status", *STATUSES), nullable=False),
        sa.Column("actor_role", sa.String(20), nullable=False),
        sa.Column("actor_name", sa.String(120), nullable=False),
        sa.Column("details", postgresql.JSONB(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("clock_timestamp()"), nullable=False),
        sa.ForeignKeyConstraint(
            ["submission_id"], ["repayment_submissions.id"], name=op.f("fk_repayment_events_submission_id"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_repayment_events")),
    )
    op.create_index(op.f("ix_repayment_events_submission_id"), "repayment_events", ["submission_id"])
    # DEPLOYMENT_GUIDE.md gives the hosted API a restricted role, which has no rights on new tables until it is given them.
    # It may add to the history but never change it.
    op.execute(
        """
        DO $$ BEGIN
            IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'flexicredit_app') THEN
                GRANT SELECT, INSERT, UPDATE, DELETE ON repayment_submissions, repayment_evidence TO flexicredit_app;
                GRANT SELECT, INSERT ON repayment_events TO flexicredit_app;
                GRANT USAGE, SELECT ON SEQUENCE repayment_events_id_seq TO flexicredit_app;
            END IF;
        END $$
        """
    )


def downgrade() -> None:
    """Deletes every reported repayment and receipt. Do not use it to roll back a deployment: see DEPLOYMENT_GUIDE.md."""
    op.drop_table("repayment_events")
    op.drop_table("repayment_evidence")
    op.drop_table("repayment_submissions")
