
import uuid
from datetime import date, datetime
from typing import Any

from sqlalchemy import (
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
    Uuid,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base
from app.models.identity import TimestampMixin


# ==================================================
# DELIVERY
# ==================================================

class Delivery(TimestampMixin, Base):
    __tablename__ = "deliveries"

    __table_args__ = (
        UniqueConstraint(
            "contract_id",
            "delivery_sequence",
            name="uq_deliveries_sequence",
        ),
        CheckConstraint(
            "delivery_sequence > 0",
            name="ck_deliveries_sequence",
        ),
        CheckConstraint(
            "status IN ('submitted', 'accepted', 'rejected')",
            name="ck_deliveries_status",
        ),
        CheckConstraint(
            "jsonb_typeof(delivered_items) = 'array'",
            name="ck_deliveries_items_type",
        ),
        CheckConstraint(
            "jsonb_array_length(delivered_items) > 0",
            name="ck_deliveries_items_count",
        ),
        CheckConstraint(
            "jsonb_typeof(evidence_documents) = 'array'",
            name="ck_deliveries_evidence",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )

    contract_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("contracts.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )

    submitted_by: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("profiles.id", ondelete="SET NULL"),
        nullable=True,
    )

    delivery_sequence: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
    )

    delivery_reference: Mapped[str] = mapped_column(
        String(100),
        unique=True,
        nullable=False,
    )

    delivery_date: Mapped[date] = mapped_column(
        Date,
        nullable=False,
    )

    delivered_items: Mapped[list[dict[str, Any]]] = mapped_column(
        JSONB,
        nullable=False,
    )

    evidence_documents: Mapped[list[dict[str, Any]]] = mapped_column(
        JSONB,
        default=list,
        server_default=text("'[]'::jsonb"),
        nullable=False,
    )

    notes: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    submitted_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    status: Mapped[str] = mapped_column(
        String(20),
        default="submitted",
        server_default="submitted",
        nullable=False,
        index=True,
    )


# ==================================================
# DELIVERY INSPECTION
# ==================================================

class DeliveryInspection(TimestampMixin, Base):
    __tablename__ = "delivery_inspections"

    __table_args__ = (
        CheckConstraint(
            "decision IN ('accepted', 'rejected')",
            name="ck_delivery_inspections_decision",
        ),
        CheckConstraint(
            "jsonb_typeof(inspection_results) = 'array'",
            name="ck_delivery_inspections_results",
        ),
        CheckConstraint(
            "jsonb_array_length(inspection_results) > 0",
            name="ck_delivery_inspections_count",
        ),
        CheckConstraint(
            "decision <> 'rejected' OR "
            "(notes IS NOT NULL AND "
            "length(trim(notes)) > 0)",
            name="ck_delivery_inspections_rejection_reason",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )

    delivery_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("deliveries.id", ondelete="RESTRICT"),
        unique=True,
        nullable=False,
    )

    inspected_by: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("profiles.id", ondelete="SET NULL"),
        nullable=True,
    )

    inspection_results: Mapped[list[dict[str, Any]]] = mapped_column(
        JSONB,
        nullable=False,
    )

    decision: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
    )

    notes: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    inspected_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )
