"""Recover previously reported Cardano rule transactions."""

import asyncio

from dataclasses import dataclass
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.authorization import OrganizationContext
from app.core.commitments import is_hash

from app.models import (
    Tender,
    BlockchainAnchor,
    BlockchainOperation,
)

from app.integrations.cardano import CardanoClient

from app.services.publication_execution import ClaimedRuleAnchor

from app.services.publication_outcome import (
    VerifiedAnchorReceipt,
    lock_claimed_records,
    record_verified_rule_anchor,
)

from app.services.publication_orchestrator import (
    run_database_phase,
)


@dataclass(frozen=True)
class ReportedRuleTransaction:

    claim: ClaimedRuleAnchor
    transaction_id: str


def load_reported_rule_transaction(
    db: Session,
    context: OrganizationContext,
    tender_id: UUID,
) -> ReportedRuleTransaction:

    """Load and validate an existing uncertain operation."""

    try:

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
                Tender.id == tender_id,
                Tender.buyer_organization_id
                == context.organization_id,
            )
        ).scalar_one_or_none()

        if tender is None:

            raise HTTPException(
                404,
                "Tender not found.",
            )

        rows = db.execute(
            select(BlockchainAnchor, BlockchainOperation)
            .join(
                BlockchainOperation,
                BlockchainOperation.anchor_id
                == BlockchainAnchor.id,
            )
            .where(
                BlockchainAnchor.tender_id == tender_id,
                BlockchainAnchor.kind == "rule",
            )
        ).all()

        if len(rows) != 1:

            raise HTTPException(
                409,
                "Rule operation requires reconciliation.",
            )

        anchor, operation = rows[0]

        claim = ClaimedRuleAnchor(
            tender_id=tender_id,
            anchor_id=anchor.id,
            operation_id=operation.id,
            kind="rule",
            digest=anchor.commitment,
            attempt_count=operation.attempt_count,
        )

        # Reuse the original locked-record validator.
        # It verifies ownership, operation state,
        # request fingerprint, commitment and salt.

        _, _, locked_operation = lock_claimed_records(
            db,
            context,
            claim,
        )

        transaction_id = locked_operation.reported_tx_id

        if not is_hash(transaction_id):

            raise HTTPException(
                409,
                "Transaction lookup and reconciliation required.",
            )

        return ReportedRuleTransaction(
            claim=claim,
            transaction_id=transaction_id,
        )

    finally:

        # Read-only phase. Release locks before
        # contacting the Cardano service.

        db.rollback()


async def recover_reported_rule_anchor(
    context: OrganizationContext,
    tender_id: UUID,
    *,
    cardano: CardanoClient,
) -> VerifiedAnchorReceipt:

    """
    Verify an existing transaction.

    This function never submits a new transaction
    and never accepts a client-provided transaction ID.
    """

    if (
        context.role != "buyer"
        or context.organization_type != "buyer"
    ):
        raise HTTPException(
            403,
            "Buyer permissions required.",
        )

    recovered = await asyncio.to_thread(
        run_database_phase,
        load_reported_rule_transaction,
        context,
        tender_id,
    )

    claim = recovered.claim

    if (
        claim.tender_id != tender_id
        or claim.kind != "rule"
        or claim.attempt_count != 1
        or not is_hash(claim.digest)
        or not is_hash(recovered.transaction_id)
    ):
        raise RuntimeError(
            "Invalid recovery claim."
        )

    # Independent read-only blockchain verification.

    verified = await cardano.verify_anchor(
        tx_hash=recovered.transaction_id,
        kind="rule",
        digest=claim.digest,
    )

    if (
        verified.cardano_tx_id != recovered.transaction_id
        or verified.commitment != claim.digest
        or verified.kind != "rule"
        or verified.network != "preprod"
    ):
        raise RuntimeError(
            "Recovery verification receipt mismatch."
        )

    receipt = VerifiedAnchorReceipt.model_validate(
        verified.model_dump()
    )

    # Persist only independently verified evidence.

    await asyncio.to_thread(
        run_database_phase,
        record_verified_rule_anchor,
        context,
        claim,
        receipt,
    )

    return receipt
