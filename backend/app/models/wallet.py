
import uuid
from datetime import datetime

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    String,
    UniqueConstraint,
    Uuid,
    true,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base
from app.models.identity import TimestampMixin


class WalletAddress(TimestampMixin, Base):
    __tablename__ = "wallet_addresses"

    __table_args__ = (
        UniqueConstraint(
            "network",
            "wallet_address",
            name="uq_wallet_network_address",
        ),
        CheckConstraint(
            "network IN ('preprod')",
            name="ck_wallet_addresses_network",
        ),
        CheckConstraint(
            "verification_status IN "
            "('pending', 'verified', 'revoked')",
            name="ck_wallet_addresses_status",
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

    wallet_address: Mapped[str] = mapped_column(
        String(255),
        nullable=False,
    )

    wallet_label: Mapped[str | None] = mapped_column(
        String(100),
        nullable=True,
    )

    network: Mapped[str] = mapped_column(
        String(20),
        default="preprod",
        server_default="preprod",
        nullable=False,
    )

    verification_status: Mapped[str] = mapped_column(
        String(20),
        default="pending",
        server_default="pending",
        nullable=False,
    )

    verified_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    is_active: Mapped[bool] = mapped_column(
        Boolean,
        default=True,
        server_default=true(),
        nullable=False,
    )
