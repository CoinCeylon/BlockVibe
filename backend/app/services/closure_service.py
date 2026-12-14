"""Read-only closure status and guarded buyer closure orchestration."""
import asyncio
from datetime import datetime, timezone

from fastapi import HTTPException
from sqlalchemy import select

from app.core.commitments import COMMITMENT_VERSION, canonical, is_hash, verify_commitment
from app.models import Tender, Quotation, BidCommitment, BlockchainAnchor, BlockchainOperation, AuditLog
from app.integrations.cardano import CardanoClient, CardanoConfig
from app.schemas.closure import ClosureStatusResponse
from app.services.bid_submission import ensure_submission_enabled
from app.services.frozen_prepare import prepare_frozen_set
from app.services.frozen_execution import execute_frozen, lock_frozen_records
from app.services.publication_orchestrator import run_database_phase
from app.services.publication_service import get_publication_status
from app.services.tender_closure import lock_closure_snapshot, validate_anchor_operation


def require(condition, detail):
    if not condition:
        raise HTTPException(409, detail)


def get_closure_status(db, context, tender_id):
    if context.role != "buyer" or context.organization_type != "buyer":
        raise HTTPException(403, "Buyer permissions required.")
    # All lifecycle writers acquire the tender lock before child writes.
    tender = db.execute(select(Tender).where(
        Tender.id == tender_id,
        Tender.buyer_organization_id == context.organization_id,
    ).with_for_update().execution_options(populate_existing=True)).scalar_one_or_none()
    if tender is None:
        raise HTTPException(404, "Tender not found.")
    expired = datetime.now(timezone.utc) >= tender.submission_deadline
    base = ClosureStatusResponse(
        tender_id=tender.id, tender_status=tender.status,
        rule_version=tender.rule_version, closure_state="INCONSISTENT",
        rule_commitment=tender.rule_commitment,
        submission_deadline=tender.submission_deadline,
        closed_at=tender.closed_at, deadline_passed=expired,
    )
    try:
        anchors = db.execute(select(BlockchainAnchor).where(
            BlockchainAnchor.tender_id == tender.id,
            BlockchainAnchor.kind == "frozen",
        ).execution_options(populate_existing=True)).scalars().all()
        require(len(anchors) <= 1, "Duplicate frozen anchor.")
        anchor = anchors[0] if anchors else None
        if tender.status in ("draft", "cancelled"):
            require(anchor is None and tender.closed_at is None and tender.frozen_bid_set is None,
                    "Unexpected closure evidence.")
            return base.model_copy(update={"closure_state": "NOT_READY"})
        publication = get_publication_status(db, context, tender.id)
        require(publication.publication_state == "PUBLISHED", "Publication is inconsistent.")
        if tender.status == "published":
            require(tender.closed_at is None and tender.frozen_bid_set is None, "Unexpected closure state.")
            if not expired:
                require(anchor is None, "Premature frozen anchor.")
                return base.model_copy(update={"closure_state": "NOT_READY"})
            if anchor is not None:
                _, _, _, prepared = lock_frozen_records(db, context, tender.id, tender.rule_version)
                return base.model_copy(update={
                    "closure_state": prepared.state,
                    "frozen_bid_set": prepared.commitment,
                    "accepted_bid_count": prepared.bid_count,
                    "network": "preprod",
                })
            uncertain = db.execute(select(BlockchainOperation.id).where(
                BlockchainOperation.tender_id == tender.id,
                BlockchainOperation.state == "RECONCILIATION_REQUIRED",
            )).first()
            if uncertain is not None:
                return base.model_copy(update={"closure_state": "RECONCILIATION_REQUIRED"})
            snapshot = lock_closure_snapshot(
                db, context, tender.id, tender.rule_version, expire_reservations=False,
            )
            return base.model_copy(update={"closure_state": "READY", "accepted_bid_count": len(snapshot.bids)})
        require(tender.status in ("closed", "evaluated", "awarded") and expired
                and tender.closed_at is not None and tender.closed_at >= tender.submission_deadline,
                "Invalid historical closure.")
        # Terminal status uses persisted verified evidence, not a fresh chain read.
        rows = db.execute(select(Quotation, BidCommitment).outerjoin(
            BidCommitment, BidCommitment.quotation_id == Quotation.id,
        ).where(Quotation.tender_id == tender.id, Quotation.status == "accepted")
          .execution_options(populate_existing=True)).all()
        if anchor is None:
            require(tender.status == "closed" and tender.frozen_bid_set is None and not rows,
                    "Missing frozen evidence.")
            events = db.execute(select(AuditLog.id).where(
                AuditLog.tender_id == tender.id,
                AuditLog.event_type == "TENDER_CLOSED_NO_BIDS",
                AuditLog.outcome == "success",
            )).all()
            require(len(events) == 1, "Missing zero-bid closure record.")
            return base.model_copy(update={"closure_state": "NO_BIDS", "accepted_bid_count": 0})
        require(1 <= len(rows) <= 5 and anchor.quotation_id is None
                and anchor.commitment == tender.frozen_bid_set, "Frozen identity mismatch.")
        operations = db.execute(select(BlockchainOperation).where(
            BlockchainOperation.anchor_id == anchor.id,
        ).execution_options(populate_existing=True)).scalars().all()
        require(len(operations) == 1, "Missing frozen operation.")
        validate_anchor_operation(anchor, operations[0], tender.id)
        require(anchor.explorer_url == "https://preprod.cardanoscan.io/transaction/" + anchor.cardano_tx_id,
                "Unexpected explorer reference.")
        bids = []
        seen = set()
        for quote, record in rows:
            require(record is not None and quote.id not in seen
                    and record.encoding_version == COMMITMENT_VERSION
                    and is_hash(record.commitment_hash)
                    and verify_commitment("bid", record.payload, record.private_salt, record.commitment_hash),
                    "Invalid accepted commitment.")
            seen.add(quote.id)
            bids.append({"bid_id": str(quote.id), "bid_commitment": record.commitment_hash})
        bids.sort(key=lambda bid: bid["bid_id"].encode("utf-16-be"))
        require(canonical(anchor.payload) == canonical({"tender_id": str(tender.id), "bids": bids})
                and verify_commitment("frozen", anchor.payload, anchor.private_salt, anchor.commitment),
                "Frozen payload mismatch.")
        return base.model_copy(update={
            "closure_state": "CLOSED", "frozen_bid_set": anchor.commitment,
            "accepted_bid_count": len(bids), "cardano_tx_id": anchor.cardano_tx_id,
            "confirmations": anchor.confirmations, "network": anchor.network,
            "explorer_url": anchor.explorer_url,
        })
    except HTTPException as exc:
        if exc.status_code != 409:
            raise
        return base
    except (ValueError, TypeError, AttributeError, KeyError, RecursionError):
        return base


def validate_close_request(current, expected_rule_version):
    require(current.rule_version == expected_rule_version, "Tender revision conflict.")
    if current.closure_state in ("CLOSED", "NO_BIDS"):
        return
    require(current.deadline_passed and current.closure_state in (
        "READY", "PENDING", "RECONCILIATION_REQUIRED",
    ), "Tender closure is not ready.")
    require(current.closure_state != "RECONCILIATION_REQUIRED" or current.frozen_bid_set is not None,
            "Unresolved bid operation. Reconcile the original bid before closure.")
    try:
        ensure_submission_enabled()
    except HTTPException as exc:
        if exc.status_code == 503:
            raise HTTPException(503, "Tender closure is not enabled.") from None
        raise


async def dispatch_closure(context, tender_id, expected_rule_version):
    async def status():
        return await asyncio.to_thread(run_database_phase, get_closure_status, context, tender_id)
    current = await status()
    validate_close_request(current, expected_rule_version)
    if current.closure_state in ("CLOSED", "NO_BIDS"):
        return current
    if current.closure_state == "READY":
        await asyncio.to_thread(run_database_phase, prepare_frozen_set,
                                context, tender_id, expected_rule_version)
        current = await status()
        validate_close_request(current, expected_rule_version)
        if current.closure_state == "NO_BIDS":
            return current
        require(current.closure_state in ("PENDING", "RECONCILIATION_REQUIRED"),
                "Frozen preparation requires review.")
    try:
        config = CardanoConfig.from_env()
    except ValueError:
        raise HTTPException(503, "Cardano service is not configured. Refresh closure status.") from None
    async with CardanoClient(config) as cardano:
        await execute_frozen(context, tender_id, expected_rule_version, cardano=cardano)
    current = await status()
    require(current.closure_state == "CLOSED" and current.rule_version == expected_rule_version,
            "Closure finalization requires review.")
    return current
