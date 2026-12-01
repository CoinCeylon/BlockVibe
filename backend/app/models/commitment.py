
import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    String,
    Uuid,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class BidCommitment(Base):
    __tablename__ = "bid_commitments"

    __table_args__ = (
        CheckConstraint(
            "commitment_hash ~ '^[0-9a-f]{64}$'",
            name="ck_bid_commitments_hash",
        ),
        CheckConstraint(
            "private_salt ~ '^[0-9a-f]{64}$'",
            name="ck_bid_commitments_salt",
        ),
        CheckConstraint(
            "jsonb_typeof(payload) = 'object'",
            name="ck_bid_commitments_payload",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )

    quotation_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("quotations.id", ondelete="RESTRICT"),
        nullable=False,
        unique=True,
    )

    commitment_hash: Mapped[str] = mapped_column(
        String(64),
        nullable=False,
        unique=True,
    )

    private_salt: Mapped[str] = mapped_column(
        String(64),
        nullable=False,
    )

    payload: Mapped[dict[str, Any]] = mapped_column(
        JSONB,
        nullable=False,
    )

    encoding_version: Mapped[str] = mapped_column(
        String(50),
        nullable=False,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )
