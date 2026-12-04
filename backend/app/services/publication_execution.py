
"""Internal execution protection for prepared rule anchors."""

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


@dataclass(frozen=True)
class ClaimedRuleAnchor:

    tender_id: UUID
    anchor_id: UUID
    operation_id: UUID
    kind: str
    digest: str
    attempt_count: int


def claim_rule_anchor(
    db: Session,
    context: OrganizationContext,
    tender_id: UUID,
    operation_id: UUID,
) -> ClaimedRuleAnchor:

    """
    Claim a prepared rule anchor exactly once.

    This function does not contact Cardano.

    Persist an uncertain execution state before allowing
    an external transaction request.

    Recovery must reconcile the original operation,
    rather than blindly attempting another submission.
    """

    try:

        # Verify authorization.

        if (
            context.role != "buyer"
            or context.organization_type != "buyer"
        ):

            raise HTTPException(
                403,
                "Buyer permissions required.",
            )

        # Lock the tender first.

        tender = db.execute(
            select(Tender)
            .where(
                Tender.id == tender_id,
                Tender.buyer_organization_id
                == context.organization_id,
            )
            .with_for_update()
            .execution_options(
                populate_existing=True
            )
        ).scalar_one_or_none()

        if tender is None:

            raise HTTPException(
                404,
                "Tender not found.",
            )

        # Validate the prepared tender.

        if (
            tender.status != "draft"
            or tender.published_at is not None
            or tender.frozen_bid_set is not None
            or not is_hash(tender.rule_commitment)
        ):

            raise HTTPException(
                409,
                "Tender is not ready for rule anchoring.",
            )

        if tender.submission_deadline <= datetime.now(
            timezone.utc
        ):

            raise HTTPException(
                409,
                "Tender submission deadline has passed.",
            )

        # Lock the matching rule anchor.

        anchors = db.execute(
            select(BlockchainAnchor)
            .where(
                BlockchainAnchor.tender_id
                == tender.id,

                BlockchainAnchor.kind == "rule",
            )
            .with_for_update()
            .execution_options(
                populate_existing=True
            )
        ).scalars().all()

        if len(anchors) != 1:

            raise HTTPException(
                409,
                "Rule anchor records require reconciliation.",
            )

        anchor = anchors[0]

        # Validate anchor consistency.

        if (
            anchor.quotation_id is not None

            or anchor.commitment
            != tender.rule_commitment

            or anchor.encoding_version
            != COMMITMENT_VERSION

            or anchor.network != "preprod"

            or anchor.status != "pending"

            or anchor.confirmations != 0

            or anchor.cardano_tx_id is not None

            or anchor.confirmed_at is not None
        ):

            raise HTTPException(
                409,
                "Rule anchor is inconsistent.",
            )

        # Validate the stored private commitment.

        try:

            valid_payload = (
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

            valid_payload = False

        if not valid_payload:

            raise HTTPException(
                409,
                "Stored commitment verification failed.",
            )

        # Lock the operation linked to the anchor.

        operations = db.execute(
            select(BlockchainOperation)
            .where(
                BlockchainOperation.anchor_id
                == anchor.id
            )
            .with_for_update()
            .execution_options(
                populate_existing=True
            )
        ).scalars().all()

        if len(operations) != 1:

            raise HTTPException(
                409,
                "Blockchain operation records require reconciliation.",
            )

        operation = operations[0]

        # Validate operation identity and ownership.

        if (
            operation.id != operation_id

            or operation.tender_id != tender.id

            or operation.contract_id is not None

            or operation.operation_type != "anchor"

            or operation.anchor_id != anchor.id
        ):

            raise HTTPException(
                409,
                "Blockchain operation is inconsistent.",
            )

        # Validate the original request fingerprint.

        expected_key = (
            f"anchor:rule:{anchor.commitment}"
        )

        expected_digest = sha256(
            canonical({
                "kind": "rule",
                "digest": anchor.commitment,
            }).encode("utf-8")
        )

        if (
            operation.idempotency_key
            != expected_key

            or operation.request_digest
            != expected_digest
        ):

            raise HTTPException(
                409,
                "Blockchain request fingerprint mismatch.",
            )

        # Only an untouched operation may be claimed.

        if (
            operation.state != "PENDING"

            or operation.attempt_count != 0

            or operation.last_attempt_at is not None

            or operation.cardano_tx_id is not None

            or operation.reported_tx_id is not None

            or operation.completed_at is not None

            or operation.error_code is not None
        ):

            raise HTTPException(
                409,
                "Operation already attempted or requires reconciliation.",
            )

        now = datetime.now(timezone.utc)

        if tender.submission_deadline <= now:

            raise HTTPException(
                409,
                "Tender submission deadline has passed.",
            )

        # Persist execution intent before external I/O.

        operation.state = "RECONCILIATION_REQUIRED"

        operation.attempt_count = 1

        operation.last_attempt_at = now

        add_tender_audit(
            db,
            context,
            tender,

            "TENDER_RULE_ANCHOR_EXECUTION_CLAIMED",

            {
                "anchor_id": str(anchor.id),

                "operation_id": str(operation.id),

                "rule_commitment": anchor.commitment,

                "attempt_count": 1,
            },
        )

        db.flush()

        # Return only the information needed by
        # the blockchain transport adapter.

        result = ClaimedRuleAnchor(
            tender_id=tender.id,

            anchor_id=anchor.id,

            operation_id=operation.id,

            kind="rule",

            digest=anchor.commitment,

            attempt_count=1,
        )

        # Release database locks before external calls.

        db.commit()

        return result

    except Exception:

        db.rollback()

        raise
