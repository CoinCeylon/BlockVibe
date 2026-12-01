
import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import (
    BigInteger,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
    Uuid,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base
from app.models.identity import TimestampMixin


# ==================================================
# TENDER
# ==================================================

class Tender(TimestampMixin, Base):
    __tablename__ = "tenders"

    __table_args__ = (
        CheckConstraint(
            "status IN "
            "('draft', 'published', 'closed', "
            "'evaluated', 'awarded', 'cancelled')",
            name="ck_tenders_status",
        ),
        CheckConstraint(
            "budget_minor > 0 AND "
            "budget_minor <= 9007199254740991",
            name="ck_tenders_budget",
        ),
        CheckConstraint(
            "currency = 'LKR'",
            name="ck_tenders_currency",
        ),
        CheckConstraint(
            "evaluation_method = 'lowest_price_eligible'",
            name="ck_tenders_evaluation_method",
        ),
        CheckConstraint(
            "max_delivery_days IS NULL "
            "OR max_delivery_days > 0",
            name="ck_tenders_delivery_days",
        ),
        CheckConstraint(
            "rule_commitment IS NULL OR "
            "rule_commitment ~ '^[0-9a-f]{64}$'",
            name="ck_tenders_rule_commitment",
        ),
        CheckConstraint(
            "frozen_bid_set IS NULL OR "
            "frozen_bid_set ~ '^[0-9a-f]{64}$'",
            name="ck_tenders_frozen_bid_set",
        ),
        CheckConstraint(
            "published_at IS NULL OR "
            "published_at < submission_deadline",
            name="ck_tenders_publication_deadline",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )

    buyer_organization_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("organizations.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )

    created_by: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("profiles.id", ondelete="SET NULL"),
        nullable=True,
    )

    reference: Mapped[str] = mapped_column(
        String(50),
        unique=True,
        nullable=False,
    )

    title: Mapped[str] = mapped_column(
        String(250),
        nullable=False,
    )

    description: Mapped[str] = mapped_column(
        Text,
        nullable=False,
    )

    category: Mapped[str] = mapped_column(
        String(100),
        nullable=False,
    )

    budget_minor: Mapped[int] = mapped_column(
        BigInteger,
        nullable=False,
    )

    currency: Mapped[str] = mapped_column(
        String(3),
        default="LKR",
        server_default="LKR",
        nullable=False,
    )

    submission_deadline: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        index=True,
    )

    max_delivery_days: Mapped[int | None] = mapped_column(
        Integer,
        nullable=True,
    )

    evaluation_method: Mapped[str] = mapped_column(
        String(50),
        default="lowest_price_eligible",
        server_default="lowest_price_eligible",
        nullable=False,
    )

    status: Mapped[str] = mapped_column(
        String(20),
        default="draft",
        server_default="draft",
        nullable=False,
        index=True,
    )

    rule_version: Mapped[int] = mapped_column(
        Integer,
        default=1,
        server_default="1",
        nullable=False,
    )

    rule_commitment: Mapped[str | None] = mapped_column(
        String(64),
        nullable=True,
    )

    frozen_bid_set: Mapped[str | None] = mapped_column(
        String(64),
        nullable=True,
    )

    published_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    closed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )


# ==================================================
# TENDER ITEM
# ==================================================

class TenderItem(TimestampMixin, Base):
    __tablename__ = "tender_items"

    __table_args__ = (
        UniqueConstraint(
            "tender_id",
            "position",
            name="uq_tender_items_position",
        ),
        CheckConstraint(
            "quantity > 0",
            name="ck_tender_items_quantity",
        ),
        CheckConstraint(
            "position > 0",
            name="ck_tender_items_position",
        ),
        CheckConstraint(
            "min_warranty_months >= 0",
            name="ck_tender_items_warranty",
        ),
        CheckConstraint(
            "jsonb_typeof(required_specifications) = 'object'",
            name="ck_tender_items_specifications",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )

    tender_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("tenders.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )

    position: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
    )

    product_name: Mapped[str] = mapped_column(
        String(200),
        nullable=False,
    )

    description: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    quantity: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
    )

    unit: Mapped[str] = mapped_column(
        String(30),
        default="unit",
        server_default="unit",
        nullable=False,
    )

    required_specifications: Mapped[dict[str, Any]] = mapped_column(
        JSONB,
        default=dict,
        server_default=text("'{}'::jsonb"),
        nullable=False,
    )

    min_warranty_months: Mapped[int] = mapped_column(
        Integer,
        default=0,
        server_default="0",
        nullable=False,
    )


# ==================================================
# TENDER ELIGIBILITY CRITERION
# ==================================================

class TenderCriterion(TimestampMixin, Base):
    __tablename__ = "tender_criteria"

    __table_args__ = (
        UniqueConstraint(
            "tender_id",
            "position",
            name="uq_tender_criteria_position",
        ),
        CheckConstraint(
            "position > 0",
            name="ck_tender_criteria_position",
        ),
        CheckConstraint(
            "criterion_type IN "
            "('supplier_credential', "
            "'supplier_registration')",
            name="ck_tender_criteria_type",
        ),
        CheckConstraint(
            "jsonb_typeof(parameters) = 'object'",
            name="ck_tender_criteria_parameters",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )

    tender_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("tenders.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )

    position: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
    )

    criterion_type: Mapped[str] = mapped_column(
        String(50),
        nullable=False,
    )

    name: Mapped[str] = mapped_column(
        String(200),
        nullable=False,
    )

    description: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    parameters: Mapped[dict[str, Any]] = mapped_column(
        JSONB,
        default=dict,
        server_default=text("'{}'::jsonb"),
        nullable=False,
    )
