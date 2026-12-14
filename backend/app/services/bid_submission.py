"""Supplier bid submission status and orchestration."""

import asyncio
import os

from datetime import datetime, timezone

from fastapi import HTTPException
from sqlalchemy import select

from app.core.commitments import (
    COMMITMENT_VERSION,
    MAX_SAFE_INTEGER,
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

from app.schemas.bid_submission import BidSubmissionStatus

from app.services.quotation_service import ensure_supplier

from app.services.bid_expiry import (
    validate_expirable_reservation,
    EXPIRY_CODE,
)


from app.services.bid_expiry import (
    validate_expirable_reservation,
    EXPIRY_CODE,
)


from app.services.bid_prepare import (
    PreparedBid,
    BID_PAYLOAD_VERSION,
    RULE_PAYLOAD_VERSION,
    prepare_bid,
    require,
)

from app.services.bid_execution import (
    execute_prepared_bid,
    record_bid_transaction,
    finalize_bid,
    validate_receipt,
)

from app.services.publication_orchestrator import (
    run_database_phase,
)

from app.services.publication_recovery import (
    select_recovery_candidate,
)

from app.services.tender_closure import (
    validate_anchor_operation,
)


def ensure_submission_enabled():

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


def read_submission(db, context, quotation_id):

    ensure_supplier(context)

    rows = db.execute(
        select(
            Quotation,
            Tender,
            BidCommitment,
            BlockchainAnchor,
            BlockchainOperation,
        )
        .join(Tender, Tender.id == Quotation.tender_id)
        .outerjoin(
            BidCommitment,
            BidCommitment.quotation_id == Quotation.id,
        )
        .outerjoin(
            BlockchainAnchor,
            BlockchainAnchor.quotation_id == Quotation.id,
        )
        .outerjoin(
            BlockchainOperation,
            BlockchainOperation.anchor_id
            == BlockchainAnchor.id,
        )
        .where(
            Quotation.id == quotation_id,
            Quotation.supplier_organization_id
            == context.organization_id,
        )
    ).all()

    if not rows:
        raise HTTPException(404, "Quotation not found.")

    quote, tender, record, anchor, operation = rows[0]

    expired = (
        datetime.now(timezone.utc)
        >= tender.submission_deadline
    )

    base = BidSubmissionStatus(
        quotation_id=quote.id,
        tender_id=tender.id,
        status=quote.status,
        submission_state="INCONSISTENT",
        is_confirmed=quote.confirmed_by is not None,
        deadline_passed=expired,
        quotation_updated_at=quote.updated_at,
    )

    if len(rows) != 1:
        return base, None, None

    if all(
        value is None
        for value in (record, anchor, operation)
    ):

        if (
            quote.status == "draft"
            and quote.submitted_at is None
            and quote.submission_sequence is None
        ):

            state = (
                "EXPIRED"
                if expired or tender.status != "published"
                else "NOT_STARTED"
            )

            return base.model_copy(
                update={"submission_state": state}
            ), None, None

        return base, None, None

    if any(
        value is None
        for value in (record, anchor, operation)
    ):
        return base, None, None

    try:

        payload = record.payload

        require(
            type(payload) is dict
            and is_hash(record.private_salt)
            and is_hash(record.commitment_hash)
            and record.encoding_version
            == COMMITMENT_VERSION
            and verify_commitment(
                "bid",
                payload,
                record.private_salt,
                record.commitment_hash,
            ),
            "Invalid private bid commitment.",
        )

        sequence = payload.get("submission_sequence")

        requested = datetime.fromisoformat(
            payload["submission_requested_at"]
            .replace("Z", "+00:00")
        )

        require(
            payload.get("payload_version")
            == BID_PAYLOAD_VERSION
            and payload.get("bid_id") == str(quote.id)
            and payload.get("tender_id") == str(tender.id)
            and payload.get("supplier_id")
            == str(quote.supplier_organization_id)
            and payload.get("rule_version")
            == tender.rule_version
            and payload.get("rule_commitment")
            == tender.rule_commitment
            and is_hash(tender.rule_commitment)
            and quote.confirmed_by is not None
            and type(sequence) is int
            and 1 <= sequence <= MAX_SAFE_INTEGER
            and requested.utcoffset() is not None
            and tender.published_at is not None
            and tender.published_at <= requested
            < tender.submission_deadline,
            "Invalid committed bid identity.",
        )

        digest = record.commitment_hash

        require(
            anchor.kind == "bid"
            and anchor.tender_id == tender.id
            and anchor.commitment == digest
            and anchor.network == "preprod"
            and anchor.encoding_version
            == COMMITMENT_VERSION
            and operation.tender_id == tender.id
            and operation.contract_id is None
            and operation.operation_type == "anchor"
            and operation.idempotency_key
            == f"anchor:bid:{digest}"
            and operation.request_digest == sha256(
                canonical({
                    "kind": "bid",
                    "digest": digest,
                }).encode("utf-8")
            ),
            "Invalid blockchain operation.",
        )

        prepared = PreparedBid(
            tender_id=tender.id,
            quotation_id=quote.id,
            anchor_id=anchor.id,
            operation_id=operation.id,
            commitment=digest,
            submission_sequence=sequence,
        )

        if (
            operation.state == "FAILED"
            and operation.error_code == EXPIRY_CODE
        ):

            validate_expirable_reservation(
                tender,
                quote,
                record,
                anchor,
                operation,
                now=datetime.now(timezone.utc),
                terminal=True,
            )

            return base.model_copy(update={
                "submission_state": "EXPIRED",
                "bid_commitment": digest,
            }), None, None

        if (
            operation.state == "FAILED"
            and operation.error_code == EXPIRY_CODE
        ):

            validate_expirable_reservation(
                tender,
                quote,
                record,
                anchor,
                operation,
                now=datetime.now(timezone.utc),
                terminal=True,
            )

            return base.model_copy(update={
                "submission_state": "EXPIRED",
                "bid_commitment": digest,
            }), None, None

        if quote.status == "accepted":

            validate_anchor_operation(
                anchor, operation, tender.id
            )

            require(
                quote.submitted_at == requested
                and quote.submission_sequence == sequence
                and anchor.explorer_url == (
                    "https://preprod.cardanoscan.io/transaction/"
                    + anchor.cardano_tx_id
                ),
                "Accepted bid evidence mismatch.",
            )

            return base.model_copy(update={
                "submission_state": "ACCEPTED",
                "bid_commitment": digest,
                "submission_sequence": sequence,
                "submitted_at": requested,
                "cardano_tx_id": anchor.cardano_tx_id,
                "confirmations": anchor.confirmations,
                "explorer_url": anchor.explorer_url,
            }), None, None

        require(
            quote.status == "draft"
            and quote.submitted_at is None
            and quote.submission_sequence is None
            and tender.status == "published"
            and tender.closed_at is None
            and tender.frozen_bid_set is None
            and anchor.status == "pending"
            and anchor.cardano_tx_id is None
            and anchor.confirmations == 0
            and anchor.confirmed_at is None
            and operation.cardano_tx_id is None
            and operation.completed_at is None
            and operation.error_code is None,
            "Invalid pending bid state.",
        )

        if (
            operation.state == "PENDING"
            and operation.attempt_count == 0
            and operation.last_attempt_at is None
            and operation.reported_tx_id is None
        ):

            state = "EXPIRED" if expired else "PENDING"

        elif (
            operation.state == "RECONCILIATION_REQUIRED"
            and operation.attempt_count == 1
            and operation.last_attempt_at is not None
            and requested <= operation.last_attempt_at
            < tender.submission_deadline
            and (
                operation.reported_tx_id is None
                or is_hash(operation.reported_tx_id)
            )
        ):

            state = "RECONCILIATION_REQUIRED"

        else:

            return base, None, None

        return base.model_copy(update={
            "submission_state": state,
            "bid_commitment": digest,
        }), prepared, operation.reported_tx_id

    except (
        HTTPException,
        ValueError,
        TypeError,
        KeyError,
        AttributeError,
        RecursionError,
    ):

        return base, None, None


def get_submission_status(db, context, quotation_id):

    status, _, _ = read_submission(
        db, context, quotation_id
    )

    return status


async def recover_bid(
    context, prepared, transaction_id, *,
    cardano, storage,
):

    if transaction_id is None:

        evidence = await cardano.get_anchor_operation(
            kind="bid",
            digest=prepared.commitment,
        )

        transaction_id = select_recovery_candidate(
            evidence,
            prepared.commitment,
            kind="bid",
        )

    receipt = await cardano.verify_anchor(
        tx_hash=transaction_id,
        kind="bid",
        digest=prepared.commitment,
    )

    receipt = validate_receipt(receipt, prepared)

    require(
        receipt.cardano_tx_id == transaction_id,
        "Recovered transaction mismatch.",
    )

    await asyncio.to_thread(
        run_database_phase,
        record_bid_transaction,
        context,
        prepared,
        transaction_id,
        storage=storage,
    )

    await asyncio.to_thread(
        run_database_phase,
        finalize_bid,
        context,
        prepared,
        receipt,
        storage=storage,
    )


async def dispatch_bid_submission(
    context, quotation_id, expected_updated_at, *,
    cardano, storage,
):

    status, prepared, transaction_id = (
        await asyncio.to_thread(
            run_database_phase,
            read_submission,
            context,
            quotation_id,
        )
    )

    state = status.submission_state

    if state == "ACCEPTED":
        return status

    require(
        status.quotation_updated_at
        == expected_updated_at,
        "Quotation changed. Reload before submitting.",
    )

    require(
        status.is_confirmed,
        "Quotation must be confirmed first.",
    )

    ensure_submission_enabled()

    if state == "NOT_STARTED":

        health = await cardano.health()

        if health.busy:
            raise HTTPException(
                503, "Cardano service is currently busy."
            )

        prepared = await asyncio.to_thread(
            run_database_phase,
            prepare_bid,
            context,
            quotation_id,
            expected_updated_at,
            storage=storage,
        )

        await execute_prepared_bid(
            context,
            prepared,
            cardano=cardano,
            storage=storage,
        )

    elif state == "PENDING":

        await execute_prepared_bid(
            context,
            prepared,
            cardano=cardano,
            storage=storage,
        )

    elif state == "RECONCILIATION_REQUIRED":

        await recover_bid(
            context,
            prepared,
            transaction_id,
            cardano=cardano,
            storage=storage,
        )

    else:

        raise HTTPException(
            409,
            "Submission state requires review.",
        )

    result = await asyncio.to_thread(
        run_database_phase,
        get_submission_status,
        context,
        quotation_id,
    )

    require(
        result.submission_state == "ACCEPTED",
        "Submission not finalized. Refresh status.",
    )

    return result
