
import uuid
from datetime import datetime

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
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base
from app.models.identity import TimestampMixin


MAX_SAFE_INTEGER = 9007199254740991
MIN_ESCROW_LOVELACE = 3000000


class EscrowTransaction(TimestampMixin, Base):
    __tablename__ = "escrow_transactions"

    __table_args__ = (
        UniqueConstraint(
            "network",
            "escrow_tx_id",
            "escrow_output_index",
            name="uq_escrow_transaction_output",
        ),
        CheckConstraint(
            f"amount_lovelace BETWEEN "
            f"{MIN_ESCROW_LOVELACE} AND {MAX_SAFE_INTEGER}",
            name="ck_escrow_amount",
        ),
        CheckConstraint(
            "network = 'preprod'",
            name="ck_escrow_network",
        ),
        CheckConstraint(
            "authorization_mode IN ('DEMO', 'VERIFIED')",
            name="ck_escrow_authorization_mode",
        ),
        CheckConstraint(
            "escrow_status IN "
            "('NOT_FOUND', 'PENDING', 'LOCKED', "
            "'RELEASED', 'REFUNDED', 'SPENT_UNVERIFIED')",
            name="ck_escrow_status",
        ),
        CheckConstraint(
            "deadline_ms > 0 AND expires_ms > 0 "
            "AND expires_ms <= deadline_ms",
            name="ck_escrow_timestamps",
        ),
        CheckConstraint(
            "rule_commitment ~ '^[0-9a-f]{64}$'",
            name="ck_escrow_rule_commitment",
        ),
        CheckConstraint(
            "frozen_bid_set ~ '^[0-9a-f]{64}$'",
            name="ck_escrow_frozen_bid_set",
        ),
        CheckConstraint(
            "escrow_output_index IS NULL "
            "OR escrow_output_index >= 0",
            name="ck_escrow_output_index",
        ),
        CheckConstraint(
            "confirmations >= 0",
            name="ck_escrow_confirmations",
        ),
        CheckConstraint(
            "authorization_mode <> 'VERIFIED' OR ("
            "verification_proof_id IS NOT NULL AND "
            "proof_ref IS NOT NULL)",
            name="ck_escrow_verified_proof",
        ),
        CheckConstraint(
            "escrow_status NOT IN "
            "('LOCKED', 'RELEASED', 'REFUNDED', "
            "'SPENT_UNVERIFIED') OR ("
            "escrow_tx_id IS NOT NULL AND "
            "escrow_output_index IS NOT NULL AND "
            "script_address IS NOT NULL)",
            name="ck_escrow_locked_fields",
        ),
        CheckConstraint(
            "escrow_status NOT IN ('RELEASED', 'REFUNDED') "
            "OR settlement_tx_id IS NOT NULL",
            name="ck_escrow_settlement",
        ),
        *(
            CheckConstraint(
                f"{field} IS NULL OR "
                f"{field} ~ '^[0-9a-f]{{64}}$'",
                name=f"ck_escrow_{field}",
            )
            for field in (
                "rule_tx",
                "frozen_tx",
                "escrow_tx_id",
                "datum_hash",
                "settlement_tx_id",
            )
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

    contract_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("contracts.id", ondelete="RESTRICT"),
        unique=True,
        nullable=False,
    )

    verification_proof_id: Mapped[uuid.UUID | None] = (
        mapped_column(
            ForeignKey(
                "verification_proofs.id",
                ondelete="RESTRICT",
            ),
            nullable=True,
        )
    )

    winner_id: Mapped[str | None] = mapped_column(
        String(100),
        nullable=True,
    )

    rule_commitment: Mapped[str] = mapped_column(
        String(64),
        nullable=False,
    )

    frozen_bid_set: Mapped[str] = mapped_column(
        String(64),
        nullable=False,
    )

    rule_tx: Mapped[str | None] = mapped_column(
        String(64),
        nullable=True,
    )

    frozen_tx: Mapped[str | None] = mapped_column(
        String(64),
        nullable=True,
    )

    proof_ref: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    buyer_address: Mapped[str] = mapped_column(
        Text,
        nullable=False,
    )

    supplier_address: Mapped[str] = mapped_column(
        Text,
        nullable=False,
    )

    coordinator_address: Mapped[str] = mapped_column(
        Text,
        nullable=False,
    )

    amount_lovelace: Mapped[int] = mapped_column(
        BigInteger,
        nullable=False,
    )

    deadline_ms: Mapped[int] = mapped_column(
        BigInteger,
        nullable=False,
    )

    expires_ms: Mapped[int] = mapped_column(
        BigInteger,
        nullable=False,
    )

    authorization_mode: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
    )

    network: Mapped[str] = mapped_column(
        String(20),
        default="preprod",
        server_default="preprod",
        nullable=False,
    )

    escrow_status: Mapped[str] = mapped_column(
        String(25),
        default="NOT_FOUND",
        server_default="NOT_FOUND",
        nullable=False,
        index=True,
    )

    escrow_tx_id: Mapped[str | None] = mapped_column(
        String(64),
        nullable=True,
    )

    escrow_output_index: Mapped[int | None] = mapped_column(
        Integer,
        nullable=True,
    )

    datum_hash: Mapped[str | None] = mapped_column(
        String(64),
        nullable=True,
    )

    script_address: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    confirmations: Mapped[int] = mapped_column(
        Integer,
        default=0,
        server_default="0",
        nullable=False,
    )

    escrow_explorer: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    settlement_tx_id: Mapped[str | None] = mapped_column(
        String(64),
        nullable=True,
    )

    settlement_explorer: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    locked_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    settled_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    last_verified_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
