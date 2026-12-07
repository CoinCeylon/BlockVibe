
"""Internal asynchronous tender publication orchestration."""

import asyncio

from collections.abc import Callable
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.core.authorization import OrganizationContext
from app.core.database import SessionLocal

from app.models import Tender

from app.integrations.cardano import CardanoClient

from app.services.publication_prepare import (
    PreparedRuleAnchor,
    prepare_rule_anchor,
)

from app.services.publication_execution import (
    claim_rule_anchor,
)

from app.services.publication_outcome import (
    VerifiedAnchorReceipt,
    record_reported_rule_transaction,
    record_verified_rule_anchor,
)

from app.services.publication_finalize import (
    PublishedTender,
    finalize_tender_publication,
)


def run_database_phase(function, *args, **kwargs):

    """
    Execute one synchronous database phase.

    The session is created and closed within the
    same worker thread.

    Database service functions own their respective
    commit and rollback operations.
    """

    with SessionLocal() as db:

        return function(
            db,
            *args,
            **kwargs,
        )


async def publish_new_tender(
    context: OrganizationContext,
    tender_id: UUID,
    expected_rule_version: int,
    *,
    cardano: CardanoClient,
    build_rule_payload: Callable[[Session, Tender], dict],
) -> PublishedTender:

    """
    Execute the initial publication workflow.

    Requirements:

    - Trusted backend payload builder.
    - Configured Cardano client.
    - Authorized buyer context.
    - Previously uncommitted tender draft.

    This function does not automatically resume
    or resubmit existing blockchain operations.

    If execution fails after claiming, preserve
    the persisted operation for reconciliation.

    The caller owns the Cardano client lifecycle.
    """

    # PHASE 0: Validate request and authorization.

    if (
        context.role != "buyer"
        or context.organization_type != "buyer"
    ):

        raise HTTPException(
            403,
            "Buyer permissions required.",
        )

    if (
        type(expected_rule_version) is not int
        or not 1 <= expected_rule_version <= 2147483647
    ):

        raise HTTPException(
            422,
            "Invalid tender revision.",
        )

    # PHASE 1: Check service availability before
    # freezing procurement rules.

    health = await cardano.health()

    if health.busy:

        raise HTTPException(
            503,
            "Cardano service is currently busy.",
        )

    # PHASE 2: Prepare and persist the commitment.

    prepared = await asyncio.to_thread(
        run_database_phase,

        prepare_rule_anchor,

        context,

        tender_id,

        expected_rule_version,

        build_rule_payload=build_rule_payload,
    )

    return await execute_prepared_rule_anchor(
        context,
        tender_id,
        expected_rule_version,
        prepared=prepared,
        cardano=cardano,
        build_rule_payload=build_rule_payload,
    )


async def execute_prepared_rule_anchor(
    context: OrganizationContext,
    tender_id: UUID,
    expected_rule_version: int,
    *,
    prepared: PreparedRuleAnchor,
    cardano: CardanoClient,
    build_rule_payload: Callable[[Session, Tender], dict],
) -> PublishedTender:

    # Only trusted backend preparation records are accepted.

    if (
        prepared.tender_id != tender_id
        or prepared.rule_version != expected_rule_version
    ):
        raise HTTPException(
            409,
            "Prepared publication revision mismatch.",
        )

    # PHASE 3: Claim the operation.
    #
    # This commits RECONCILIATION_REQUIRED before
    # any external transaction submission.

    claim = await asyncio.to_thread(
        run_database_phase,

        claim_rule_anchor,

        context,

        tender_id,

        prepared.operation_id,
    )

    if (
        claim.tender_id != prepared.tender_id

        or claim.anchor_id != prepared.anchor_id

        or claim.operation_id != prepared.operation_id

        or claim.digest != prepared.commitment

        or claim.kind != "rule"

        or claim.attempt_count != 1
    ):

        raise RuntimeError(
            "Publication preparation and claim mismatch."
        )

    # PHASE 4: Submit the original commitment.
    #
    # No database session or row lock is held here.
    #
    # Never automatically retry this operation.

    submitted = await cardano.create_anchor(
        kind="rule",
        digest=claim.digest,
    )

    if (
        submitted.kind != "rule"
        or submitted.commitment != claim.digest
        or submitted.network != "preprod"
    ):

        raise RuntimeError(
            "Cardano submission receipt mismatch."
        )

    # PHASE 5: Persist the returned transaction ID.
    #
    # A creation receipt is not sufficient for
    # final publication.

    await asyncio.to_thread(
        run_database_phase,

        record_reported_rule_transaction,

        context,

        claim,

        submitted.cardano_tx_id,
    )

    # PHASE 6: Independently verify the transaction.

    verified = await cardano.verify_anchor(
        tx_hash=submitted.cardano_tx_id,

        kind="rule",

        digest=claim.digest,
    )

    if (
        verified.cardano_tx_id
        != submitted.cardano_tx_id

        or verified.commitment != claim.digest

        or verified.kind != "rule"
    ):

        raise RuntimeError(
            "Cardano verification receipt mismatch."
        )

    # Convert the adapter response into our
    # database-compatible internal receipt model.

    internal_receipt = (
        VerifiedAnchorReceipt.model_validate(
            verified.model_dump()
        )
    )

    # PHASE 7: Record verified blockchain evidence.

    await asyncio.to_thread(
        run_database_phase,

        record_verified_rule_anchor,

        context,

        claim,

        internal_receipt,
    )

    # PHASE 8: Finalize procurement publication.
    #
    # Rebuild the current procurement rules and
    # compare them against the original commitment.

    published = await asyncio.to_thread(
        run_database_phase,

        finalize_tender_publication,

        context,

        tender_id,

        expected_rule_version,

        build_rule_payload=build_rule_payload,
    )

    return published
