"""Authorized quotation AI extraction and persistence."""

import time

from dataclasses import dataclass
from datetime import datetime, timezone
from uuid import UUID, uuid4

from fastapi import HTTPException

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.authorization import OrganizationContext
from app.core.database import SessionLocal
from app.core.commitments import is_hash

from app.models import (
    AIExtraction,
    AuditLog,
    BidCommitment,
    Quotation,
    QuotationDocument,
)

from app.schemas.ai_extraction import (
    AIExtractionResponse,
)

from app.schemas.extraction import (
    ExtractionAttemptResponse,
)

from app.services.ai_client import (
    AIClient,
    AIServiceError,
)

from app.services.document_storage import (
    PrivatePDFStorage,
    DocumentStorageError,
    STORAGE_BUCKET,
    MAX_PDF_BYTES,
    build_storage_key,
)

from app.services.quotation_service import (
    ensure_supplier,
    lock_open_tender,
)


MAX_EXTRACTION_ATTEMPTS = 3

SAFE_FAILURE_CODES = {
    "AI_TRANSPORT_FAILED",
    "DOCUMENT_STORAGE_FAILED",
}


@dataclass(frozen=True)
class ExtractionClaim:

    extraction_id: UUID
    document_id: UUID
    quotation_id: UUID
    tender_id: UUID
    document_hash: str
    file_size_bytes: int


def prepare_extraction(
    db: Session,
    context: OrganizationContext,
    quotation_id: UUID,
    document_id: UUID,
    expected_updated_at: datetime,
) -> ExtractionClaim:

    try:

        ensure_supplier(context)

        if (
            not isinstance(expected_updated_at, datetime)
            or expected_updated_at.utcoffset() is None
        ):
            raise HTTPException(
                422,
                "Timezone-aware quotation revision required.",
            )

        tender_id = db.execute(
            select(Quotation.tender_id)
            .where(
                Quotation.id == quotation_id,
                Quotation.supplier_organization_id
                == context.organization_id,
            )
        ).scalar_one_or_none()

        if tender_id is None:
            raise HTTPException(404, "Quotation not found.")

        # Maintain the established lock ordering.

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
            raise HTTPException(404, "Quotation not found.")

        if (
            quotation.status != "draft"
            or quotation.confirmed_by is not None
            or quotation.submitted_at is not None
            or quotation.submission_sequence is not None
        ):
            raise HTTPException(
                409,
                "Quotation is no longer editable.",
            )

        if quotation.updated_at != expected_updated_at:
            raise HTTPException(
                409,
                "Quotation changed. Reload before extraction.",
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
                "Committed quotation cannot be modified.",
            )

        document = db.execute(
            select(QuotationDocument)
            .where(
                QuotationDocument.id == document_id,
                QuotationDocument.quotation_id == quotation.id,
            )
        ).scalar_one_or_none()

        if document is None:
            raise HTTPException(404, "Document not found.")

        # Never trust arbitrary filesystem paths.

        if (
            document.storage_bucket != STORAGE_BUCKET
            or document.storage_path != build_storage_key(
                quotation.id,
                document.id,
            )
            or document.content_type != "application/pdf"
            or not is_hash(document.document_hash)
            or type(document.file_size_bytes) is not int
            or not 1 <= document.file_size_bytes <= MAX_PDF_BYTES
        ):
            raise HTTPException(
                409,
                "Document metadata is inconsistent.",
            )

        # The quotation lock serializes extraction
        # reservation requests for this quotation.

        previous_states = db.execute(
            select(AIExtraction.extraction_status)
            .where(
                AIExtraction.document_id == document.id
            )
        ).scalars().all()

        if any(
            status != "failed"
            for status in previous_states
        ):
            raise HTTPException(
                409,
                "An extraction already exists for this document.",
            )

        if len(previous_states) >= MAX_EXTRACTION_ATTEMPTS:
            raise HTTPException(
                409,
                "Maximum extraction attempts reached.",
            )

        if tender.submission_deadline <= datetime.now(
            timezone.utc
        ):
            raise HTTPException(
                409,
                "Tender submission deadline has passed.",
            )

        extraction = AIExtraction(
            id=uuid4(),
            document_id=document.id,
            schema_version="1.0",
            extraction_status="processing",
            review_status="pending",
        )

        db.add(extraction)

        db.add(
            AuditLog(
                actor_id=context.user_id,
                actor_organization_id=context.organization_id,
                actor_role=context.role,
                tender_id=tender.id,
                quotation_id=quotation.id,
                event_type="AI_EXTRACTION_STARTED",
                resource_type="ai_extraction",
                resource_id=extraction.id,
                outcome="pending",
                verification_source="backend",
                event_details={
                    "document_id": str(document.id),
                    "attempt": len(previous_states) + 1,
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

        claim = ExtractionClaim(
            extraction_id=extraction.id,
            document_id=document.id,
            quotation_id=quotation.id,
            tender_id=tender.id,
            document_hash=document.document_hash,
            file_size_bytes=document.file_size_bytes,
        )

        db.commit()

        return claim

    except Exception:
        db.rollback()
        raise


def finish_extraction(
    db: Session,
    context: OrganizationContext,
    claim: ExtractionClaim,
    *,
    result: AIExtractionResponse | None,
    processing_time_ms: int,
    error_code: str | None = None,
) -> ExtractionAttemptResponse:

    try:

        ensure_supplier(context)

        if (
            type(processing_time_ms) is not int
            or not 0 <= processing_time_ms <= 2147483647
        ):
            raise ValueError("Invalid processing duration.")

        if result is not None:

            if not isinstance(result, AIExtractionResponse):
                raise ValueError("Invalid extraction response.")

            result = AIExtractionResponse.model_validate_json(
                result.model_dump_json()
            )

            if (
                result.quotation_id != claim.quotation_id
                or result.tender_id != claim.tender_id
                or error_code is not None
            ):
                raise ValueError(
                    "Extraction response does not match claim."
                )

        elif error_code not in SAFE_FAILURE_CODES:

            raise ValueError("Invalid extraction failure code.")

        # Lock only the extraction record.
        # Historical extraction results may be saved
        # even if the tender closes during processing.

        extraction = db.execute(
            select(AIExtraction)
            .join(
                QuotationDocument,
                AIExtraction.document_id == QuotationDocument.id,
            )
            .join(
                Quotation,
                QuotationDocument.quotation_id == Quotation.id,
            )
            .where(
                AIExtraction.id == claim.extraction_id,
                AIExtraction.document_id == claim.document_id,
                Quotation.id == claim.quotation_id,
                Quotation.tender_id == claim.tender_id,
                Quotation.supplier_organization_id
                == context.organization_id,
                QuotationDocument.document_hash
                == claim.document_hash,
                QuotationDocument.file_size_bytes
                == claim.file_size_bytes,
            )
            .with_for_update(of=AIExtraction)
            .execution_options(populate_existing=True)
        ).scalar_one_or_none()

        if extraction is None:
            raise HTTPException(
                404,
                "Extraction not found.",
            )

        if (
            extraction.extraction_status != "processing"
            or extraction.schema_version != "1.0"
            or extraction.review_status != "pending"
            or extraction.raw_result is not None
            or extraction.completed_at is not None
        ):
            raise HTTPException(
                409,
                "Extraction is no longer processing.",
            )

        now = datetime.now(timezone.utc)

        extraction.processing_time_ms = processing_time_ms

        extraction.completed_at = now

        if result is None:

            extraction.extraction_status = "failed"

            extraction.raw_result = None

            extraction.error_code = error_code

            extraction.error_message = (
                "Document extraction could not be completed."
            )

        else:

            extraction.extraction_status = (
                result.extraction_status
            )

            # Preserve the complete validated AI result.

            extraction.raw_result = result.model_dump(
                mode="json"
            )

            extraction.error_code = (
                "AI_EXTRACTION_FAILED"
                if result.extraction_status == "failed"
                else None
            )

            extraction.error_message = (
                "AI extraction returned a failure."
                if result.extraction_status == "failed"
                else None
            )

        db.add(
            AuditLog(
                actor_id=context.user_id,
                actor_organization_id=context.organization_id,
                actor_role=context.role,
                tender_id=claim.tender_id,
                quotation_id=claim.quotation_id,
                event_type="AI_EXTRACTION_COMPLETED",
                resource_type="ai_extraction",
                resource_id=extraction.id,
                outcome=(
                    "failure"
                    if extraction.extraction_status == "failed"
                    else "success"
                ),
                verification_source="backend",
                event_details={
                    "document_id": str(claim.document_id),
                    "extraction_status": (
                        extraction.extraction_status
                    ),
                    "processing_time_ms": processing_time_ms,
                },
            )
        )

        db.flush()

        response = ExtractionAttemptResponse(
            extraction_id=extraction.id,
            document_id=claim.document_id,
            quotation_id=claim.quotation_id,
            extraction_status=extraction.extraction_status,
            review_status=extraction.review_status,
            result=result,
            processing_time_ms=processing_time_ms,
            error_code=extraction.error_code,
            completed_at=now,
        )

        db.commit()

        return response

    except Exception:
        db.rollback()
        raise


def run_document_extraction(
    context: OrganizationContext,
    quotation_id: UUID,
    document_id: UUID,
    expected_updated_at: datetime,
    *,
    storage: PrivatePDFStorage,
    ai_client: AIClient,
) -> ExtractionAttemptResponse:

    """Run extraction with independently scoped DB sessions."""

    with SessionLocal() as db:

        claim = prepare_extraction(
            db,
            context,
            quotation_id,
            document_id,
            expected_updated_at,
        )

    # No extraction database session or locks are
    # held during filesystem reading or AI requests.

    start = time.perf_counter()

    result = None
    error_code = None

    try:

        pdf_bytes = storage.read_verified(
            quotation_id=claim.quotation_id,
            document_id=claim.document_id,
            expected_size=claim.file_size_bytes,
            expected_hash=claim.document_hash,
        )

        result = ai_client.extract(
            pdf_bytes=pdf_bytes,
            quotation_id=claim.quotation_id,
            tender_id=claim.tender_id,
        )

    except DocumentStorageError:

        error_code = "DOCUMENT_STORAGE_FAILED"

    except AIServiceError:

        error_code = "AI_TRANSPORT_FAILED"

    elapsed_ms = min(
        int((time.perf_counter() - start) * 1000),
        2147483647,
    )

    with SessionLocal() as db:

        return finish_extraction(
            db,
            context,
            claim,
            result=result,
            processing_time_ms=elapsed_ms,
            error_code=error_code,
        )


def list_document_extractions(
    db: Session,
    context: OrganizationContext,
    quotation_id: UUID,
    document_id: UUID,
) -> list[ExtractionAttemptResponse]:

    """Return extraction history for an owned document."""

    import json

    ensure_supplier(context)

    owned_document = db.execute(
        select(QuotationDocument.id)
        .join(
            Quotation,
            QuotationDocument.quotation_id == Quotation.id,
        )
        .where(
            QuotationDocument.id == document_id,
            Quotation.id == quotation_id,
            Quotation.supplier_organization_id
            == context.organization_id,
        )
    ).scalar_one_or_none()

    if owned_document is None:
        raise HTTPException(
            404,
            "Document not found.",
            headers={"Cache-Control": "no-store"},
        )

    records = db.execute(
        select(AIExtraction, Quotation.tender_id)
        .join(
            QuotationDocument,
            AIExtraction.document_id == QuotationDocument.id,
        )
        .join(
            Quotation,
            QuotationDocument.quotation_id == Quotation.id,
        )
        .where(
            AIExtraction.document_id == document_id,
            Quotation.id == quotation_id,
            Quotation.supplier_organization_id
            == context.organization_id,
        )
        .order_by(
            AIExtraction.created_at.desc(),
            AIExtraction.id.desc(),
        )
    ).all()

    responses = []

    for record, tender_id in records:

        try:

            result = None

            if record.schema_version != "1.0":
                raise ValueError("Unsupported schema.")

            if record.raw_result is not None:

                result = AIExtractionResponse.model_validate_json(
                    json.dumps(
                        record.raw_result,
                        allow_nan=False,
                    )
                )

                if (
                    result.quotation_id != quotation_id
                    or result.tender_id != tender_id
                    or result.extraction_status
                    != record.extraction_status
                ):
                    raise ValueError(
                        "Stored extraction identity mismatch."
                    )

            elif record.extraction_status in (
                "extracted", "needs_review"
            ):
                raise ValueError("Missing extraction result.")

            responses.append(
                ExtractionAttemptResponse(
                    extraction_id=record.id,
                    document_id=document_id,
                    quotation_id=quotation_id,
                    extraction_status=record.extraction_status,
                    review_status=record.review_status,
                    result=result,
                    processing_time_ms=record.processing_time_ms,
                    error_code=record.error_code,
                    completed_at=record.completed_at,
                )
            )

        except (ValueError, TypeError):

            raise HTTPException(
                503,
                "Stored extraction result is inconsistent.",
                headers={"Cache-Control": "no-store"},
            ) from None

    return responses
