
"""Authorized quotation document storage and metadata persistence."""

import logging

from datetime import datetime, timedelta, timezone
from uuid import UUID, uuid4

from fastapi import HTTPException

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.authorization import OrganizationContext

from app.models import (
    AuditLog,
    BidCommitment,
    Quotation,
    QuotationDocument,
)

from app.schemas.document import (
    QuotationDocumentResponse,
    QuotationDocumentUploadResponse,
)

from app.services.quotation_service import (
    ensure_supplier,
    lock_open_tender,
)

from app.services.document_storage import (
    DocumentStorageError,
    PrivatePDFStorage,
    validate_pdf,
)


logger = logging.getLogger(__name__)

MAX_DOCUMENTS_PER_QUOTATION = 5


def storage_http_error(
    error: DocumentStorageError,
) -> HTTPException:

    responses = {
        "INVALID_FILENAME": (
            422,
            "Invalid PDF filename.",
        ),

        "INVALID_CONTENT_TYPE": (
            415,
            "Only PDF documents are supported.",
        ),

        "EMPTY_DOCUMENT": (
            422,
            "The uploaded document is empty.",
        ),

        "PDF_TOO_LARGE": (
            413,
            "PDF exceeds the 20 MiB limit.",
        ),

        "INVALID_PDF_SIGNATURE": (
            422,
            "Invalid PDF document.",
        ),

        "DOCUMENT_ALREADY_EXISTS": (
            409,
            "Document identifier already exists.",
        ),
    }

    status, detail = responses.get(
        error.code,
        (
            503,
            "Private document storage is unavailable.",
        ),
    )

    return HTTPException(
        status_code=status,
        detail=detail,
        headers={"Cache-Control": "no-store"},
    )


def upload_quotation_document(
    db: Session,
    context: OrganizationContext,
    quotation_id: UUID,
    expected_updated_at: datetime,
    *,
    filename: str,
    content_type: str,
    pdf_bytes: bytes,
    storage: PrivatePDFStorage,
) -> QuotationDocumentUploadResponse:

    """
    Store a PDF and its database metadata.

    This function owns the database transaction.

    No AI extraction or blockchain request is
    performed during this transaction.
    """

    document_id = uuid4()

    stored = None

    commit_attempted = False

    try:

        # PHASE 1: Validate supplier authorization.

        ensure_supplier(context)

        if (
            not isinstance(expected_updated_at, datetime)
            or expected_updated_at.utcoffset() is None
        ):

            raise HTTPException(
                422,
                "Timezone-aware quotation revision required.",
            )

        # Validate the PDF before acquiring row locks.

        validate_pdf(
            filename,
            content_type,
            pdf_bytes,
        )

        # PHASE 2: Identify the owned quotation.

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

        # PHASE 3: Lock tender before quotation.

        tender = lock_open_tender(
            db,
            tender_id,
        )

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

        # PHASE 4: Ensure quotation remains editable.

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
                "Quotation changed. Reload before uploading.",
            )

        existing_commitment = db.execute(
            select(BidCommitment.id)
            .where(
                BidCommitment.quotation_id
                == quotation.id
            )
        ).scalar_one_or_none()

        if existing_commitment is not None:

            raise HTTPException(
                409,
                "Committed quotation cannot be modified.",
            )

        # PHASE 5: Enforce document count limit.

        document_count = db.execute(
            select(func.count())
            .select_from(QuotationDocument)
            .where(
                QuotationDocument.quotation_id
                == quotation.id
            )
        ).scalar_one()

        if document_count >= MAX_DOCUMENTS_PER_QUOTATION:

            raise HTTPException(
                409,
                "Maximum quotation document count reached.",
            )

        if tender.submission_deadline <= datetime.now(
            timezone.utc
        ):

            raise HTTPException(
                409,
                "Tender submission deadline has passed.",
            )

        # PHASE 6: Store the private PDF.

        stored = storage.store(
            quotation_id=quotation.id,

            document_id=document_id,

            filename=filename,

            content_type=content_type,

            pdf_bytes=pdf_bytes,
        )

        # PHASE 7: Persist document metadata.

        now = datetime.now(timezone.utc)

        document = QuotationDocument(
            id=document_id,

            quotation_id=quotation.id,

            uploaded_by=context.user_id,

            original_filename=stored.original_filename,

            storage_bucket=stored.storage_bucket,

            storage_path=stored.storage_path,

            content_type=stored.content_type,

            file_size_bytes=stored.file_size_bytes,

            document_hash=stored.document_hash,

            created_at=now,
        )

        db.add(document)

        # Advance revision for document-only changes.

        previous_updated_at = quotation.updated_at

        quotation.updated_at = max(
            now,

            previous_updated_at
            + timedelta(microseconds=1),
        )

        # PHASE 8: Record audit event.

        db.add(
            AuditLog(
                actor_id=context.user_id,

                actor_organization_id=context.organization_id,

                actor_role=context.role,

                tender_id=tender.id,

                quotation_id=quotation.id,

                event_type="QUOTATION_DOCUMENT_UPLOADED",

                resource_type="quotation_document",

                resource_id=document.id,

                outcome="success",

                verification_source="backend",

                event_details={
                    "document_id": str(document.id),

                    "file_size_bytes":
                        document.file_size_bytes,

                    "document_count":
                        document_count + 1,
                },
            )
        )

        db.flush()

        # Recheck the deadline before committing.

        if tender.submission_deadline <= datetime.now(
            timezone.utc
        ):

            raise HTTPException(
                409,
                "Tender submission deadline has passed.",
            )

        result = QuotationDocumentUploadResponse(
            document=QuotationDocumentResponse.model_validate(
                document
            ),

            quotation_updated_at=quotation.updated_at,
        )

        # A commit failure may have an uncertain outcome.
        # Do not delete the PDF after this point.

        commit_attempted = True

        db.commit()

        return result

    except Exception as exc:

        rollback_ok = False

        try:

            db.rollback()

            rollback_ok = True

        except Exception:

            logger.error(
                "Document rollback failed: document_id=%s",
                document_id,
            )

        if stored is not None:

            if not commit_attempted and rollback_ok:

                try:

                    storage.discard_uncommitted(
                        quotation_id=quotation_id,

                        document_id=document_id,

                        expected_size=stored.file_size_bytes,

                        expected_hash=stored.document_hash,
                    )

                except DocumentStorageError:

                    logger.error(
                        "Document cleanup required: document_id=%s",
                        document_id,
                    )

            else:

                # Preserve bytes until the database
                # transaction outcome is established.

                logger.error(
                    "Document reconciliation required: document_id=%s",
                    document_id,
                )

        if isinstance(exc, DocumentStorageError):

            raise storage_http_error(exc) from None

        raise


def list_quotation_documents(
    db: Session,
    context: OrganizationContext,
    quotation_id: UUID,
) -> list[QuotationDocumentResponse]:

    """
    Return document metadata for the owning supplier.

    This read-only operation does not expose PDF
    bytes, filesystem paths or storage credentials.
    """

    ensure_supplier(context)

    owned_quotation = db.execute(
        select(Quotation.id)
        .where(
            Quotation.id == quotation_id,

            Quotation.supplier_organization_id
            == context.organization_id,
        )
    ).scalar_one_or_none()

    if owned_quotation is None:

        raise HTTPException(
            404,
            "Quotation not found.",
            headers={"Cache-Control": "no-store"},
        )

    documents = db.execute(
        select(QuotationDocument)
        .where(
            QuotationDocument.quotation_id
            == quotation_id
        )
        .order_by(
            QuotationDocument.created_at.desc(),

            QuotationDocument.id.desc(),
        )
    ).scalars().all()

    return [
        QuotationDocumentResponse.model_validate(
            document
        )

        for document in documents
    ]
