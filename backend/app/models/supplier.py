
import uuid
from datetime import date, datetime

from sqlalchemy import (
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    String,
    Text,
    Uuid,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base
from app.models.identity import TimestampMixin


class SupplierCredential(TimestampMixin, Base):
    __tablename__ = "supplier_credentials"

    __table_args__ = (
        CheckConstraint(
            "verification_status IN "
            "('pending', 'verified', 'rejected', 'revoked')",
            name="ck_supplier_credentials_status",
        ),
        CheckConstraint(
            "expires_on IS NULL OR issued_on IS NULL "
            "OR expires_on >= issued_on",
            name="ck_supplier_credentials_dates",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )

    organization_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("organizations.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )

    credential_type: Mapped[str] = mapped_column(
        String(100),
        nullable=False,
    )

    credential_name: Mapped[str] = mapped_column(
        String(200),
        nullable=False,
    )

    credential_reference: Mapped[str | None] = mapped_column(
        String(150),
        nullable=True,
    )

    issuing_authority: Mapped[str | None] = mapped_column(
        String(200),
        nullable=True,
    )

    issued_on: Mapped[date | None] = mapped_column(
        Date,
        nullable=True,
    )

    expires_on: Mapped[date | None] = mapped_column(
        Date,
        nullable=True,
    )

    document_path: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    verification_status: Mapped[str] = mapped_column(
        String(20),
        default="pending",
        server_default="pending",
        nullable=False,
    )

    reviewed_by: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("profiles.id", ondelete="SET NULL"),
        nullable=True,
    )

    reviewed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    review_notes: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )
