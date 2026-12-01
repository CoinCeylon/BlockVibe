
import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import (
    BigInteger,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    Uuid,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base
from app.models.identity import TimestampMixin


# ==================================================
# CARDANO COMMITMENT ANCHOR
# ==================================================

class BlockchainAnchor(TimestampMixin, Base):
    __tablename__ = "blockchain_anchors"

    __table_args__ = (
        CheckConstraint(
            "kind IN ('rule', 'bid', 'frozen')",
            name="ck_blockchain_anchors_kind",
        ),
        CheckConstraint(
            "network = 'preprod'",
            name="ck_blockchain_anchors_network",
        ),
        CheckConstraint(
            "status IN ('pending', 'confirmed', 'failed')",
            name="ck_blockchain_anchors_status",
        ),
        CheckConstraint(
            "commitment ~ '^[0-9a-f]{64}$'",
            name="ck_blockchain_anchors_commitment",
        ),
        CheckConstraint(
            "cardano_tx_id IS NULL OR "
            "cardano_tx_id ~ '^[0-9a-f]{64}$'",
            name="ck_blockchain_anchors_tx",
        ),
        CheckConstraint(
            "(kind = 'bid' AND quotation_id IS NOT NULL) "
            "OR (kind <> 'bid' AND quotation_id IS NULL)",
            name="ck_blockchain_anchors_quotation",
        ),
        CheckConstraint(
            "private_salt IS NULL OR "
            "private_salt ~ '^[0-9a-f]{64}$'",
            name="ck_blockchain_anchors_salt",
        ),
        CheckConstraint(
            "payload IS NULL OR "
            "jsonb_typeof(payload) = 'object'",
            name="ck_blockchain_anchors_payload",
        ),
        CheckConstraint(
            "confirmations >= 0",
            name="ck_blockchain_anchors_confirmations",
        ),
        CheckConstraint(
            "status <> 'confirmed' OR ("
            "cardano_tx_id IS NOT NULL AND "
            "confirmed_at IS NOT NULL AND "
            "confirmations > 0)",
            name="ck_blockchain_anchors_confirmed_fields",
        ),
        Index(
            "uq_anchor_tender_kind",
            "tender_id",
            "kind",
            unique=True,
            postgresql_where=text("kind IN ('rule', 'frozen')"),
        ),
        Index(
            "uq_anchor_quotation",
            "quotation_id",
            unique=True,
            postgresql_where=text("kind = 'bid'"),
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

    quotation_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("quotations.id", ondelete="RESTRICT"),
        nullable=True,
    )

    kind: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
    )

    commitment: Mapped[str] = mapped_column(
        String(64),
        nullable=False,
    )

    private_salt: Mapped[str | None] = mapped_column(
        String(64),
        nullable=True,
    )

    payload: Mapped[dict[str, Any] | None] = mapped_column(
        JSONB(none_as_null=True),
        nullable=True,
    )

    encoding_version: Mapped[str] = mapped_column(
        String(50),
        nullable=False,
    )

    cardano_tx_id: Mapped[str | None] = mapped_column(
        String(64),
        nullable=True,
        index=True,
    )

    network: Mapped[str] = mapped_column(
        String(20),
        default="preprod",
        server_default="preprod",
        nullable=False,
    )

    status: Mapped[str] = mapped_column(
        String(20),
        default="pending",
        server_default="pending",
        nullable=False,
    )

    confirmations: Mapped[int] = mapped_column(
        Integer,
        default=0,
        server_default="0",
        nullable=False,
    )

    block_height: Mapped[int | None] = mapped_column(
        BigInteger,
        nullable=True,
    )

    explorer_url: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    confirmed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )


# ==================================================
# BLOCKCHAIN OPERATION TRACKING
# ==================================================

class BlockchainOperation(TimestampMixin, Base):
    __tablename__ = "blockchain_operations"

    __table_args__ = (
        CheckConstraint(
            "operation_type IN "
            "('anchor', 'lock', 'release', 'refund')",
            name="ck_blockchain_operations_type",
        ),
        CheckConstraint(
            "state IN "
            "('PENDING', 'COMPLETED', "
            "'RECONCILIATION_REQUIRED', 'FAILED')",
            name="ck_blockchain_operations_state",
        ),
        CheckConstraint(
            "request_digest ~ '^[0-9a-f]{64}$'",
            name="ck_blockchain_operations_digest",
        ),
        CheckConstraint(
            "attempt_count >= 0",
            name="ck_blockchain_operations_attempts",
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

    anchor_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey(
            "blockchain_anchors.id",
            ondelete="RESTRICT",
        ),
        nullable=True,
    )

    contract_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("contracts.id", ondelete="RESTRICT"),
        nullable=True,
    )

    operation_type: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
    )

    idempotency_key: Mapped[str] = mapped_column(
        String(150),
        unique=True,
        nullable=False,
    )

    request_digest: Mapped[str] = mapped_column(
        String(64),
        nullable=False,
    )

    state: Mapped[str] = mapped_column(
        String(30),
        default="PENDING",
        server_default="PENDING",
        nullable=False,
        index=True,
    )

    cardano_tx_id: Mapped[str | None] = mapped_column(
        String(64),
        nullable=True,
    )

    reported_tx_id: Mapped[str | None] = mapped_column(
        String(64),
        nullable=True,
    )

    error_code: Mapped[str | None] = mapped_column(
        String(100),
        nullable=True,
    )

    attempt_count: Mapped[int] = mapped_column(
        Integer,
        default=0,
        server_default="0",
        nullable=False,
    )

    last_attempt_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    completed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
