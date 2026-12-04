
"""Internal rule anchor outcome persistence.

No public API endpoint and no external blockchain requests.
"""

from datetime import datetime, timezone
from uuid import UUID
from urllib.parse import urlsplit

from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict, Field

from sqlalchemy import select
from sqlalchemy.orm import Session

from typing import Literal

from app.core.authorization import OrganizationContext

from app.core.commitments import (
    COMMITMENT_VERSION,
    canonical,
    is_hash,
    sha256,
    verify_commitment,
)

from app.models import (
    Tender,
    BlockchainAnchor,
    BlockchainOperation,
)

from app.services.publication_execution import (
    ClaimedRuleAnchor,
)

from app.services.tender_service import (
    add_tender_audit,
)


class VerifiedAnchorReceipt(BaseModel):

    model_config = ConfigDict(
        extra="forbid",
        strict=True,
        frozen=True,
    )

    status: Literal["CONFIRMED"]

    network: Literal["preprod"]

    cardano_tx_id: str = Field(
        pattern=r"^[0-9a-f]{64}$"
    )

    kind: Literal["rule"]

    commitment: str = Field(
        pattern=r"^[0-9a-f]{64}$"
    )

    confirmations: int = Field(
        ge=2,
        le=2147483647,
    )

    block_height: int = Field(
        ge=1,
        le=9223372036854775807,
    )

    explorer: str = Field(
        min_length=1,
        max_length=512,
    )


def lock_claimed_records(
    db: Session,
    context: OrganizationContext,
    claim: ClaimedRuleAnchor,
):

    if (
        context.role != "buyer"
        or context.organization_type != "buyer"
    ):
        raise HTTPException(
            403,
            "Buyer permissions required.",
        )

    tender = db.execute(
        select(Tender)
        .where(
            Tender.id == claim.tender_id,
            Tender.buyer_organization_id
            == context.organization_id,
        )
        .with_for_update()
        .execution_options(populate_existing=True)
    ).scalar_one_or_none()

    if tender is None:
        raise HTTPException(
            404,
            "Tender not found.",
        )

    if (
        tender.status != "draft"
        or tender.published_at is not None
        or tender.frozen_bid_set is not None
        or claim.kind != "rule"
        or claim.attempt_count != 1
        or not is_hash(claim.digest)
        or tender.rule_commitment != claim.digest
    ):
        raise HTTPException(
            409,
            "Tender commitment is inconsistent.",
        )

    anchors = db.execute(
        select(BlockchainAnchor)
        .where(
            BlockchainAnchor.tender_id == tender.id,
            BlockchainAnchor.kind == "rule",
        )
        .with_for_update()
        .execution_options(populate_existing=True)
    ).scalars().all()

    if len(anchors) != 1:
        raise HTTPException(
            409,
            "Rule anchor requires reconciliation.",
        )

    anchor = anchors[0]

    if (
        anchor.id != claim.anchor_id
        or anchor.quotation_id is not None
        or anchor.commitment != claim.digest
        or anchor.network != "preprod"
        or anchor.encoding_version != COMMITMENT_VERSION
        or anchor.status != "pending"
        or anchor.cardano_tx_id is not None
        or anchor.confirmations != 0
        or anchor.confirmed_at is not None
    ):
        raise HTTPException(
            409,
            "Rule anchor is inconsistent.",
        )

    try:

        valid_commitment = (
            type(anchor.payload) is dict

            and anchor.payload.get("tender_id")
            == str(tender.id)

            and is_hash(anchor.private_salt)

            and verify_commitment(
                "rule",
                anchor.payload,
                anchor.private_salt,
                anchor.commitment,
            )
        )

    except (
        ValueError,
        TypeError,
        RecursionError,
    ):

        valid_commitment = False

    if not valid_commitment:
        raise HTTPException(
            409,
            "Stored commitment verification failed.",
        )

    operations = db.execute(
        select(BlockchainOperation)
        .where(
            BlockchainOperation.anchor_id == anchor.id
        )
        .with_for_update()
        .execution_options(populate_existing=True)
    ).scalars().all()

    if len(operations) != 1:
        raise HTTPException(
            409,
            "Blockchain operation requires reconciliation.",
        )

    operation = operations[0]

    expected_request_digest = sha256(
        canonical({
            "kind": "rule",
            "digest": anchor.commitment,
        }).encode("utf-8")
    )

    if (
        operation.id != claim.operation_id
        or operation.tender_id != tender.id
        or operation.anchor_id != anchor.id
        or operation.contract_id is not None
        or operation.operation_type != "anchor"

        or operation.idempotency_key
        != f"anchor:rule:{anchor.commitment}"

        or operation.request_digest
        != expected_request_digest

        or operation.state
        != "RECONCILIATION_REQUIRED"

        or operation.attempt_count != 1
        or operation.last_attempt_at is None
        or operation.cardano_tx_id is not None
        or operation.completed_at is not None
    ):
        raise HTTPException(
            409,
            "Blockchain operation is inconsistent.",
        )

    return tender, anchor, operation


def record_reported_rule_transaction(
    db: Session,
    context: OrganizationContext,
    claim: ClaimedRuleAnchor,
    tx_id: str,
) -> None:

    """Record a candidate transaction ID, not confirmation."""

    try:

        if not is_hash(tx_id):
            raise HTTPException(
                422,
                "Invalid transaction identifier.",
            )

        tender, anchor, operation = lock_claimed_records(
            db,
            context,
            claim,
        )

        if operation.reported_tx_id is not None:

            if operation.reported_tx_id != tx_id:
                raise HTTPException(
                    409,
                    "Conflicting transaction identifier.",
                )

            db.commit()

            return

        operation.reported_tx_id = tx_id

        add_tender_audit(
            db,
            context,
            tender,
            "TENDER_RULE_TRANSACTION_REPORTED",
            {
                "operation_id": str(operation.id),
                "reported_tx_id": tx_id,
            },
        )

        db.flush()
        db.commit()

    except Exception:

        db.rollback()
        raise


def record_verified_rule_anchor(
    db: Session,
    context: OrganizationContext,
    claim: ClaimedRuleAnchor,
    receipt: VerifiedAnchorReceipt,
) -> None:

    """
    Persist a receipt obtained from the trusted Cardano
    adapter's independent anchor verification endpoint.

    Schema validation alone is NOT blockchain verification.
    Never accept this receipt directly from a frontend.
    """

    try:

        receipt = VerifiedAnchorReceipt.model_validate(
            receipt.model_dump()
        )

        if receipt.commitment != claim.digest:
            raise HTTPException(
                409,
                "Verified commitment mismatch.",
            )

        explorer = urlsplit(receipt.explorer)

        if (
            explorer.scheme != "https"
            or not explorer.hostname
            or explorer.username is not None
            or explorer.password is not None
        ):
            raise HTTPException(
                422,
                "Invalid blockchain explorer URL.",
            )

        tender, anchor, operation = lock_claimed_records(
            db,
            context,
            claim,
        )

        # The verified transaction must match the
        # original recorded transaction candidate.

        if (
            operation.reported_tx_id
            != receipt.cardano_tx_id
        ):
            raise HTTPException(
                409,
                "Verified transaction mismatch.",
            )

        now = datetime.now(timezone.utc)

        anchor.cardano_tx_id = receipt.cardano_tx_id
        anchor.status = "confirmed"
        anchor.confirmations = receipt.confirmations
        anchor.block_height = receipt.block_height
        anchor.explorer_url = receipt.explorer
        anchor.confirmed_at = now

        operation.cardano_tx_id = receipt.cardano_tx_id
        operation.state = "COMPLETED"
        operation.completed_at = now
        operation.error_code = None

        add_tender_audit(
            db,
            context,
            tender,
            "TENDER_RULE_ANCHOR_VERIFIED",
            {
                "anchor_id": str(anchor.id),
                "operation_id": str(operation.id),
                "cardano_tx_id": receipt.cardano_tx_id,
                "confirmations": receipt.confirmations,
                "network": receipt.network,
            },
        )

        db.flush()

        # Deliberately leave the tender in draft status.
        # Publication is a separate transaction.

        db.commit()

    except Exception:

        db.rollback()
        raise
