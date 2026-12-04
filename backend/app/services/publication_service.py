
from datetime import datetime, timezone

from app.core.commitments import is_hash
from app.schemas.publication import PublicationState
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.authorization import OrganizationContext

from app.models import (
    Tender,
    BlockchainAnchor,
    BlockchainOperation,
)

from app.schemas.publication import PublicationStatusResponse


def derive_publication_state(
    *,
    tender_status: str,
    rule_commitment: str | None,
    published_at: datetime | None,
    submission_deadline: datetime,
    anchor_commitment: str | None = None,
    anchor_status: str | None = None,
    anchor_network: str | None = None,
    anchor_tx_id: str | None = None,
    anchor_confirmed_at: datetime | None = None,
    confirmations: int = 0,
    operation_state: str | None = None,
    operation_tx_id: str | None = None,
    now: datetime | None = None,
) -> PublicationState:

    now = now or datetime.now(timezone.utc)

    # An uncommitted tender must not have anchor
    # or blockchain operation records.

    if rule_commitment is None:

        if (
            anchor_commitment is not None
            or anchor_status is not None
            or operation_state is not None
            or published_at is not None
        ):
            return "INCONSISTENT"

        if tender_status == "cancelled":
            return "CANCELLED"

        if tender_status != "draft":
            return "INCONSISTENT"

        if submission_deadline <= now:
            return "EXPIRED"

        return "NOT_STARTED"

    # A committed tender requires matching records.

    if not is_hash(rule_commitment):
        return "INCONSISTENT"

    if anchor_commitment != rule_commitment:
        return "INCONSISTENT"

    if anchor_network != "preprod":
        return "INCONSISTENT"

    if operation_state not in (
        "PENDING",
        "COMPLETED",
        "RECONCILIATION_REQUIRED",
        "FAILED",
    ):
        return "INCONSISTENT"

    if anchor_status not in (
        "pending",
        "confirmed",
        "failed",
    ):
        return "INCONSISTENT"

    # Confirmed blockchain evidence.

    confirmed = (
        anchor_status == "confirmed"
        and confirmations >= 2
        and is_hash(anchor_tx_id)
        and anchor_confirmed_at is not None
        and operation_tx_id == anchor_tx_id
        and operation_state == "COMPLETED"
    )

    # Historical published tenders.

    if published_at is not None:

        if (
            tender_status not in (
                "published",
                "closed",
                "evaluated",
                "awarded",
            )
            or published_at >= submission_deadline
            or not confirmed
        ):
            return "INCONSISTENT"

        return "PUBLISHED"

    # Publication has not been finalized.

    if tender_status != "draft":
        return "INCONSISTENT"

    if confirmed:
        return "CONFIRMED_AWAITING_PUBLICATION"

    if operation_state == "COMPLETED":
        return "INCONSISTENT"

    if anchor_status == "confirmed":
        return "INCONSISTENT"

    if operation_state == "RECONCILIATION_REQUIRED":
        return "RECONCILIATION_REQUIRED"

    if operation_state == "FAILED":

        if anchor_status != "failed":
            return "INCONSISTENT"

        return "FAILED"

    if operation_state == "PENDING":

        if anchor_status != "pending":
            return "INCONSISTENT"

        return "PENDING"

    return "INCONSISTENT"


def get_publication_status(
    db: Session,
    context: OrganizationContext,
    tender_id: UUID,
) -> PublicationStatusResponse:

    if (
        context.role != "buyer"
        or context.organization_type != "buyer"
    ):
        raise HTTPException(
            status_code=403,
            detail="Buyer permissions required.",
        )

    statement = (
        select(Tender, BlockchainAnchor, BlockchainOperation)
        .outerjoin(
            BlockchainAnchor,
            (
                (BlockchainAnchor.tender_id == Tender.id)
                & (BlockchainAnchor.kind == "rule")
            ),
        )
        .outerjoin(
            BlockchainOperation,
            BlockchainOperation.anchor_id
            == BlockchainAnchor.id,
        )
        .where(
            Tender.id == tender_id,
            Tender.buyer_organization_id
            == context.organization_id,
        )
    )

    rows = db.execute(statement).all()

    if not rows:
        raise HTTPException(
            status_code=404,
            detail="Tender not found.",
        )

    tender, anchor, operation = rows[0]

    now = datetime.now(timezone.utc)

    # Multiple operation records require investigation.
    # Do not arbitrarily select one as authoritative.

    inconsistent = len(rows) != 1

    if inconsistent:
        anchor = None
        operation = None

    if anchor is not None:

        if anchor.quotation_id is not None:
            inconsistent = True

    if operation is not None:

        if (
            operation.tender_id != tender.id
            or operation.operation_type != "anchor"
        ):
            inconsistent = True

    state = derive_publication_state(
        tender_status=tender.status,
        rule_commitment=tender.rule_commitment,
        published_at=tender.published_at,
        submission_deadline=tender.submission_deadline,

        anchor_commitment=(
            anchor.commitment if anchor else None
        ),

        anchor_status=(
            anchor.status if anchor else None
        ),

        anchor_network=(
            anchor.network if anchor else None
        ),

        anchor_tx_id=(
            anchor.cardano_tx_id if anchor else None
        ),

        anchor_confirmed_at=(
            anchor.confirmed_at if anchor else None
        ),

        confirmations=(
            anchor.confirmations if anchor else 0
        ),

        operation_state=(
            operation.state if operation else None
        ),

        operation_tx_id=(
            operation.cardano_tx_id if operation else None
        ),

        now=now,
    )

    if inconsistent:
        state = "INCONSISTENT"

    return PublicationStatusResponse(
        tender_id=tender.id,

        tender_status=tender.status,

        rule_version=tender.rule_version,

        publication_state=state,

        rule_commitment=tender.rule_commitment,

        operation_id=(
            operation.id if operation else None
        ),

        operation_state=(
            operation.state if operation else None
        ),

        anchor_status=(
            anchor.status if anchor else None
        ),

        cardano_tx_id=(
            anchor.cardano_tx_id if anchor else None
        ),

        confirmations=(
            anchor.confirmations if anchor else 0
        ),

        network=(
            anchor.network if anchor else None
        ),

        explorer_url=(
            anchor.explorer_url if anchor else None
        ),

        submission_deadline=tender.submission_deadline,

        published_at=tender.published_at,

        deadline_passed=(
            tender.submission_deadline <= now
        ),
    )
