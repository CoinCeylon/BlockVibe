
import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    Uuid,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base
from app.models.identity import TimestampMixin


class AIExtraction(TimestampMixin, Base):
    __tablename__ = "ai_extractions"

    __table_args__ = (
        CheckConstraint(
            "extraction_status IN "
            "('queued', 'processing', 'extracted', "
            "'needs_review', 'failed')",
            name="ck_ai_extractions_status",
        ),
        CheckConstraint(
            "review_status IN ('pending', 'reviewed')",
            name="ck_ai_extractions_review_status",
        ),
        CheckConstraint(
            "processing_time_ms IS NULL "
            "OR processing_time_ms >= 0",
            name="ck_ai_extractions_processing_time",
        ),
        CheckConstraint(
            "raw_result IS NULL OR "
            "jsonb_typeof(raw_result) = 'object'",
            name="ck_ai_extractions_raw_result",
        ),
        CheckConstraint(
            "extraction_status NOT IN "
            "('extracted', 'needs_review') "
            "OR raw_result IS NOT NULL",
            name="ck_ai_extractions_completed_result",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )

    document_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey(
            "quotation_documents.id",
            ondelete="RESTRICT",
        ),
        nullable=False,
        index=True,
    )

    schema_version: Mapped[str] = mapped_column(
        String(10),
        default="1.0",
        server_default="1.0",
        nullable=False,
    )

    extraction_status: Mapped[str] = mapped_column(
        String(20),
        default="queued",
        server_default="queued",
        nullable=False,
        index=True,
    )

    raw_result: Mapped[dict[str, Any] | None] = mapped_column(
        JSONB(none_as_null=True),
        nullable=True,
    )

    extraction_model: Mapped[str | None] = mapped_column(
        String(150),
        nullable=True,
    )

    processing_time_ms: Mapped[int | None] = mapped_column(
        Integer,
        nullable=True,
    )

    error_code: Mapped[str | None] = mapped_column(
        String(100),
        nullable=True,
    )

    error_message: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    review_status: Mapped[str] = mapped_column(
        String(20),
        default="pending",
        server_default="pending",
        nullable=False,
    )

    reviewed_by: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("profiles.id", ondelete="SET NULL"),
        nullable=True,
    )

    reviewed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    completed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
