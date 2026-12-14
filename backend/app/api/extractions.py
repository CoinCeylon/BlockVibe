"""Supplier-facing AI extraction endpoints."""

import os

from uuid import UUID

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    Response,
)

from sqlalchemy.orm import Session

from app.core.authorization import (
    OrganizationContext,
    require_supplier,
)

from app.core.database import get_db

from app.schemas.extraction import (
    ExtractionStartRequest,
    ExtractionAttemptResponse,
)

from app.services.ai_client import AIClient

from app.services.document_storage import (
    PrivatePDFStorage,
    DocumentStorageError,
)

from app.services.document_service import (
    storage_http_error,
)

from app.services.extraction_service import (
    run_document_extraction,
    list_document_extractions,
)


router = APIRouter(
    prefix="/api/v1/quotations",
    tags=["AI Extraction"],
)


def make_ai_client() -> AIClient:

    try:

        return AIClient(
            base_url=os.environ.get(
                "AI_SERVICE_URL",
                "http://127.0.0.1:8001",
            ),

            token=os.environ.get(
                "FAIRTENDER_AI_TOKEN",
                "",
            ),

            timeout_seconds=120.0,
        )

    except ValueError:

        raise HTTPException(
            503,
            "AI extraction service is not configured.",
            headers={"Cache-Control": "no-store"},
        ) from None


@router.post(
    "/{quotation_id}/documents/{document_id}/extract",
    response_model=ExtractionAttemptResponse,
)
def extract_document_endpoint(
    quotation_id: UUID,
    document_id: UUID,
    request: ExtractionStartRequest,
    response: Response,

    context: OrganizationContext = Depends(
        require_supplier
    ),

    auth_db: Session = Depends(get_db),
):

    response.headers["Cache-Control"] = "no-store"

    # Authorization has already produced an immutable
    # organization context.
    #
    # Release the shared authentication session before
    # the extraction workflow opens its own sessions.

    auth_db.close()

    # Validate configuration before creating an
    # extraction processing record.

    client = make_ai_client()

    try:

        storage = PrivatePDFStorage.from_env()

    except DocumentStorageError as exc:

        raise storage_http_error(exc) from None

    try:

        return run_document_extraction(
            context=context,
            quotation_id=quotation_id,
            document_id=document_id,
            expected_updated_at=request.expected_updated_at,
            storage=storage,
            ai_client=client,
        )

    except HTTPException as exc:

        exc.headers = {
            **(exc.headers or {}),
            "Cache-Control": "no-store",
        }

        raise


@router.get(
    "/{quotation_id}/documents/{document_id}/extractions",
    response_model=list[ExtractionAttemptResponse],
)
def list_extractions_endpoint(
    quotation_id: UUID,
    document_id: UUID,
    response: Response,

    context: OrganizationContext = Depends(
        require_supplier
    ),

    db: Session = Depends(get_db),
):

    response.headers["Cache-Control"] = "no-store"

    return list_document_extractions(
        db=db,
        context=context,
        quotation_id=quotation_id,
        document_id=document_id,
    )
