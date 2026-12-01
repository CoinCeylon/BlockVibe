
import uuid
from datetime import datetime

from sqlalchemy import (
    BigInteger,
    CheckConstraint,
    DateTime,
    ForeignKey,
    String,
    Text,
    Uuid,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base
from app.models.identity import TimestampMixin


MAX_SAFE_INTEGER = 9007199254740991


class Contract(TimestampMixin, Base):
    __tablename__ = "contracts"

    __table_args__ = (
        CheckConstraint(
            "status IN "
            "('awarded', 'in_delivery', "
            "'delivery_accepted', 'completed', "
            "'cancelled', 'disputed')",
            name="ck_contracts_status",
        ),
        CheckConstraint(
            f"contract_value_minor BETWEEN 1 AND {MAX_SAFE_INTEGER}",
            name="ck_contracts_value",
        ),
        CheckConstraint(
            "currency = 'LKR'",
            name="ck_contracts_currency",
        ),
        CheckConstraint(
            "authorization_mode IN ('DEMO', 'VERIFIED')",
            name="ck_contracts_authorization_mode",
        ),
        CheckConstraint(
            "delivery_due_at > awarded_at",
            name="ck_contracts_delivery_deadline",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )

    tender_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("tenders.id", ondelete="RESTRICT"),
        unique=True,
        nullable=False,
    )

    evaluation_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("evaluations.id", ondelete="RESTRICT"),
        unique=True,
        nullable=False,
    )

    quotation_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("quotations.id", ondelete="RESTRICT"),
        unique=True,
        nullable=False,
    )

    buyer_organization_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("organizations.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )

    supplier_organization_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("organizations.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )

    awarded_by: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("profiles.id", ondelete="SET NULL"),
        nullable=True,
    )

    reference: Mapped[str] = mapped_column(
        String(50),
        unique=True,
        nullable=False,
    )

    contract_value_minor: Mapped[int] = mapped_column(
        BigInteger,
        nullable=False,
    )

    currency: Mapped[str] = mapped_column(
        String(3),
        default="LKR",
        server_default="LKR",
        nullable=False,
    )

    terms: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    authorization_mode: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
    )

    awarded_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    delivery_due_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
    )

    status: Mapped[str] = mapped_column(
        String(25),
        default="awarded",
        server_default="awarded",
        nullable=False,
        index=True,
    )
