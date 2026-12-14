"""Protected execution and recovery of frozen bid-set anchors."""

import asyncio
from dataclasses import replace
from datetime import datetime, timezone

from fastapi import HTTPException
from sqlalchemy import select

from app.core.commitments import (
    COMMITMENT_VERSION, canonical, is_hash, sha256, verify_commitment,
)
from app.models import (
    Tender, Quotation, BidCommitment, BlockchainAnchor,
    BlockchainOperation, AuditLog,
)
from app.integrations.cardano.schemas import AnchorReceipt
from app.services.bid_prepare import BID_PAYLOAD_VERSION, require
from app.services.bid_submission import ensure_submission_enabled
from app.services.rule_payload import build_draft_rule_payload, serialize_deadline
from app.services.tender_closure import (
    lock_closure_snapshot, validate_tender_closure_state,
)
from app.services.frozen_prepare import PreparedFrozenSet, build_frozen_payload
from app.services.publication_orchestrator import run_database_phase
from app.services.publication_recovery import select_recovery_candidate


def audit(db, context, prepared, event, outcome, **details):
    db.add(AuditLog(
        actor_id=context.user_id,
        actor_organization_id=context.organization_id,
        actor_role="buyer",
        tender_id=prepared.tender_id,
        resource_type="tender",
        resource_id=prepared.tender_id,
        event_type=event,
        outcome=outcome,
        verification_source="backend",
        event_details={
            "operation_id": str(prepared.operation_id),
            "frozen_bid_set": prepared.commitment,
            "bid_count": prepared.bid_count,
            **details,
        },
    ))


def lock_frozen_records(db, context, tender_id, expected_rule_version):
    if context.role != "buyer" or context.organization_type != "buyer":
        raise HTTPException(403, "Buyer permissions required.")

    if type(expected_rule_version) is not int or not 1 <= expected_rule_version <= 2147483647:
        raise HTTPException(422, "Invalid tender revision.")

    tender = db.execute(
        select(Tender).where(
            Tender.id == tender_id,
            Tender.buyer_organization_id == context.organization_id,
        ).with_for_update().execution_options(populate_existing=True)
    ).scalar_one_or_none()

    if tender is None:
        raise HTTPException(404, "Tender not found.")

    validate_tender_closure_state(
        tender, expected_rule_version, now=datetime.now(timezone.utc),
    )

    rows = db.execute(
        select(BlockchainAnchor, BlockchainOperation).join(
            BlockchainOperation,
            BlockchainOperation.anchor_id == BlockchainAnchor.id,
        ).where(
            BlockchainAnchor.tender_id == tender.id,
            BlockchainAnchor.kind == "frozen",
        ).with_for_update().execution_options(populate_existing=True)
    ).all()

    require(len(rows) == 1, "Unique frozen operation required.")
    anchor, operation = rows[0]

    require(
        anchor.quotation_id is None
        and anchor.network == "preprod"
        and anchor.encoding_version == COMMITMENT_VERSION
        and anchor.status == "pending"
        and anchor.cardano_tx_id is None
        and anchor.confirmations == 0
        and anchor.confirmed_at is None
        and anchor.block_height is None
        and anchor.explorer_url is None
        and is_hash(anchor.commitment)
        and is_hash(anchor.private_salt)
        and type(anchor.payload) is dict,
        "Invalid frozen anchor.",
    )
    require(
        operation.tender_id == tender.id
        and operation.anchor_id == anchor.id
        and operation.contract_id is None
        and operation.operation_type == "anchor"
        and operation.idempotency_key == f"anchor:frozen:{anchor.commitment}"
        and operation.request_digest == sha256(canonical({
            "kind": "frozen", "digest": anchor.commitment,
        }).encode("utf-8"))
        and operation.cardano_tx_id is None
        and operation.completed_at is None
        and operation.error_code is None,
        "Invalid frozen blockchain operation.",
    )

    snapshot = lock_closure_snapshot(
        db, context, tender.id, expected_rule_version,
        existing_frozen_anchor_id=anchor.id,
    )
    rule_anchor = db.execute(
        select(BlockchainAnchor).where(
            BlockchainAnchor.tender_id == tender.id,
            BlockchainAnchor.kind == "rule",
        ).execution_options(populate_existing=True)
    ).scalar_one()

    try:
        valid = (
            canonical(rule_anchor.payload) == canonical(build_draft_rule_payload(db, tender))
            and canonical(anchor.payload) == canonical(build_frozen_payload(snapshot))
            and verify_commitment("frozen", anchor.payload, anchor.private_salt, anchor.commitment)
        )
    except (ValueError, TypeError, RecursionError):
        valid = False
    require(valid, "Frozen commitment or published rules changed.")

    for bid in snapshot.bids:
        quote = db.get(Quotation, bid.quotation_id)
        record = db.execute(
            select(BidCommitment).where(
                BidCommitment.quotation_id == bid.quotation_id,
            ).execution_options(populate_existing=True)
        ).scalar_one()
        payload = record.payload
        require(
            type(payload) is dict
            and payload.get("payload_version") == BID_PAYLOAD_VERSION
            and payload.get("tender_id") == str(tender.id)
            and payload.get("bid_id") == str(quote.id)
            and payload.get("supplier_id") == str(quote.supplier_organization_id)
            and payload.get("rule_version") == tender.rule_version
            and payload.get("rule_commitment") == tender.rule_commitment
            and payload.get("submission_sequence") == quote.submission_sequence
            and payload.get("submission_requested_at") == serialize_deadline(quote.submitted_at)
            and payload.get("total_price_minor") == quote.total_price_minor,
            "Accepted bid identity or price mismatch.",
        )

    if operation.state == "PENDING":
        require(
            operation.attempt_count == 0
            and operation.last_attempt_at is None
            and operation.reported_tx_id is None,
            "Frozen operation already attempted.",
        )
    elif operation.state == "RECONCILIATION_REQUIRED":
        require(
            operation.attempt_count == 1
            and operation.last_attempt_at is not None
            and operation.last_attempt_at >= tender.submission_deadline
            and (operation.reported_tx_id is None or is_hash(operation.reported_tx_id)),
            "Invalid frozen execution claim.",
        )
    else:
        raise HTTPException(409, "Frozen operation requires review.")

    prepared = PreparedFrozenSet(
        tender_id=tender.id,
        rule_version=tender.rule_version,
        rule_commitment=tender.rule_commitment,
        bid_count=len(snapshot.bids),
        commitment=anchor.commitment,
        anchor_id=anchor.id,
        operation_id=operation.id,
        state=operation.state,
    )
    return tender, anchor, operation, prepared


def read_frozen_execution(db, context, tender_id, expected_rule_version):
    try:
        _, _, operation, prepared = lock_frozen_records(
            db, context, tender_id, expected_rule_version,
        )
        return prepared, operation.reported_tx_id
    finally:
        db.rollback()


def claim_frozen(db, context, tender_id, expected_rule_version):
    try:
        ensure_submission_enabled()
        _, _, operation, prepared = lock_frozen_records(
            db, context, tender_id, expected_rule_version,
        )
        require(operation.state == "PENDING", "Frozen operation already claimed.")
        operation.state = "RECONCILIATION_REQUIRED"
        operation.attempt_count = 1
        operation.last_attempt_at = datetime.now(timezone.utc)
        audit(db, context, prepared, "FROZEN_ANCHOR_EXECUTION_CLAIMED", "pending")
        result = replace(prepared, state="RECONCILIATION_REQUIRED")
        db.flush()
        db.commit()
        return result
    except Exception:
        db.rollback()
        raise


def record_frozen_transaction(db, context, prepared, transaction_id):
    try:
        ensure_submission_enabled()
        require(is_hash(transaction_id), "Invalid frozen transaction hash.")
        _, _, operation, current = lock_frozen_records(
            db, context, prepared.tender_id, prepared.rule_version,
        )
        require(
            current == prepared
            and operation.state == "RECONCILIATION_REQUIRED"
            and operation.reported_tx_id in (None, transaction_id),
            "Frozen transaction evidence conflict.",
        )
        if operation.reported_tx_id is None:
            operation.reported_tx_id = transaction_id
            audit(db, context, prepared, "FROZEN_TRANSACTION_REPORTED", "pending",
                  cardano_tx_id=transaction_id)
        db.flush()
        db.commit()
    except Exception:
        db.rollback()
        raise


def validate_frozen_receipt(receipt, prepared):
    try:
        receipt = AnchorReceipt.model_validate(receipt.model_dump())
    except (ValueError, AttributeError, TypeError):
        raise HTTPException(409, "Invalid frozen verification receipt.") from None
    require(
        receipt.kind == "frozen"
        and receipt.network == "preprod"
        and receipt.commitment == prepared.commitment
        and 2 <= receipt.confirmations <= 2147483647,
        "Frozen verification receipt mismatch.",
    )
    return receipt


def finalize_frozen(db, context, prepared, receipt):
    try:
        ensure_submission_enabled()
        receipt = validate_frozen_receipt(receipt, prepared)
        tender, anchor, operation, current = lock_frozen_records(
            db, context, prepared.tender_id, prepared.rule_version,
        )
        require(
            current == prepared
            and operation.state == "RECONCILIATION_REQUIRED"
            and operation.reported_tx_id == receipt.cardano_tx_id,
            "Frozen finalization evidence conflict.",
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
        tender.frozen_bid_set = prepared.commitment
        tender.closed_at = now
        tender.status = "closed"
        audit(db, context, prepared, "TENDER_CLOSED", "success",
              cardano_tx_id=receipt.cardano_tx_id, confirmations=receipt.confirmations)
        result = {
            "tender_id": str(tender.id),
            "tender_status": "closed",
            "closure_state": "CLOSED",
            "frozen_bid_set": prepared.commitment,
            "accepted_bid_count": prepared.bid_count,
            "cardano_tx_id": receipt.cardano_tx_id,
            "confirmations": receipt.confirmations,
            "closed_at": now.isoformat(),
        }
        db.flush()
        db.commit()
        return result
    except Exception:
        db.rollback()
        raise


async def execute_frozen(context, tender_id, expected_rule_version, *, cardano):
    ensure_submission_enabled()
    prepared, transaction_id = await asyncio.to_thread(
        run_database_phase, read_frozen_execution,
        context, tender_id, expected_rule_version,
    )
    if prepared.state == "PENDING":
        health = await cardano.health()
        if health.busy:
            raise HTTPException(503, "Cardano service is busy.")
        claimed = await asyncio.to_thread(
            run_database_phase, claim_frozen,
            context, tender_id, expected_rule_version,
        )
        require(claimed == replace(prepared, state="RECONCILIATION_REQUIRED"),
                "Frozen execution claim mismatch.")
        prepared = claimed
        reported = validate_frozen_receipt(await cardano.create_anchor(
            kind="frozen", digest=prepared.commitment,
        ), prepared)
        transaction_id = reported.cardano_tx_id
        await asyncio.to_thread(
            run_database_phase, record_frozen_transaction,
            context, prepared, transaction_id,
        )
    elif prepared.state == "RECONCILIATION_REQUIRED":
        if transaction_id is None:
            evidence = await cardano.get_anchor_operation(
                kind="frozen", digest=prepared.commitment,
            )
            transaction_id = select_recovery_candidate(
                evidence, prepared.commitment, kind="frozen",
            )
    else:
        raise HTTPException(409, "Frozen operation cannot be executed.")
    verified = validate_frozen_receipt(await cardano.verify_anchor(
        tx_hash=transaction_id, kind="frozen", digest=prepared.commitment,
    ), prepared)
    require(verified.cardano_tx_id == transaction_id,
            "Frozen transaction verification mismatch.")
    await asyncio.to_thread(
        run_database_phase, record_frozen_transaction,
        context, prepared, transaction_id,
    )
    return await asyncio.to_thread(
        run_database_phase, finalize_frozen, context, prepared, verified,
    )
