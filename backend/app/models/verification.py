
import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    String,
    Text,
    Uuid,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base
from app.models.identity import TimestampMixin


class VerificationProof(TimestampMixin, Base):
    __tablename__ = "verification_proofs"

    __table_args__ = (
        CheckConstraint(
            "status IN "
            "('pending', 'generated', 'verified', 'failed')",
            name="ck_verification_proofs_status",
        ),
        CheckConstraint(
            "rule_commitment ~ '^[0-9a-f]{64}$'",
            name="ck_verification_proofs_rule_hash",
        ),
        CheckConstraint(
            "frozen_bid_set ~ '^[0-9a-f]{64}$'",
            name="ck_verification_proofs_frozen_hash",
        ),
        CheckConstraint(
            "public_inputs IS NULL OR "
            "jsonb_typeof(public_inputs) = 'object'",
            name="ck_verification_proofs_inputs",
        ),
        CheckConstraint(
            "status <> 'verified' OR ("
            "proof_ref IS NOT NULL AND "
            "verified_at IS NOT NULL AND "
            "public_inputs IS NOT NULL)",
            name="ck_verification_proofs_verified_fields",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )

    evaluation_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("evaluations.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )

    proof_type: Mapped[str] = mapped_column(
        String(50),
        default="winner_selection",
        server_default="winner_selection",
        nullable=False,
    )

    rule_commitment: Mapped[str] = mapped_column(
        String(64),
        nullable=False,
    )

    frozen_bid_set: Mapped[str] = mapped_column(
        String(64),
        nullable=False,
    )

    proof_ref: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    public_inputs: Mapped[dict[str, Any] | None] = (
        mapped_column(
            JSONB(none_as_null=True),
            nullable=True,
        )
    )

    circuit_version: Mapped[str | None] = mapped_column(
        String(100),
        nullable=True,
    )

    network: Mapped[str | None] = mapped_column(
        String(50),
        nullable=True,
    )

    midnight_tx_id: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    status: Mapped[str] = mapped_column(
        String(20),
        default="pending",
        server_default="pending",
        nullable=False,
        index=True,
    )

    generated_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    verified_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    error_code: Mapped[str | None] = mapped_column(
        String(100),
        nullable=True,
    )
