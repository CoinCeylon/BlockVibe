"""Explicit supplier review and quotation confirmation."""

import json

from datetime import datetime, timedelta, timezone
from uuid import UUID
from zoneinfo import ZoneInfo

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.authorization import OrganizationContext
from app.core.commitments import is_hash

from app.models import (
    AIExtraction,
    AuditLog,
    BidCommitment,
    Quotation,
    QuotationDocument,
    QuotationItem,
    TenderItem,
)

from app.schemas.ai_extraction import AIExtractionResponse

from app.schemas.quotation_confirmation import (
    QuotationConfirmRequest,
    QuotationConfirmationResponse,
)

from app.services.quotation_service import (
    ensure_supplier,
    lock_open_tender,
)

from app.services.quotation_validation import (
    validate_complete_quotation,
)

from app.services.document_storage import (
    PrivatePDFStorage,
    DocumentStorageError,
    STORAGE_BUCKET,
    build_storage_key,
)

from app.services.document_service import storage_http_error


def confirm_quotation(
    db: Session,
    context: OrganizationContext,
    quotation_id: UUID,
    request: QuotationConfirmRequest,
    *,
    storage: PrivatePDFStorage,
) -> QuotationConfirmationResponse:

    try:

        ensure_supplier(context)

        if request.acknowledged is not True:
            raise HTTPException(
                422,
                "Supplier acknowledgement required.",
            )

        # Identify owned quotation.

        tender_id = db.execute(
            select(Quotation.tender_id)
            .where(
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

        # Preserve tender-before-quotation lock order.

        tender = lock_open_tender(db, tender_id)

        quotation = db.execute(
            select(Quotation)
            .where(
                Quotation.id == quotation_id,
                Quotation.tender_id == tender.id,
                Quotation.supplier_organization_id
                == context.organization_id,
            )
            .with_for_update()
            .execution_options(populate_existing=True)
        ).scalar_one_or_none()

        if quotation is None:
            raise HTTPException(
                404,
                "Quotation not found.",
            )

        if (
            quotation.status != "draft"
            or quotation.confirmed_by is not None
            or quotation.submitted_at is not None
            or quotation.submission_sequence is not None
        ):
            raise HTTPException(
                409,
                "Quotation cannot be confirmed.",
            )

        if quotation.updated_at != request.expected_updated_at:

            raise HTTPException(
                409,
                "Quotation changed. Reload before confirming.",
            )

        commitment = db.execute(
            select(BidCommitment.id)
            .where(
                BidCommitment.quotation_id == quotation.id
            )
        ).scalar_one_or_none()

        if commitment is not None:

            raise HTTPException(
                409,
                "Quotation already has a commitment.",
            )

        # Verify the selected original document.

        document = db.execute(
            select(QuotationDocument)
            .where(
                QuotationDocument.id == request.document_id,
                QuotationDocument.quotation_id == quotation.id,
            )
            .execution_options(populate_existing=True)
        ).scalar_one_or_none()

        if document is None:

            raise HTTPException(
                404,
                "Document not found.",
            )

        if (
            document.storage_bucket != STORAGE_BUCKET
            or document.storage_path != build_storage_key(
                quotation.id,
                document.id,
            )
            or document.content_type != "application/pdf"
            or not is_hash(document.document_hash)
        ):

            raise HTTPException(
                409,
                "Document metadata is inconsistent.",
            )

        # Lock the exact extraction selected for review.

        extraction = db.execute(
            select(AIExtraction)
            .where(
                AIExtraction.id == request.extraction_id,
                AIExtraction.document_id == document.id,
            )
            .with_for_update()
            .execution_options(populate_existing=True)
        ).scalar_one_or_none()

        if extraction is None:

            raise HTTPException(
                404,
                "Extraction not found.",
            )

        if (
            extraction.extraction_status not in (
                "extracted",
                "needs_review",
            )
            or extraction.review_status != "pending"
            or extraction.reviewed_by is not None
            or extraction.reviewed_at is not None
            or extraction.schema_version != "1.0"
            or extraction.raw_result is None
            or extraction.completed_at is None
            or extraction.error_code is not None
        ):

            raise HTTPException(
                409,
                "Extraction is not available for review.",
            )

        try:

            raw_result = AIExtractionResponse.model_validate_json(
                json.dumps(
                    extraction.raw_result,
                    allow_nan=False,
                )
            )

        except (ValueError, TypeError, RecursionError):

            raise HTTPException(
                409,
                "Stored extraction result is inconsistent.",
            ) from None

        if (
            raw_result.quotation_id != quotation.id
            or raw_result.tender_id != tender.id
            or raw_result.extraction_status
            != extraction.extraction_status
        ):

            raise HTTPException(
                409,
                "Stored extraction identity mismatch.",
            )

        # Load actual supplier-edited values.

        items = db.execute(
            select(QuotationItem)
            .where(
                QuotationItem.quotation_id == quotation.id
            )
            .order_by(QuotationItem.position)
            .with_for_update()
            .execution_options(populate_existing=True)
        ).scalars().all()

        tender_item_ids = set(
            db.execute(
                select(TenderItem.id)
                .where(
                    TenderItem.tender_id == tender.id
                )
            ).scalars().all()
        )

        today = datetime.now(
            ZoneInfo("Asia/Colombo")
        ).date()

        validate_complete_quotation(
            quotation,
            items,
            tender_item_ids,
            today=today,
        )

        # Verify original PDF integrity using trusted
        # database metadata. No AI or blockchain call.

        storage.read_verified(
            quotation_id=quotation.id,
            document_id=document.id,
            expected_size=document.file_size_bytes,
            expected_hash=document.document_hash,
        )

        now = datetime.now(timezone.utc)

        if tender.submission_deadline <= now:

            raise HTTPException(
                409,
                "Tender submission deadline has passed.",
            )

        if quotation.valid_until < now.astimezone(
            ZoneInfo("Asia/Colombo")
        ).date():

            raise HTTPException(
                422,
                "Quotation validity has expired.",
            )

        # Preserve the raw AI result unchanged.

        extraction.review_status = "reviewed"

        extraction.reviewed_by = context.user_id

        extraction.reviewed_at = now

        # Confirm the edited quotation without
        # accepting it as a submitted bid.

        quotation.confirmed_by = context.user_id

        quotation.updated_at = max(
            now,
            quotation.updated_at + timedelta(microseconds=1),
        )

        db.add(
            AuditLog(
                actor_id=context.user_id,
                actor_organization_id=context.organization_id,
                actor_role=context.role,
                tender_id=tender.id,
                quotation_id=quotation.id,
                event_type="QUOTATION_CONFIRMED",
                resource_type="quotation",
                resource_id=quotation.id,
                outcome="success",
                verification_source="backend",
                event_details={
                    "document_id": str(document.id),
                    "extraction_id": str(extraction.id),
                    "confirmed_at": now.isoformat(),
                    "quotation_updated_at": (
                        quotation.updated_at.isoformat()
                    ),
                    "item_count": len(items),
                    "acknowledged": True,
                    "status": "draft",
                },
            )
        )

        db.flush()

        if tender.submission_deadline <= datetime.now(
            timezone.utc
        ):

            raise HTTPException(
                409,
                "Tender submission deadline has passed.",
            )

        response = QuotationConfirmationResponse(
            quotation_id=quotation.id,
            document_id=document.id,
            extraction_id=extraction.id,
            confirmed_by=context.user_id,
            confirmed_at=now,
            quotation_updated_at=quotation.updated_at,
            status="draft",
            is_confirmed=True,
        )

        db.commit()

        return response

    except DocumentStorageError as exc:

        db.rollback()

        raise storage_http_error(exc) from None

    except Exception:

        db.rollback()

        raise
