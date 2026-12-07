"""Resume an untouched prepared publication operation."""

import asyncio

from datetime import datetime, timezone
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.authorization import OrganizationContext

from app.core.commitments import (
    canonical,
    is_hash,
    verify_commitment,
)

from app.models import (
    Tender,
    BlockchainAnchor,
    BlockchainOperation,
)

from app.integrations.cardano import CardanoClient

from app.services.publication_prepare import (
    PreparedRuleAnchor,
)

from app.services.publication_orchestrator import (
    run_database_phase,
    execute_prepared_rule_anchor,
)

from app.services.publication_finalize import (
    PublishedTender,
)


def validate_resume_request(
    context,
    expected_rule_version,
):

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


def load_pending_publication(
    db: Session,
    context: OrganizationContext,
    tender_id: UUID,
    expected_rule_version: int,
    *,
    build_rule_payload,
) -> PreparedRuleAnchor:

    try:

        validate_resume_request(
            context,
            expected_rule_version,
        )

        tender = db.execute(
            select(Tender)
            .where(
                Tender.id == tender_id,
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
            or not is_hash(tender.rule_commitment)
            or tender.rule_version != expected_rule_version
            or tender.submission_deadline
            <= datetime.now(timezone.utc)
        ):

            raise HTTPException(
                409,
                "Tender cannot resume publication.",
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
                "Operation requires reconciliation.",
            )

        operation = operations[0]

        if (
            operation.state != "PENDING"
            or operation.attempt_count != 0
            or operation.last_attempt_at is not None
            or operation.reported_tx_id is not None
            or operation.cardano_tx_id is not None
            or operation.completed_at is not None
            or operation.error_code is not None
            or anchor.status != "pending"
            or anchor.commitment != tender.rule_commitment
        ):

            raise HTTPException(
                409,
                "Previously attempted operation cannot be resumed.",
            )

        # Check current procurement rules against
        # the original prepared commitment.

        try:

            current_payload = build_rule_payload(
                db,
                tender,
            )

            matching = (
                type(current_payload) is dict
                and current_payload.get("tender_id")
                == str(tender.id)
                and canonical(current_payload)
                == canonical(anchor.payload)
                and verify_commitment(
                    "rule",
                    anchor.payload,
                    anchor.private_salt,
                    anchor.commitment,
                )
            )

        except (ValueError, TypeError, RecursionError):

            matching = False

        if not matching:

            raise HTTPException(
                409,
                "Prepared procurement rules are inconsistent.",
            )

        return PreparedRuleAnchor(
            tender_id=tender.id,
            rule_version=tender.rule_version,
            anchor_id=anchor.id,
            operation_id=operation.id,
            commitment=anchor.commitment,
        )

    finally:

        # No database changes in this phase.
        db.rollback()


async def resume_pending_publication(
    context: OrganizationContext,
    tender_id: UUID,
    expected_rule_version: int,
    *,
    cardano: CardanoClient,
    build_rule_payload,
) -> PublishedTender:

    validate_resume_request(
        context,
        expected_rule_version,
    )

    prepared = await asyncio.to_thread(
        run_database_phase,
        load_pending_publication,
        context,
        tender_id,
        expected_rule_version,
        build_rule_payload=build_rule_payload,
    )

    health = await cardano.health()

    if health.busy:

        raise HTTPException(
            503,
            "Cardano service is currently busy.",
        )

    # The existing execution function atomically
    # claims the operation before external submission.
    # A concurrent claim is rejected.

    return await execute_prepared_rule_anchor(
        context,
        tender_id,
        expected_rule_version,
        prepared=prepared,
        cardano=cardano,
        build_rule_payload=build_rule_payload,
    )
