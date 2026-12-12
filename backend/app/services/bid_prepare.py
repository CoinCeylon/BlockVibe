"""Internal bid preparation. No blockchain execution."""

import json
import os

from dataclasses import dataclass
from datetime import datetime, timezone
from uuid import UUID, uuid4

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.authorization import OrganizationContext

from app.core.commitments import (
    COMMITMENT_VERSION,
    MAX_SAFE_INTEGER,
    canonical,
    commitment,
    is_hash,
    new_salt,
    sha256,
    verify_commitment,
)

from app.models import (
    AIExtraction,
    AuditLog,
    BidCommitment,
    BlockchainAnchor,
    BlockchainOperation,
    Quotation,
    QuotationDocument,
    QuotationItem,
    TenderItem,
)

from app.services.quotation_service import (
    ensure_supplier,
    lock_open_tender,
)

from app.services.quotation_validation import (
    validate_complete_quotation,
)

from app.services.evaluation_engine import local_date

from app.services.rule_payload import (
    PAYLOAD_VERSION as RULE_PAYLOAD_VERSION,
    build_draft_rule_payload,
    serialize_deadline,
)

from app.services.tender_closure import (
    validate_anchor_operation,
)

from app.services.document_storage import (
    PrivatePDFStorage,
    DocumentStorageError,
    STORAGE_BUCKET,
    build_storage_key,
)

from app.services.document_service import storage_http_error


BID_PAYLOAD_VERSION = "FairTender/bid/draft-1"

MAX_BID_RESERVATIONS = 5


def validate_reservation_capacity(existing_count):

    if (
        type(existing_count) is not int
        or existing_count < 0
    ):
        raise HTTPException(
            409,
            "Invalid bid reservation count.",
        )

    if existing_count >= MAX_BID_RESERVATIONS:

        raise HTTPException(
            409,
            "Tender has reached its bid reservation limit.",
        )



@dataclass(frozen=True)
class PreparedBid:

    tender_id: UUID
    quotation_id: UUID
    anchor_id: UUID
    operation_id: UUID
    commitment: str
    submission_sequence: int


def require(condition, message):

    if not condition:
        raise HTTPException(409, message)


def build_bid_payload(
    tender,
    quotation,
    items,
    tender_item_ids,
    *,
    evidence,
    submission_sequence,
    requested_at,
):

    require(
        quotation.tender_id == tender.id
        and quotation.confirmed_by is not None,
        "Confirmed quotation identity required.",
    )

    require(
        is_hash(tender.rule_commitment),
        "Tender rule commitment unavailable.",
    )

    require(
        type(submission_sequence) is int
        and 1 <= submission_sequence <= MAX_SAFE_INTEGER,
        "Invalid submission sequence.",
    )

    require(
        requested_at.utcoffset() is not None
        and tender.published_at
        <= requested_at
        < tender.submission_deadline,
        "Invalid submission request timestamp.",
    )

    items = sorted(
        items,
        key=lambda item: item.position,
    )

    require(
        all(
            item.quotation_id == quotation.id
            for item in items
        ),
        "Quotation item ownership mismatch.",
    )

    validate_complete_quotation(
        quotation,
        items,
        tender_item_ids,
        today=local_date(requested_at),
    )

    require(
        is_hash(evidence.get("document_hash")),
        "Invalid document commitment.",
    )

    payload = {
        "payload_version": BID_PAYLOAD_VERSION,
        "tender_id": str(tender.id),
        "bid_id": str(quotation.id),

        "supplier_id": str(
            quotation.supplier_organization_id
        ),

        "rule_commitment": tender.rule_commitment,
        "rule_version": tender.rule_version,

        "submission_sequence": submission_sequence,

        "submission_requested_at":
            serialize_deadline(requested_at),

        "schema_version": quotation.schema_version,
        "supplier_name": quotation.supplier_name,
        "quotation_reference": quotation.quotation_reference,
        "quotation_date": quotation.quotation_date.isoformat(),
        "currency": quotation.currency,

        "subtotal_minor": quotation.subtotal_minor,
        "tax_minor": quotation.tax_minor,
        "discount_minor": quotation.discount_minor,
        "total_price_minor": quotation.total_price_minor,

        "delivery_days": quotation.delivery_days,
        "valid_until": quotation.valid_until.isoformat(),
        "payment_terms": quotation.payment_terms,

        "confirmation": evidence,

        "items": [
            {
                "quotation_item_id": str(item.id),
                "tender_item_id": str(item.tender_item_id),
                "position": item.position,
                "description": item.description,
                "quantity": item.quantity,
                "unit_price_minor": item.unit_price_minor,
                "line_total_minor": item.line_total_minor,
                "specifications": item.specifications,
                "brand": item.brand,
                "model": item.model,
                "warranty_months": item.warranty_months,
            }
            for item in items
        ],
    }

    try:
        return json.loads(canonical(payload))

    except (ValueError, TypeError, RecursionError):
        raise HTTPException(
            422,
            "Unsupported bid payload values.",
        ) from None


def load_confirmation_evidence(
    db,
    quotation,
    tender,
    storage,
):

    events = db.execute(
        select(AuditLog).where(
            AuditLog.quotation_id == quotation.id,
            AuditLog.tender_id == tender.id,
            AuditLog.event_type == "QUOTATION_CONFIRMED",
            AuditLog.outcome == "success",
        )
    ).scalars().all()

    require(
        len(events) == 1,
        "Unique quotation confirmation required.",
    )

    event = events[0]
    details = event.event_details

    require(
        event.actor_id == quotation.confirmed_by
        and event.actor_organization_id
        == quotation.supplier_organization_id
        and event.actor_role == "supplier"
        and event.resource_type == "quotation"
        and event.resource_id == quotation.id
        and type(details) is dict
        and details.get("acknowledged") is True
        and details.get("status") == "draft",
        "Invalid confirmation evidence.",
    )

    try:

        document_id = UUID(details["document_id"])
        extraction_id = UUID(details["extraction_id"])

        revision = datetime.fromisoformat(
            details["quotation_updated_at"]
        )

        confirmed_at = datetime.fromisoformat(
            details["confirmed_at"]
        )

    except (ValueError, TypeError, KeyError):

        raise HTTPException(
            409,
            "Invalid confirmation metadata.",
        ) from None

    require(
        revision.utcoffset() is not None
        and confirmed_at.utcoffset() is not None
        and revision == quotation.updated_at
        and tender.published_at <= confirmed_at
        <= datetime.now(timezone.utc),
        "Quotation confirmation revision mismatch.",
    )

    document = db.get(
        QuotationDocument,
        document_id,
    )

    extraction = db.get(
        AIExtraction,
        extraction_id,
    )

    require(
        document is not None
        and document.quotation_id == quotation.id
        and document.storage_bucket == STORAGE_BUCKET
        and document.storage_path == build_storage_key(
            quotation.id,
            document_id,
        )
        and document.content_type == "application/pdf"
        and is_hash(document.document_hash),
        "Invalid confirmed document evidence.",
    )

    require(
        extraction is not None
        and extraction.document_id == document.id
        and extraction.extraction_status in (
            "extracted",
            "needs_review",
        )
        and extraction.review_status == "reviewed"
        and extraction.reviewed_by == quotation.confirmed_by
        and extraction.reviewed_at == confirmed_at
        and extraction.schema_version == "1.0"
        and extraction.raw_result is not None
        and extraction.completed_at is not None
        and extraction.error_code is None,
        "Invalid reviewed extraction evidence.",
    )

    storage.read_verified(
        quotation_id=quotation.id,
        document_id=document.id,
        expected_size=document.file_size_bytes,
        expected_hash=document.document_hash,
    )

    return {
        "document_id": str(document.id),
        "document_hash": document.document_hash,
        "extraction_id": str(extraction.id),
        "confirmed_by": str(quotation.confirmed_by),
        "confirmed_at": serialize_deadline(confirmed_at),
        "quotation_updated_at": serialize_deadline(revision),
    }


def prepare_bid(
    db: Session,
    context: OrganizationContext,
    quotation_id: UUID,
    expected_updated_at: datetime,
    *,
    storage: PrivatePDFStorage,
) -> PreparedBid:

    try:

        ensure_supplier(context)

        # Default-disabled until the team approves both
        # procurement payload contracts.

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

        tender_id = db.execute(
            select(Quotation.tender_id).where(
                Quotation.id == quotation_id,
                Quotation.supplier_organization_id
                == context.organization_id,
            )
        ).scalar_one_or_none()

        if tender_id is None:
            raise HTTPException(
                404,
                "Quotation not found.",
            )

        # All procurement writers lock tender first.

        tender = lock_open_tender(db, tender_id)

        quotation = db.execute(
            select(Quotation).where(
                Quotation.id == quotation_id,
                Quotation.tender_id == tender.id,
                Quotation.supplier_organization_id
                == context.organization_id,
            ).with_for_update()
            .execution_options(populate_existing=True)
        ).scalar_one_or_none()

        if quotation is None:
            raise HTTPException(404, "Quotation not found.")

        require(
            quotation.status == "draft"
            and quotation.confirmed_by is not None
            and quotation.submitted_at is None
            and quotation.submission_sequence is None,
            "Confirmed draft quotation required.",
        )

        require(
            quotation.updated_at == expected_updated_at,
            "Quotation changed. Reload before submitting.",
        )

        # Verify the complete original rule anchor.

        rows = db.execute(
            select(BlockchainAnchor, BlockchainOperation)
            .join(
                BlockchainOperation,
                BlockchainOperation.anchor_id
                == BlockchainAnchor.id,
            )
            .where(
                BlockchainAnchor.tender_id == tender.id,
                BlockchainAnchor.kind == "rule",
            )
        ).all()

        require(
            len(rows) == 1,
            "Unique rule anchor required.",
        )

        rule_anchor, rule_operation = rows[0]

        validate_anchor_operation(
            rule_anchor,
            rule_operation,
            tender.id,
        )

        require(
            rule_anchor.quotation_id is None
            and rule_anchor.commitment == tender.rule_commitment
            and type(rule_anchor.payload) is dict
            and verify_commitment(
                "rule",
                rule_anchor.payload,
                rule_anchor.private_salt,
                rule_anchor.commitment,
            )
            and canonical(rule_anchor.payload)
            == canonical(build_draft_rule_payload(db, tender)),
            "Published procurement rules are inconsistent.",
        )

        # Reject duplicate submission attempts.

        require(
            db.execute(
                select(BidCommitment.id).where(
                    BidCommitment.quotation_id == quotation.id
                )
            ).scalar_one_or_none() is None,
            "Bid already prepared. Refresh submission status.",
        )

        require(
            db.execute(
                select(BlockchainAnchor.id).where(
                    BlockchainAnchor.quotation_id == quotation.id
                )
            ).first() is None,
            "Existing bid anchor requires reconciliation.",
        )

        evidence = load_confirmation_evidence(
            db,
            quotation,
            tender,
            storage,
        )

        items = db.execute(
            select(QuotationItem).where(
                QuotationItem.quotation_id == quotation.id
            ).order_by(QuotationItem.position)
            .with_for_update()
        ).scalars().all()

        tender_item_ids = set(
            db.execute(
                select(TenderItem.id).where(
                    TenderItem.tender_id == tender.id
                )
            ).scalars().all()
        )

        # Reserve a unique submission sequence under
        # the tender lock. Include pending commitments.

        previous = db.execute(
            select(BidCommitment)
            .join(
                Quotation,
                Quotation.id == BidCommitment.quotation_id,
            )
            .where(Quotation.tender_id == tender.id)
        ).scalars().all()

        validate_reservation_capacity(len(previous))

        sequences = set()

        for record in previous:

            payload = record.payload

            require(
                type(payload) is dict
                and payload.get("payload_version")
                == BID_PAYLOAD_VERSION
                and payload.get("tender_id") == str(tender.id)
                and payload.get("bid_id")
                == str(record.quotation_id)
                and payload.get("rule_commitment")
                == tender.rule_commitment
                and record.encoding_version
                == COMMITMENT_VERSION
                and verify_commitment(
                    "bid",
                    payload,
                    record.private_salt,
                    record.commitment_hash,
                ),
                "Existing bid commitment is inconsistent.",
            )

            sequence = payload.get("submission_sequence")

            require(
                type(sequence) is int
                and 1 <= sequence <= MAX_SAFE_INTEGER
                and sequence not in sequences,
                "Existing submission sequence is inconsistent.",
            )

            sequences.add(sequence)

        sequence = max(sequences, default=0) + 1

        now = datetime.now(timezone.utc)

        payload = build_bid_payload(
            tender,
            quotation,
            items,
            tender_item_ids,
            evidence=evidence,
            submission_sequence=sequence,
            requested_at=now,
        )

        salt = new_salt()
        digest = commitment("bid", payload, salt)

        anchor_id = uuid4()
        operation_id = uuid4()

        db.add(
            BidCommitment(
                quotation_id=quotation.id,
                commitment_hash=digest,
                private_salt=salt,
                payload=payload,
                encoding_version=COMMITMENT_VERSION,
            )
        )

        db.add(
            BlockchainAnchor(
                id=anchor_id,
                tender_id=tender.id,
                quotation_id=quotation.id,
                kind="bid",
                commitment=digest,
                encoding_version=COMMITMENT_VERSION,
                network="preprod",
                status="pending",
                confirmations=0,
            )
        )

        db.flush()

        db.add(
            BlockchainOperation(
                id=operation_id,
                tender_id=tender.id,
                anchor_id=anchor_id,
                operation_type="anchor",
                idempotency_key=f"anchor:bid:{digest}",
                request_digest=sha256(
                    canonical({
                        "kind": "bid",
                        "digest": digest,
                    }).encode("utf-8")
                ),
                state="PENDING",
                attempt_count=0,
            )
        )

        db.add(
            AuditLog(
                actor_id=context.user_id,
                actor_organization_id=context.organization_id,
                actor_role="supplier",
                tender_id=tender.id,
                quotation_id=quotation.id,
                resource_type="quotation",
                resource_id=quotation.id,
                event_type="BID_ANCHOR_PREPARED",
                outcome="pending",
                verification_source="backend",
                event_details={
                    "operation_id": str(operation_id),
                    "anchor_id": str(anchor_id),
                    "bid_commitment": digest,
                    "submission_sequence": sequence,
                },
            )
        )

        db.flush()

        require(
            datetime.now(timezone.utc)
            < tender.submission_deadline,
            "Tender submission deadline has passed.",
        )

        result = PreparedBid(
            tender_id=tender.id,
            quotation_id=quotation.id,
            anchor_id=anchor_id,
            operation_id=operation_id,
            commitment=digest,
            submission_sequence=sequence,
        )

        # Do not set accepted status, submitted_at or
        # submission_sequence on the quotation yet.

        db.commit()

        return result

    except DocumentStorageError as exc:

        db.rollback()

        raise storage_http_error(exc) from None

    except Exception:

        db.rollback()

        raise
