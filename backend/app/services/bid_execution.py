"""Protected execution and acceptance of prepared bids."""

import asyncio
import os

from datetime import datetime, timedelta, timezone

from sqlalchemy import select

from fastapi import HTTPException

from app.core.commitments import (
    COMMITMENT_VERSION,
    canonical,
    is_hash,
    sha256,
    verify_commitment,
)

from app.models import (
    Tender,
    TenderItem,
    Quotation,
    QuotationItem,
    BidCommitment,
    BlockchainAnchor,
    BlockchainOperation,
    AuditLog,
)

from app.integrations.cardano.schemas import AnchorReceipt

from app.services.quotation_service import ensure_supplier

from app.services.publication_orchestrator import (
    run_database_phase,
)

from app.services.bid_prepare import (
    PreparedBid,
    BID_PAYLOAD_VERSION,
    RULE_PAYLOAD_VERSION,
    build_bid_payload,
    load_confirmation_evidence,
    require,
)


def audit(db, context, prepared, event, details):

    db.add(
        AuditLog(
            actor_id=context.user_id,
            actor_organization_id=context.organization_id,
            actor_role="supplier",
            tender_id=prepared.tender_id,
            quotation_id=prepared.quotation_id,
            resource_type="quotation",
            resource_id=prepared.quotation_id,
            event_type=event,
            outcome="success",
            verification_source="backend",
            event_details=details,
        )
    )


def lock_bid_records(db, context, prepared, storage):

    ensure_supplier(context)

    require(
        isinstance(prepared, PreparedBid),
        "Invalid prepared bid.",
    )

    # Maintain tender-before-quotation lock ordering.

    tender = db.execute(
        select(Tender)
        .where(Tender.id == prepared.tender_id)
        .with_for_update()
        .execution_options(populate_existing=True)
    ).scalar_one_or_none()

    if tender is None:
        raise HTTPException(404, "Tender not found.")

    quote = db.execute(
        select(Quotation)
        .where(
            Quotation.id == prepared.quotation_id,
            Quotation.tender_id == tender.id,
            Quotation.supplier_organization_id
            == context.organization_id,
        )
        .with_for_update()
        .execution_options(populate_existing=True)
    ).scalar_one_or_none()

    if quote is None:
        raise HTTPException(404, "Quotation not found.")

    require(
        tender.status == "published"
        and tender.published_at is not None
        and tender.closed_at is None
        and tender.frozen_bid_set is None
        and is_hash(tender.rule_commitment),
        "Tender submission state is inconsistent.",
    )

    require(
        quote.status == "draft"
        and quote.confirmed_by is not None
        and quote.submitted_at is None
        and quote.submission_sequence is None,
        "Confirmed draft quotation required.",
    )

    record = db.execute(
        select(BidCommitment)
        .where(
            BidCommitment.quotation_id == quote.id
        )
        .execution_options(populate_existing=True)
    ).scalar_one_or_none()

    require(
        record is not None
        and record.encoding_version == COMMITMENT_VERSION
        and record.commitment_hash == prepared.commitment
        and is_hash(record.private_salt)
        and type(record.payload) is dict,
        "Private bid commitment unavailable.",
    )

    payload = record.payload

    require(
        payload.get("payload_version") == BID_PAYLOAD_VERSION
        and payload.get("bid_id") == str(quote.id)
        and payload.get("tender_id") == str(tender.id)
        and payload.get("supplier_id")
        == str(quote.supplier_organization_id)
        and payload.get("rule_commitment")
        == tender.rule_commitment
        and payload.get("rule_version") == tender.rule_version
        and payload.get("submission_sequence")
        == prepared.submission_sequence
        and verify_commitment(
            "bid",
            payload,
            record.private_salt,
            record.commitment_hash,
        ),
        "Stored bid commitment mismatch.",
    )

    try:

        requested_at = datetime.fromisoformat(
            payload["submission_requested_at"]
            .replace("Z", "+00:00")
        )

    except (ValueError, TypeError, KeyError, AttributeError):

        raise HTTPException(
            409,
            "Invalid committed submission timestamp.",
        ) from None

    # Rebuild from the actual confirmed quotation.

    evidence = load_confirmation_evidence(
        db,
        quote,
        tender,
        storage,
    )

    items = db.execute(
        select(QuotationItem)
        .where(QuotationItem.quotation_id == quote.id)
        .order_by(QuotationItem.position)
        .with_for_update()
    ).scalars().all()

    tender_item_ids = set(
        db.execute(
            select(TenderItem.id).where(
                TenderItem.tender_id == tender.id
            )
        ).scalars().all()
    )

    rebuilt = build_bid_payload(
        tender,
        quote,
        items,
        tender_item_ids,
        evidence=evidence,
        submission_sequence=prepared.submission_sequence,
        requested_at=requested_at,
    )

    require(
        canonical(rebuilt) == canonical(payload),
        "Confirmed quotation no longer matches commitment.",
    )

    anchors = db.execute(
        select(BlockchainAnchor)
        .where(
            BlockchainAnchor.quotation_id == quote.id
        )
        .with_for_update()
    ).scalars().all()

    require(
        len(anchors) == 1,
        "Unique bid anchor required.",
    )

    anchor = anchors[0]

    require(
        anchor.id == prepared.anchor_id
        and anchor.tender_id == tender.id
        and anchor.kind == "bid"
        and anchor.commitment == prepared.commitment
        and anchor.encoding_version == COMMITMENT_VERSION
        and anchor.network == "preprod"
        and anchor.status == "pending"
        and anchor.cardano_tx_id is None
        and anchor.confirmed_at is None
        and anchor.confirmations == 0,
        "Pending bid anchor is inconsistent.",
    )

    operations = db.execute(
        select(BlockchainOperation)
        .where(
            BlockchainOperation.anchor_id == anchor.id
        )
        .with_for_update()
    ).scalars().all()

    require(
        len(operations) == 1,
        "Unique bid operation required.",
    )

    operation = operations[0]

    require(
        operation.id == prepared.operation_id
        and operation.tender_id == tender.id
        and operation.contract_id is None
        and operation.operation_type == "anchor"
        and operation.idempotency_key
        == f"anchor:bid:{prepared.commitment}"
        and operation.request_digest == sha256(
            canonical({
                "kind": "bid",
                "digest": prepared.commitment,
            }).encode("utf-8")
        )
        and operation.cardano_tx_id is None
        and operation.completed_at is None
        and operation.error_code is None,
        "Bid operation fingerprint mismatch.",
    )

    return tender, quote, anchor, operation, requested_at


def claim_bid(db, context, prepared, *, storage):

    try:

        ensure_supplier(context)

        if (
            os.environ.get(
                "FAIRTENDER_APPROVED_RULE_PAYLOAD_VERSION"
            ) != RULE_PAYLOAD_VERSION
            or os.environ.get(
                "FAIRTENDER_APPROVED_BID_PAYLOAD_VERSION"
            ) != BID_PAYLOAD_VERSION
        ):
            raise HTTPException(
                503,
                "Bid submission is not enabled.",
            )

        tender, quote, anchor, operation, requested = (
            lock_bid_records(
                db, context, prepared, storage
            )
        )

        require(
            operation.state == "PENDING"
            and operation.attempt_count == 0
            and operation.last_attempt_at is None
            and operation.reported_tx_id is None,
            "Bid operation already attempted.",
        )

        now = datetime.now(timezone.utc)

        require(
            requested <= now < tender.submission_deadline,
            "Tender submission deadline has passed.",
        )

        operation.state = "RECONCILIATION_REQUIRED"
        operation.attempt_count = 1
        operation.last_attempt_at = now

        audit(
            db,
            context,
            prepared,
            "BID_ANCHOR_EXECUTION_CLAIMED",
            {
                "operation_id": str(operation.id),
                "bid_commitment": prepared.commitment,
                "attempt_count": 1,
            },
        )

        db.flush()

        require(
            datetime.now(timezone.utc)
            < tender.submission_deadline,
            "Tender submission deadline has passed.",
        )

        db.commit()

        return prepared

    except Exception:

        db.rollback()
        raise


def require_claimed(tender, operation, requested):

    require(
        operation.state == "RECONCILIATION_REQUIRED"
        and operation.attempt_count == 1
        and operation.last_attempt_at is not None
        and requested <= operation.last_attempt_at
        < tender.submission_deadline,
        "Bid execution requires reconciliation.",
    )


def record_bid_transaction(
    db, context, prepared, tx_id, *, storage
):

    try:

        require(
            is_hash(tx_id),
            "Invalid transaction identifier.",
        )

        tender, quote, anchor, operation, requested = (
            lock_bid_records(
                db, context, prepared, storage
            )
        )

        require_claimed(
            tender, operation, requested
        )

        require(
            operation.reported_tx_id in (None, tx_id),
            "Conflicting bid transaction identifier.",
        )

        if operation.reported_tx_id is None:

            operation.reported_tx_id = tx_id

            audit(
                db,
                context,
                prepared,
                "BID_TRANSACTION_REPORTED",
                {
                    "operation_id": str(operation.id),
                    "reported_tx_id": tx_id,
                },
            )

        db.commit()

    except Exception:

        db.rollback()
        raise


def validate_receipt(receipt, prepared):

    receipt = AnchorReceipt.model_validate(
        receipt.model_dump()
    )

    require(
        receipt.kind == "bid"
        and receipt.network == "preprod"
        and receipt.commitment == prepared.commitment
        and receipt.confirmations <= 2147483647,
        "Bid anchor receipt mismatch.",
    )

    return receipt


def finalize_bid(
    db, context, prepared, receipt, *, storage
):

    """Accept only a trusted independently verified receipt."""

    try:

        receipt = validate_receipt(
            receipt, prepared
        )

        tender, quote, anchor, operation, requested = (
            lock_bid_records(
                db, context, prepared, storage
            )
        )

        require_claimed(
            tender, operation, requested
        )

        require(
            operation.reported_tx_id
            == receipt.cardano_tx_id,
            "Verified transaction mismatch.",
        )

        now = datetime.now(timezone.utc)

        anchor.status = "confirmed"
        anchor.cardano_tx_id = receipt.cardano_tx_id
        anchor.confirmations = receipt.confirmations
        anchor.block_height = receipt.block_height
        anchor.explorer_url = receipt.explorer
        anchor.confirmed_at = now

        operation.state = "COMPLETED"
        operation.cardano_tx_id = receipt.cardano_tx_id
        operation.completed_at = now

        # Provisional reservation-time submission policy.

        quote.status = "accepted"
        quote.submission_sequence = (
            prepared.submission_sequence
        )
        quote.submitted_at = requested

        quote.updated_at = max(
            now,
            quote.updated_at + timedelta(microseconds=1),
        )

        audit(
            db,
            context,
            prepared,
            "BID_ACCEPTED",
            {
                "operation_id": str(operation.id),
                "bid_commitment": prepared.commitment,
                "submission_sequence":
                    prepared.submission_sequence,
                "cardano_tx_id": receipt.cardano_tx_id,
                "confirmations": receipt.confirmations,
                "submitted_at": requested.isoformat(),
            },
        )

        result = {
            "quotation_id": str(quote.id),
            "status": "accepted",
            "bid_commitment": prepared.commitment,
            "cardano_tx_id": receipt.cardano_tx_id,
            "confirmations": receipt.confirmations,
            "submission_sequence":
                prepared.submission_sequence,
            "submitted_at": requested.isoformat(),
            "explorer_url": receipt.explorer,
        }

        # Persist acceptance and verified anchor together.

        db.flush()
        db.commit()

        return result

    except Exception:

        db.rollback()
        raise


async def execute_prepared_bid(
    context, prepared, *, cardano, storage
):

    """Execute an untouched prepared operation exactly once."""

    ensure_supplier(context)

    health = await cardano.health()

    if health.busy:
        raise HTTPException(
            503,
            "Cardano service is currently busy.",
        )

    claimed = await asyncio.to_thread(
        run_database_phase,
        claim_bid,
        context,
        prepared,
        storage=storage,
    )

    require(
        claimed == prepared,
        "Bid execution claim mismatch.",
    )

    # No database session is held during network I/O.

    submitted = await cardano.create_anchor(
        kind="bid",
        digest=prepared.commitment,
    )

    submitted = validate_receipt(
        submitted, prepared
    )

    await asyncio.to_thread(
        run_database_phase,
        record_bid_transaction,
        context,
        prepared,
        submitted.cardano_tx_id,
        storage=storage,
    )

    verified = await cardano.verify_anchor(
        tx_hash=submitted.cardano_tx_id,
        kind="bid",
        digest=prepared.commitment,
    )

    verified = validate_receipt(
        verified, prepared
    )

    require(
        verified.cardano_tx_id
        == submitted.cardano_tx_id,
        "Independent verification transaction mismatch.",
    )

    return await asyncio.to_thread(
        run_database_phase,
        finalize_bid,
        context,
        prepared,
        verified,
        storage=storage,
    )
