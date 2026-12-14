
import uuid
from datetime import date, datetime
from typing import Any

from sqlalchemy import (
    BigInteger,
    CheckConstraint,
    Date,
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


MAX_SAFE_INTEGER = 9007199254740991


# ==================================================
# QUOTATION
# ==================================================

class Quotation(TimestampMixin, Base):
    __tablename__ = "quotations"

    __table_args__ = (
        UniqueConstraint(
            "tender_id",
            "supplier_organization_id",
            name="uq_quotations_tender_supplier",
        ),
        UniqueConstraint(
            "tender_id",
            "submission_sequence",
            name="uq_quotations_submission_sequence",
        ),
        CheckConstraint(
            "status IN ('draft', 'accepted', 'cancelled')",
            name="ck_quotations_status",
        ),
        CheckConstraint(
            "currency = 'LKR'",
            name="ck_quotations_currency",
        ),
        CheckConstraint(
            "delivery_days IS NULL OR delivery_days > 0",
            name="ck_quotations_delivery_days",
        ),
        CheckConstraint(
            "valid_until IS NULL OR quotation_date IS NULL "
            "OR valid_until >= quotation_date",
            name="ck_quotations_validity",
        ),
        CheckConstraint(
            "submission_sequence IS NULL "
            "OR submission_sequence > 0",
            name="ck_quotations_sequence",
        ),
        *(
            CheckConstraint(
                f"{field} IS NULL OR "
                f"{field} BETWEEN 0 AND {MAX_SAFE_INTEGER}",
                name=f"ck_quotations_{field}",
            )
            for field in (
                "subtotal_minor",
                "tax_minor",
                "discount_minor",
                "total_price_minor",
            )
        ),
        CheckConstraint(
            "total_price_minor = "
            "subtotal_minor + tax_minor - discount_minor",
            name="ck_quotations_total",
        ),
        CheckConstraint(
            "status <> 'accepted' OR ("
            "supplier_name IS NOT NULL AND "
            "quotation_reference IS NOT NULL AND "
            "quotation_date IS NOT NULL AND "
            "subtotal_minor IS NOT NULL AND "
            "tax_minor IS NOT NULL AND "
            "discount_minor IS NOT NULL AND "
            "total_price_minor IS NOT NULL AND "
            "total_price_minor > 0 AND "
            "submitted_at IS NOT NULL AND "
            "submission_sequence IS NOT NULL)",
            name="ck_quotations_accepted_fields",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )

    tender_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("tenders.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )

    supplier_organization_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("organizations.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )

    created_by: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("profiles.id", ondelete="SET NULL"),
        nullable=True,
    )

    confirmed_by: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("profiles.id", ondelete="SET NULL"),
        nullable=True,
    )

    schema_version: Mapped[str] = mapped_column(
        String(10),
        default="1.0",
        server_default="1.0",
        nullable=False,
    )

    supplier_name: Mapped[str | None] = mapped_column(
        String(200),
        nullable=True,
    )

    quotation_reference: Mapped[str | None] = mapped_column(
        String(100),
        nullable=True,
    )

    quotation_date: Mapped[date | None] = mapped_column(
        Date,
        nullable=True,
    )

    currency: Mapped[str] = mapped_column(
        String(3),
        default="LKR",
        server_default="LKR",
        nullable=False,
    )

    subtotal_minor: Mapped[int | None] = mapped_column(
        BigInteger,
        nullable=True,
    )

    tax_minor: Mapped[int | None] = mapped_column(
        BigInteger,
        nullable=True,
    )

    discount_minor: Mapped[int | None] = mapped_column(
        BigInteger,
        nullable=True,
    )

    total_price_minor: Mapped[int | None] = mapped_column(
        BigInteger,
        nullable=True,
    )

    delivery_days: Mapped[int | None] = mapped_column(
        Integer,
        nullable=True,
    )

    valid_until: Mapped[date | None] = mapped_column(
        Date,
        nullable=True,
    )

    payment_terms: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    status: Mapped[str] = mapped_column(
        String(20),
        default="draft",
        server_default="draft",
        nullable=False,
        index=True,
    )

    submission_sequence: Mapped[int | None] = mapped_column(
        BigInteger,
        nullable=True,
    )

    submitted_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )


# ==================================================
# QUOTATION ITEM
# ==================================================

class QuotationItem(TimestampMixin, Base):
    __tablename__ = "quotation_items"

    __table_args__ = (
        UniqueConstraint(
            "quotation_id",
            "position",
            name="uq_quotation_items_position",
        ),
        CheckConstraint(
            "position > 0",
            name="ck_quotation_items_position",
        ),
        CheckConstraint(
            "quantity IS NULL OR quantity > 0",
            name="ck_quotation_items_quantity",
        ),
        CheckConstraint(
            f"unit_price_minor IS NULL OR "
            f"unit_price_minor BETWEEN 0 AND {MAX_SAFE_INTEGER}",
            name="ck_quotation_items_unit_price",
        ),
        CheckConstraint(
            f"line_total_minor IS NULL OR "
            f"line_total_minor BETWEEN 0 AND {MAX_SAFE_INTEGER}",
            name="ck_quotation_items_total",
        ),
        CheckConstraint(
            "line_total_minor = "
            "quantity::numeric * unit_price_minor::numeric",
            name="ck_quotation_items_calculated_total",
        ),
        CheckConstraint(
            "warranty_months IS NULL OR warranty_months >= 0",
            name="ck_quotation_items_warranty",
        ),
        CheckConstraint(
            "jsonb_typeof(specifications) = 'object'",
            name="ck_quotation_items_specifications",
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
        index=True,
    )

    tender_item_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("tender_items.id", ondelete="RESTRICT"),
        nullable=True,
    )

    position: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
    )

    description: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    quantity: Mapped[int | None] = mapped_column(
        Integer,
        nullable=True,
    )

    unit_price_minor: Mapped[int | None] = mapped_column(
        BigInteger,
        nullable=True,
    )

    line_total_minor: Mapped[int | None] = mapped_column(
        BigInteger,
        nullable=True,
    )

    specifications: Mapped[dict[str, Any]] = mapped_column(
        JSONB,
        default=dict,
        server_default=text("'{}'::jsonb"),
        nullable=False,
    )

    brand: Mapped[str | None] = mapped_column(
        String(100),
        nullable=True,
    )

    model: Mapped[str | None] = mapped_column(
        String(150),
        nullable=True,
    )

    warranty_months: Mapped[int | None] = mapped_column(
        Integer,
        nullable=True,
    )


# ==================================================
# QUOTATION DOCUMENT
# ==================================================

class QuotationDocument(TimestampMixin, Base):
    __tablename__ = "quotation_documents"

    __table_args__ = (
        UniqueConstraint(
            "storage_bucket",
            "storage_path",
            name="uq_quotation_documents_storage",
        ),
        CheckConstraint(
            "file_size_bytes > 0",
            name="ck_quotation_documents_size",
        ),
        CheckConstraint(
            "document_hash ~ '^[0-9a-f]{64}$'",
            name="ck_quotation_documents_hash",
        ),
        CheckConstraint(
            "content_type = 'application/pdf'",
            name="ck_quotation_documents_content_type",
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
        index=True,
    )

    uploaded_by: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("profiles.id", ondelete="SET NULL"),
        nullable=True,
    )

    original_filename: Mapped[str] = mapped_column(
        String(255),
        nullable=False,
    )

    storage_bucket: Mapped[str] = mapped_column(
        String(100),
        default="quotation-documents",
        server_default="quotation-documents",
        nullable=False,
    )

    storage_path: Mapped[str] = mapped_column(
        Text,
        nullable=False,
    )

    content_type: Mapped[str] = mapped_column(
        String(100),
        default="application/pdf",
        server_default="application/pdf",
        nullable=False,
    )

    file_size_bytes: Mapped[int] = mapped_column(
        BigInteger,
        nullable=False,
    )

    document_hash: Mapped[str] = mapped_column(
        String(64),
        nullable=False,
    )
