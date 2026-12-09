"""Internal state-aware tender publication dispatcher."""

import asyncio

from uuid import UUID

from fastapi import HTTPException

from app.core.authorization import OrganizationContext

from app.integrations.cardano import CardanoClient

from app.schemas.publication import PublicationStatusResponse

from app.services.publication_service import (
    get_publication_status,
)

from app.services.publication_orchestrator import (
    publish_new_tender,
    run_database_phase,
)

from app.services.publication_resume import (
    resume_pending_publication,
)

from app.services.publication_recovery import (
    recover_reported_rule_anchor,
)

from app.services.publication_finalize import (
    finalize_tender_publication,
)


async def dispatch_publication(
    context: OrganizationContext,
    tender_id: UUID,
    expected_rule_version: int,
    *,
    cardano: CardanoClient,
    build_rule_payload,
) -> PublicationStatusResponse:

    """
    Dispatch according to authoritative database state.

    The payload builder must be a trusted backend function
    implementing the approved procurement payload.

    No automatic retry or fallback submission is performed.
    The caller owns the Cardano client lifecycle.
    """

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

    async def read_status():

        return await asyncio.to_thread(
            run_database_phase,
            get_publication_status,
            context,
            tender_id,
        )

    status = await read_status()

    if status.rule_version != expected_rule_version:

        raise HTTPException(
            409,
            "Tender revision conflict.",
        )

    state = status.publication_state

    # Idempotent response for an already published tender.

    if state == "PUBLISHED":

        return status

    # Publication is not allowed after the deadline.
    # Historical reconciliation remains a separate operation.

    if status.deadline_passed:

        raise HTTPException(
            409,
            "Tender submission deadline has passed.",
        )

    if state == "NOT_STARTED":

        await publish_new_tender(
            context,
            tender_id,
            expected_rule_version,
            cardano=cardano,
            build_rule_payload=build_rule_payload,
        )

    elif state == "PENDING":

        await resume_pending_publication(
            context,
            tender_id,
            expected_rule_version,
            cardano=cardano,
            build_rule_payload=build_rule_payload,
        )

    elif state == "RECONCILIATION_REQUIRED":

        # The recovery service only accepts a previously
        # recorded transaction ID.
        #
        # Unknown transactions remain unresolved.
        # Never fall back to creating another anchor.

        await recover_reported_rule_anchor(
            context,
            tender_id,
            cardano=cardano,
        )

        await asyncio.to_thread(
            run_database_phase,
            finalize_tender_publication,
            context,
            tender_id,
            expected_rule_version,
            build_rule_payload=build_rule_payload,
        )

    elif state == "CONFIRMED_AWAITING_PUBLICATION":

        await asyncio.to_thread(
            run_database_phase,
            finalize_tender_publication,
            context,
            tender_id,
            expected_rule_version,
            build_rule_payload=build_rule_payload,
        )

    else:

        raise HTTPException(
            409,
            "Tender publication state requires review.",
        )

    final_status = await read_status()

    if (
        final_status.publication_state != "PUBLISHED"
        or final_status.rule_version != expected_rule_version
    ):

        raise HTTPException(
            409,
            "Publication is not finalized. Refresh status.",
        )

    return final_status
