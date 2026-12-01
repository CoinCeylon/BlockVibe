
import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Integer,
    String,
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
# TENDER EVALUATION
# ==================================================

class Evaluation(TimestampMixin, Base):
    __tablename__ = "evaluations"

    __table_args__ = (
        CheckConstraint(
            "status IN "
            "('pending', 'completed', 'no_eligible', 'failed')",
            name="ck_evaluations_status",
        ),
        CheckConstraint(
            "rule_commitment ~ '^[0-9a-f]{64}$'",
            name="ck_evaluations_rule_commitment",
        ),
        CheckConstraint(
            "frozen_bid_set ~ '^[0-9a-f]{64}$'",
            name="ck_evaluations_frozen_bid_set",
        ),
        CheckConstraint(
            "evaluation_method = 'lowest_price_eligible'",
            name="ck_evaluations_method",
        ),
        CheckConstraint(
            "(status = 'completed' AND "
            "winner_quotation_id IS NOT NULL) OR "
            "(status <> 'completed' AND "
            "winner_quotation_id IS NULL)",
            name="ck_evaluations_winner",
        ),
        CheckConstraint(
            "status NOT IN ('completed', 'no_eligible') "
            "OR evaluated_at IS NOT NULL",
            name="ck_evaluations_completed_at",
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

    evaluated_by: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("profiles.id", ondelete="SET NULL"),
        nullable=True,
    )

    winner_quotation_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("quotations.id", ondelete="RESTRICT"),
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

    evaluation_method: Mapped[str] = mapped_column(
        String(50),
        default="lowest_price_eligible",
        server_default="lowest_price_eligible",
        nullable=False,
    )

    algorithm_version: Mapped[str] = mapped_column(
        String(20),
        default="1.0",
        server_default="1.0",
        nullable=False,
    )

    status: Mapped[str] = mapped_column(
        String(20),
        default="pending",
        server_default="pending",
        nullable=False,
        index=True,
    )

    evaluated_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    error_code: Mapped[str | None] = mapped_column(
        String(100),
        nullable=True,
    )


# ==================================================
# INDIVIDUAL QUOTATION EVALUATION RESULT
# ==================================================

class EvaluationResult(TimestampMixin, Base):
    __tablename__ = "evaluation_results"

    __table_args__ = (
        UniqueConstraint(
            "evaluation_id",
            "quotation_id",
            name="uq_evaluation_results_quotation",
        ),
        UniqueConstraint(
            "evaluation_id",
            "rank",
            name="uq_evaluation_results_rank",
        ),
        CheckConstraint(
            f"total_price_minor BETWEEN 1 AND {MAX_SAFE_INTEGER}",
            name="ck_evaluation_results_price",
        ),
        CheckConstraint(
            "(is_eligible = true AND rank IS NOT NULL "
            "AND rank > 0) OR "
            "(is_eligible = false AND rank IS NULL)",
            name="ck_evaluation_results_eligible_rank",
        ),
        CheckConstraint(
            "jsonb_typeof(disqualification_reasons) = 'array'",
            name="ck_evaluation_results_reasons",
        ),
        CheckConstraint(
            "jsonb_typeof(eligibility_details) = 'object'",
            name="ck_evaluation_results_details",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )

    evaluation_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("evaluations.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )

    quotation_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("quotations.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )

    total_price_minor: Mapped[int] = mapped_column(
        BigInteger,
        nullable=False,
    )

    is_eligible: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
    )

    rank: Mapped[int | None] = mapped_column(
        Integer,
        nullable=True,
    )

    disqualification_reasons: Mapped[list[dict[str, Any]]] = (
        mapped_column(
            JSONB,
            default=list,
            server_default=text("'[]'::jsonb"),
            nullable=False,
        )
    )

    eligibility_details: Mapped[dict[str, Any]] = mapped_column(
        JSONB,
        default=dict,
        server_default=text("'{}'::jsonb"),
        nullable=False,
    )
