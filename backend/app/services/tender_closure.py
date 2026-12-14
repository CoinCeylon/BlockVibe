"""Internal tender closure preparation and consistency checks."""

from dataclasses import dataclass
from datetime import datetime, timezone
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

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
    Quotation,
    BidCommitment,
    BlockchainAnchor,
    BlockchainOperation,
)

from app.services.bid_expiry import (
    validate_expirable_reservation,
    expire_unclaimed_reservation,
)

from app.services.publication_service import (
    get_publication_status,
)


@dataclass(frozen=True)
class AcceptedBid:

    quotation_id: UUID
    submission_sequence: int
    bid_commitment: str


@dataclass(frozen=True)
class ClosureSnapshot:

    tender_id: UUID
    rule_version: int
    rule_commitment: str
    bids: tuple[AcceptedBid, ...]


def conflict(message):

    raise HTTPException(
        status_code=409,
        detail=message,
    )


def validate_tender_closure_state(
    tender,
    expected_rule_version,
    *,
    now,
):

    if tender.status != "published":

        conflict("Tender is not published.")

    if (
        tender.published_at is None
        or tender.published_at >= tender.submission_deadline
        or tender.closed_at is not None
        or tender.frozen_bid_set is not None
        or not is_hash(tender.rule_commitment)
    ):

        conflict("Tender closure state is inconsistent.")

    if tender.rule_version != expected_rule_version:

        conflict("Tender revision conflict.")

    if tender.submission_deadline > now:

        conflict("Tender submission deadline has not passed.")


def validate_anchor_operation(
    anchor,
    operation,
    tender_id,
):

    expected_digest = sha256(
        canonical({
            "kind": anchor.kind,
            "digest": anchor.commitment,
        }).encode("utf-8")
    )

    if (
        anchor.tender_id != tender_id
        or anchor.network != "preprod"
        or anchor.encoding_version != COMMITMENT_VERSION
        or anchor.status != "confirmed"
        or anchor.confirmations < 2
        or not is_hash(anchor.commitment)
        or not is_hash(anchor.cardano_tx_id)
        or anchor.confirmed_at is None
        or anchor.block_height is None
        or anchor.block_height < 1
    ):

        conflict("Unverified or inconsistent blockchain anchor.")

    if (
        operation.tender_id != tender_id
        or operation.anchor_id != anchor.id
        or operation.contract_id is not None
        or operation.operation_type != "anchor"
        or operation.state != "COMPLETED"
        or operation.cardano_tx_id != anchor.cardano_tx_id
        or operation.reported_tx_id != anchor.cardano_tx_id
        or operation.idempotency_key
        != f"anchor:{anchor.kind}:{anchor.commitment}"
        or operation.request_digest != expected_digest
        or operation.attempt_count < 1
        or operation.last_attempt_at is None
        or operation.completed_at is None
        or operation.error_code is not None
    ):

        conflict("Blockchain operation requires reconciliation.")


def lock_closure_snapshot(
    db: Session,
    context: OrganizationContext,
    tender_id: UUID,
    expected_rule_version: int,
    *,
    existing_frozen_anchor_id: UUID | None = None,
    expire_reservations: bool = True,
) -> ClosureSnapshot:

    """
    Collect accepted bids under database locks.

    The caller owns the transaction.

    This function must be followed by frozen-set
    preparation in the same transaction.

    It does not close the tender or submit an anchor.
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

    # All tender and bid writers must acquire
    # this tender lock before modifying related data.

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

        raise HTTPException(404, "Tender not found.")

    validate_tender_closure_state(
        tender,
        expected_rule_version,
        now=datetime.now(timezone.utc),
    )

    publication = get_publication_status(
        db,
        context,
        tender.id,
    )

    if publication.publication_state != "PUBLISHED":

        conflict("Verified tender publication required.")

    quotations = db.execute(
        select(Quotation)
        .where(Quotation.tender_id == tender.id)
        .order_by(Quotation.id)
        .with_for_update()
        .execution_options(populate_existing=True)
    ).scalars().all()

    anchors = db.execute(
        select(BlockchainAnchor)
        .where(
            or_(
                BlockchainAnchor.tender_id == tender.id,
                BlockchainAnchor.quotation_id.in_(
                    select(Quotation.id).where(
                        Quotation.tender_id == tender.id
                    )
                ),
            )
        )
        .order_by(BlockchainAnchor.id)
        .with_for_update()
        .execution_options(populate_existing=True)
    ).scalars().all()

    operations = db.execute(
        select(BlockchainOperation)
        .where(
            or_(
                BlockchainOperation.tender_id == tender.id,
                BlockchainOperation.anchor_id.in_(
                    [anchor.id for anchor in anchors]
                ),
            )
        )
        .order_by(BlockchainOperation.id)
        .with_for_update()
        .execution_options(populate_existing=True)
    ).scalars().all()

    # Execution-only: the caller validates this exact frozen operation.
    if existing_frozen_anchor_id is not None:
        frozen_anchors = [a for a in anchors if a.id == existing_frozen_anchor_id]
        frozen_operations = [o for o in operations if o.anchor_id == existing_frozen_anchor_id]
        if (
            len(frozen_anchors) != 1
            or len(frozen_operations) != 1
            or frozen_anchors[0].kind != "frozen"
            or frozen_anchors[0].tender_id != tender.id
            or frozen_anchors[0].quotation_id is not None
            or frozen_operations[0].tender_id != tender.id
        ):
            conflict("Invalid existing frozen operation.")
        anchors = [a for a in anchors if a.id != existing_frozen_anchor_id]
        operations = [o for o in operations if o.anchor_id != existing_frozen_anchor_id]

    operations_by_anchor = {}

    for operation in operations:

        if (
            operation.anchor_id is None
            or operation.anchor_id in operations_by_anchor
            or operation.state not in (
                "COMPLETED", "PENDING", "FAILED"
            )
        ):

            conflict(
                "Outstanding blockchain operation requires reconciliation."
            )

        operations_by_anchor[operation.anchor_id] = operation

    if set(operations_by_anchor) != {
        anchor.id for anchor in anchors
    }:

        conflict("Blockchain records are inconsistent.")

    rule_anchors = []
    bid_anchors = {}

    for anchor in anchors:

        operation = operations_by_anchor[anchor.id]

        if operation.state == "COMPLETED":

            validate_anchor_operation(
                anchor,
                operation,
                tender.id,
            )

        elif anchor.kind != "bid":

            conflict(
                "Unresolved non-bid blockchain operation."
            )

        if anchor.kind == "rule":

            rule_anchors.append(anchor)

        elif anchor.kind == "bid":

            if (
                anchor.quotation_id is None
                or anchor.quotation_id in bid_anchors
            ):

                conflict("Inconsistent bid anchor records.")

            bid_anchors[anchor.quotation_id] = anchor

        else:

            conflict("Unexpected frozen or unsupported anchor.")

    if (
        len(rule_anchors) != 1
        or rule_anchors[0].quotation_id is not None
        or rule_anchors[0].commitment != tender.rule_commitment
    ):

        conflict("Matching rule anchor required.")

    rule_anchor = rule_anchors[0]

    try:

        valid_rule = (
            type(rule_anchor.payload) is dict
            and rule_anchor.payload.get("tender_id")
            == str(tender.id)
            and verify_commitment(
                "rule",
                rule_anchor.payload,
                rule_anchor.private_salt,
                rule_anchor.commitment,
            )
        )

    except (ValueError, TypeError, RecursionError):

        valid_rule = False

    if not valid_rule:

        conflict("Stored rule commitment verification failed.")

    commitments = db.execute(
        select(BidCommitment)
        .join(
            Quotation,
            Quotation.id == BidCommitment.quotation_id,
        )
        .where(Quotation.tender_id == tender.id)
        .execution_options(populate_existing=True)
    ).scalars().all()

    commitments_by_quote = {
        record.quotation_id: record
        for record in commitments
    }

    if len(commitments_by_quote) != len(commitments):

        conflict("Duplicate bid commitment records.")

    accepted_ids = {
        quotation.id
        for quotation in quotations
        if quotation.status == "accepted"
    }

    # Fail closed if any committed bid is unresolved,
    # or any accepted bid lacks matching evidence.

    if set(bid_anchors) != set(commitments_by_quote):

        conflict("Bid commitment and anchor records mismatch.")

    quotations_by_id = {
        quotation.id: quotation
        for quotation in quotations
    }

    expired_ids = set()

    now = datetime.now(timezone.utc)

    for quotation_id, anchor in bid_anchors.items():

        operation = operations_by_anchor[anchor.id]

        if operation.state == "COMPLETED":
            continue

        quotation = quotations_by_id.get(quotation_id)

        if quotation is None:

            conflict("Bid reservation ownership mismatch.")

        record = commitments_by_quote[quotation_id]

        if operation.state == "PENDING":

            if existing_frozen_anchor_id is not None:
                conflict("New unresolved reservation after freezing.")

            if expire_reservations:
                expire_unclaimed_reservation(
                    db,
                    context,
                    tender,
                    quotation,
                    record,
                    anchor,
                    operation,
                    now=now,
                )
            else:
                validate_expirable_reservation(
                    tender, quotation, record, anchor, operation, now=now,
                )

        else:

            validate_expirable_reservation(
                tender,
                quotation,
                record,
                anchor,
                operation,
                now=now,
                terminal=True,
            )

        expired_ids.add(quotation_id)

    if set(bid_anchors) - expired_ids != accepted_ids:

        conflict("Accepted bid evidence requires reconciliation.")

    if len(commitments_by_quote) > 5:

        conflict("Tender exceeds supported bid reservation limit.")

    bids = []
    sequences = set()

    for quotation in quotations:

        if quotation.status != "accepted":

            if (
                quotation.submitted_at is not None
                or quotation.submission_sequence is not None
            ):

                conflict("Inconsistent quotation submission state.")

            continue

        sequence = quotation.submission_sequence

        if (
            quotation.confirmed_by is None
            or quotation.submitted_at is None
            or not (
                tender.published_at
                <= quotation.submitted_at
                < tender.submission_deadline
            )
            or type(sequence) is not int
            or sequence < 1
            or sequence in sequences
        ):

            conflict("Invalid accepted quotation.")

        record = commitments_by_quote[quotation.id]
        anchor = bid_anchors[quotation.id]

        try:

            valid_commitment = (
                record.encoding_version == COMMITMENT_VERSION
                and record.commitment_hash == anchor.commitment
                and verify_commitment(
                    "bid",
                    record.payload,
                    record.private_salt,
                    record.commitment_hash,
                )
            )

        except (ValueError, TypeError, RecursionError):

            valid_commitment = False

        if not valid_commitment:

            conflict("Accepted bid commitment verification failed.")

        sequences.add(sequence)

        bids.append(
            AcceptedBid(
                quotation_id=quotation.id,
                submission_sequence=sequence,
                bid_commitment=record.commitment_hash,
            )
        )

    bids.sort(
        key=lambda bid: bid.submission_sequence
    )

    return ClosureSnapshot(
        tender_id=tender.id,
        rule_version=tender.rule_version,
        rule_commitment=tender.rule_commitment,
        bids=tuple(bids),
    )
