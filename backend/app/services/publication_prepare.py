
"""Internal preparation only. No HTTP route or blockchain calls."""

from collections.abc import Callable
from dataclasses import dataclass
from datetime import datetime, timezone
import json
from uuid import UUID, uuid4

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.authorization import OrganizationContext

from app.core.commitments import (
    COMMITMENT_VERSION,
    canonical,
    commitment,
    new_salt,
    sha256,
)

from app.models import (
    BlockchainAnchor,
    BlockchainOperation,
    Tender,
)

from app.services.tender_service import (
    add_tender_audit,
    lock_owned_draft,
)


@dataclass(frozen=True)
class PreparedRuleAnchor:

    tender_id: UUID
    rule_version: int
    anchor_id: UUID
    operation_id: UUID
    commitment: str


def prepare_rule_anchor(
    db: Session,
    context: OrganizationContext,
    tender_id: UUID,
    expected_rule_version: int,
    *,
    build_rule_payload: Callable[[Session, Tender], dict],
) -> PreparedRuleAnchor:

    """
    Freeze an owned draft and persist one anchor intent atomically.

    The callback MUST be a trusted, read-only backend payload builder
    using the locked tender and its rows, with the final agreed schema.

    Never pass a client-supplied payload or use a synthetic builder
    on a live tender.

    A duplicate preparation returns 409; callers should query status.

    This function owns the transaction and must not call external services.
    """

    try:

        # Verify buyer authorization.

        if (
            context.role != "buyer"
            or context.organization_type != "buyer"
        ):
            raise HTTPException(
                403,
                "Buyer permissions required.",
            )

        # Verify tender revision.

        if (
            type(expected_rule_version) is not int
            or not 1 <= expected_rule_version <= 2147483647
        ):
            raise HTTPException(
                422,
                "Invalid tender revision.",
            )

        # Lock the owned tender.

        tender = lock_owned_draft(
            db,
            context,
            tender_id,
            expected_rule_version,
        )

        if tender.submission_deadline <= datetime.now(timezone.utc):

            raise HTTPException(
                409,
                "Tender submission deadline has passed.",
            )

        # Existing blockchain records on an uncommitted
        # draft require investigation.

        existing_anchor = db.execute(
            select(BlockchainAnchor.id)
            .where(
                BlockchainAnchor.tender_id == tender.id
            )
            .limit(1)
        ).first()

        existing_operation = db.execute(
            select(BlockchainOperation.id)
            .where(
                BlockchainOperation.tender_id == tender.id
            )
            .limit(1)
        ).first()

        if (
            existing_anchor is not None
            or existing_operation is not None
        ):
            raise HTTPException(
                409,
                "Existing blockchain records require reconciliation.",
            )

        # Build the trusted backend rule payload.

        try:

            raw_payload = build_rule_payload(
                db,
                tender,
            )

        except ValueError:

            raise HTTPException(
                422,
                "Unsupported or invalid procurement rules.",
            ) from None

        if (
            type(raw_payload) is not dict
            or raw_payload.get("tender_id") != str(tender.id)
        ):
            raise HTTPException(
                422,
                "Invalid backend rule payload.",
            )

        # Validate the payload and generate commitments.

        try:

            payload = json.loads(
                canonical(raw_payload)
            )

            salt = new_salt()

            digest = commitment(
                "rule",
                payload,
                salt,
            )

            request_digest = sha256(
                canonical({
                    "kind": "rule",
                    "digest": digest,
                }).encode("utf-8")
            )

        except (
            ValueError,
            TypeError,
            RecursionError,
        ) as exc:

            raise HTTPException(
                422,
                "Invalid backend rule payload.",
            ) from exc

        # Generate backend-controlled identifiers.

        anchor_id = uuid4()

        operation_id = uuid4()

        # Create pending blockchain anchor.

        anchor = BlockchainAnchor(
            id=anchor_id,
            tender_id=tender.id,
            quotation_id=None,

            kind="rule",
            commitment=digest,
            private_salt=salt,
            payload=payload,

            encoding_version=COMMITMENT_VERSION,

            network="preprod",
            status="pending",
            confirmations=0,
        )

        # Freeze the tender rules.

        tender.rule_commitment = digest

        db.add(anchor)

        db.flush()

        # Create pending blockchain operation.

        db.add(
            BlockchainOperation(
                id=operation_id,

                tender_id=tender.id,
                anchor_id=anchor_id,
                contract_id=None,

                operation_type="anchor",

                idempotency_key=f"anchor:rule:{digest}",

                request_digest=request_digest,

                state="PENDING",

                attempt_count=0,
            )
        )

        # Record preparation audit event.

        add_tender_audit(
            db,
            context,
            tender,
            "TENDER_RULE_ANCHOR_PREPARED",
            {
                "rule_version": tender.rule_version,
                "rule_commitment": digest,
                "anchor_id": str(anchor_id),
                "operation_id": str(operation_id),
            },
        )

        db.flush()

        # Recheck the deadline before committing.

        if tender.submission_deadline <= datetime.now(timezone.utc):

            raise HTTPException(
                409,
                "Tender submission deadline has passed.",
            )

        result = PreparedRuleAnchor(
            tender.id,
            tender.rule_version,
            anchor_id,
            operation_id,
            digest,
        )

        # Persist all preparation records atomically.

        db.commit()

        return result

    except Exception:

        db.rollback()

        raise
