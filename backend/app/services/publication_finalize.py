
"""Internal tender publication finalization."""

from collections.abc import Callable
from dataclasses import dataclass
from datetime import datetime, timezone
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy import select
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
    BlockchainAnchor,
    BlockchainOperation,
)

from app.services.tender_service import (
    add_tender_audit,
)

from app.services.publication_service import (
    derive_publication_state,
)


@dataclass(frozen=True)
class PublishedTender:

    tender_id: UUID
    rule_version: int
    rule_commitment: str
    cardano_tx_id: str
    published_at: datetime


def finalize_tender_publication(
    db: Session,
    context: OrganizationContext,
    tender_id: UUID,
    expected_rule_version: int,
    *,
    build_rule_payload: Callable[[Session, Tender], dict],
) -> PublishedTender:

    """
    Finalize publication using stored verified anchor evidence.

    The payload builder must be the same trusted backend
    implementation used during commitment preparation.

    Never expose this function directly to the frontend
    or invoke it using fabricated blockchain evidence.
    """

    try:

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

        # Lock the owned tender.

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
        ):
            raise HTTPException(
                409,
                "Tender is not ready for publication.",
            )

        if tender.rule_version != expected_rule_version:

            raise HTTPException(
                409,
                "Tender revision conflict.",
            )

        if tender.submission_deadline <= datetime.now(
            timezone.utc
        ):
            raise HTTPException(
                409,
                "Tender submission deadline has passed.",
            )

        # Lock the rule anchor.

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

        # Validate the confirmed anchor.

        if (
            anchor.quotation_id is not None
            or anchor.commitment != tender.rule_commitment
            or anchor.encoding_version != COMMITMENT_VERSION
            or anchor.network != "preprod"
            or anchor.status != "confirmed"
            or anchor.confirmations < 2
            or not is_hash(anchor.cardano_tx_id)
            or anchor.confirmed_at is None
            or anchor.block_height is None
            or anchor.block_height < 1
        ):
            raise HTTPException(
                409,
                "Confirmed rule anchor required.",
            )

        # Lock the associated operation.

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

        # Validate the completed operation.

        if (
            operation.tender_id != tender.id
            or operation.anchor_id != anchor.id
            or operation.contract_id is not None
            or operation.operation_type != "anchor"
            or operation.state != "COMPLETED"

            or operation.cardano_tx_id
            != anchor.cardano_tx_id

            or operation.reported_tx_id
            != anchor.cardano_tx_id

            or operation.idempotency_key
            != f"anchor:rule:{anchor.commitment}"

            or operation.request_digest
            != expected_request_digest

            or operation.attempt_count != 1
            or operation.last_attempt_at is None
            or operation.completed_at is None
            or operation.error_code is not None
        ):
            raise HTTPException(
                409,
                "Blockchain operation is inconsistent.",
            )

        now = datetime.now(timezone.utc)

        if not (
            operation.last_attempt_at
            <= anchor.confirmed_at
            <= operation.completed_at
            <= now
        ):
            raise HTTPException(
                409,
                "Blockchain operation timestamps are inconsistent.",
            )

        # Verify the stored cryptographic commitment.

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

        # Rebuild the procurement rules from the
        # current locked tender and related records.

        try:

            current_payload = build_rule_payload(
                db,
                tender,
            )

            matching_payload = (
                type(current_payload) is dict

                and canonical(current_payload)
                == canonical(anchor.payload)
            )

        except (
            ValueError,
            TypeError,
            RecursionError,
        ):

            matching_payload = False

        if not matching_payload:

            raise HTTPException(
                409,
                "Current procurement rules differ from committed rules.",
            )

        # Verify publication state consistency.

        state = derive_publication_state(
            tender_status=tender.status,
            rule_commitment=tender.rule_commitment,
            published_at=tender.published_at,
            submission_deadline=tender.submission_deadline,
            anchor_commitment=anchor.commitment,
            anchor_status=anchor.status,
            anchor_network=anchor.network,
            anchor_tx_id=anchor.cardano_tx_id,
            anchor_confirmed_at=anchor.confirmed_at,
            confirmations=anchor.confirmations,
            operation_state=operation.state,
            operation_tx_id=operation.cardano_tx_id,
        )

        if state != "CONFIRMED_AWAITING_PUBLICATION":

            raise HTTPException(
                409,
                "Tender publication state is inconsistent.",
            )

        # Check deadline immediately before publication.

        published_at = datetime.now(timezone.utc)

        if tender.submission_deadline <= published_at:

            raise HTTPException(
                409,
                "Tender submission deadline has passed.",
            )

        # Finalize publication.

        tender.status = "published"

        tender.published_at = published_at

        add_tender_audit(
            db,
            context,
            tender,

            "TENDER_PUBLISHED",

            {
                "rule_version": tender.rule_version,

                "rule_commitment":
                    tender.rule_commitment,

                "anchor_id": str(anchor.id),

                "operation_id": str(operation.id),

                "cardano_tx_id":
                    anchor.cardano_tx_id,

                "published_at":
                    published_at.isoformat(),
            },
        )

        db.flush()

        result = PublishedTender(
            tender_id=tender.id,

            rule_version=tender.rule_version,

            rule_commitment=tender.rule_commitment,

            cardano_tx_id=anchor.cardano_tx_id,

            published_at=published_at,
        )

        db.commit()

        return result

    except Exception:

        db.rollback()

        raise
