"""Safe expiration of never-attempted bid reservations."""

from datetime import datetime, timedelta, timezone

from fastapi import HTTPException

from app.core.commitments import (
    COMMITMENT_VERSION,
    canonical,
    is_hash,
    sha256,
    verify_commitment,
)

from app.models import AuditLog


EXPIRY_CODE = "EXPIRED_UNCLAIMED"


def require(condition):

    if not condition:

        raise HTTPException(
            409,
            "Bid reservation requires reconciliation.",
        )


def validate_expirable_reservation(
    tender,
    quote,
    record,
    anchor,
    operation,
    *,
    now,
    terminal=False,
):

    require(
        tender.submission_deadline <= now
        and quote.tender_id == tender.id
        and quote.confirmed_by is not None
        and quote.submitted_at is None
        and quote.submission_sequence is None
    )

    require(
        record.quotation_id == quote.id
        and record.encoding_version
        == COMMITMENT_VERSION
        and is_hash(record.commitment_hash)
        and is_hash(record.private_salt)
        and type(record.payload) is dict
    )

    payload = record.payload

    try:

        requested = datetime.fromisoformat(
            payload["submission_requested_at"]
            .replace("Z", "+00:00")
        )

        valid_commitment = (
            payload.get("payload_version")
            == "FairTender/bid/draft-1"
            and payload.get("bid_id") == str(quote.id)
            and payload.get("tender_id") == str(tender.id)
            and payload.get("supplier_id")
            == str(quote.supplier_organization_id)
            and payload.get("rule_commitment")
            == tender.rule_commitment
            and payload.get("rule_version")
            == tender.rule_version
            and type(payload.get("submission_sequence"))
            is int
            and 1 <= payload["submission_sequence"] <= 5
            and requested.utcoffset() is not None
            and tender.published_at <= requested
            < tender.submission_deadline
            and verify_commitment(
                "bid",
                payload,
                record.private_salt,
                record.commitment_hash,
            )
        )

    except (
        ValueError,
        TypeError,
        AttributeError,
        KeyError,
        RecursionError,
    ):

        valid_commitment = False

    require(valid_commitment)

    require(
        anchor.tender_id == tender.id
        and anchor.quotation_id == quote.id
        and anchor.kind == "bid"
        and anchor.network == "preprod"
        and anchor.encoding_version
        == COMMITMENT_VERSION
        and anchor.commitment
        == record.commitment_hash
        and anchor.cardano_tx_id is None
        and anchor.confirmed_at is None
        and anchor.confirmations == 0
        and anchor.block_height is None
        and anchor.explorer_url is None
    )

    require(
        operation.tender_id == tender.id
        and operation.anchor_id == anchor.id
        and operation.contract_id is None
        and operation.operation_type == "anchor"
        and operation.attempt_count == 0
        and operation.last_attempt_at is None
        and operation.reported_tx_id is None
        and operation.cardano_tx_id is None
        and operation.idempotency_key
        == f"anchor:bid:{anchor.commitment}"
        and operation.request_digest == sha256(
            canonical({
                "kind": "bid",
                "digest": anchor.commitment,
            }).encode("utf-8")
        )
    )

    if terminal:

        require(
            quote.status == "cancelled"
            and anchor.status == "failed"
            and operation.state == "FAILED"
            and operation.error_code == EXPIRY_CODE
            and operation.completed_at is not None
            and operation.completed_at
            >= tender.submission_deadline
        )

    else:

        require(
            quote.status == "draft"
            and anchor.status == "pending"
            and operation.state == "PENDING"
            and operation.error_code is None
            and operation.completed_at is None
        )


def expire_unclaimed_reservation(
    db,
    context,
    tender,
    quote,
    record,
    anchor,
    operation,
    *,
    now,
):

    """Caller must hold all relevant procurement locks."""

    require(
        context.role == "buyer"
        and context.organization_type == "buyer"
        and tender.buyer_organization_id
        == context.organization_id
    )

    validate_expirable_reservation(
        tender,
        quote,
        record,
        anchor,
        operation,
        now=now,
    )

    quote.status = "cancelled"

    quote.updated_at = max(
        now,
        quote.updated_at + timedelta(microseconds=1),
    )

    anchor.status = "failed"

    operation.state = "FAILED"
    operation.error_code = EXPIRY_CODE
    operation.completed_at = now

    db.add(
        AuditLog(
            actor_id=context.user_id,
            actor_organization_id=context.organization_id,
            actor_role="buyer",
            tender_id=tender.id,
            quotation_id=quote.id,
            resource_type="quotation",
            resource_id=quote.id,
            event_type="BID_RESERVATION_EXPIRED",
            outcome="success",
            verification_source="backend",
            event_details={
                "operation_id": str(operation.id),
                "bid_commitment": anchor.commitment,
                "reason": EXPIRY_CODE,
                "attempt_count": 0,
            },
        )
    )
