
from uuid import UUID

from fastapi import (
    APIRouter,
    Depends,
    Query,
    Response,
)

from sqlalchemy.orm import Session

from app.core.database import get_db

from app.core.authorization import (
    OrganizationContext,
    require_supplier,
)

from app.schemas.quotation import (
    QuotationCreateRequest,
    QuotationSummaryResponse,
    QuotationDetailResponse,
)

from app.services.quotation_service import (
    create_draft_quotation,
    list_quotations,
    get_quotation,
)


router = APIRouter(
    prefix="/api/v1/quotations",
    tags=["Quotations"],
)


# ==================================================
# CREATE QUOTATION
# ==================================================

@router.post(
    "",
    response_model=QuotationDetailResponse,
    status_code=201,
)
def create_quotation_endpoint(

    request: QuotationCreateRequest,

    response: Response,

    context: OrganizationContext = Depends(
        require_supplier
    ),

    db: Session = Depends(get_db),

):

    response.headers["Cache-Control"] = "no-store"

    return create_draft_quotation(
        db=db,
        context=context,
        request=request,
    )


# ==================================================
# LIST OWN QUOTATIONS
# ==================================================

@router.get(
    "",
    response_model=list[
        QuotationSummaryResponse
    ],
)
def list_quotations_endpoint(

    response: Response,

    limit: int = Query(
        default=50,
        ge=1,
        le=100,
    ),

    offset: int = Query(
        default=0,
        ge=0,
    ),

    context: OrganizationContext = Depends(
        require_supplier
    ),

    db: Session = Depends(get_db),

):

    response.headers["Cache-Control"] = "no-store"

    return list_quotations(
        db=db,
        context=context,
        limit=limit,
        offset=offset,
    )


# ==================================================
# GET OWN QUOTATION DETAILS
# ==================================================

@router.get(
    "/{quotation_id}",
    response_model=QuotationDetailResponse,
)
def get_quotation_endpoint(

    quotation_id: UUID,

    response: Response,

    context: OrganizationContext = Depends(
        require_supplier
    ),

    db: Session = Depends(get_db),

):

    response.headers["Cache-Control"] = "no-store"

    return get_quotation(
        db=db,
        context=context,
        quotation_id=quotation_id,
    )



# ==================================================
# UPDATE OWN DRAFT QUOTATION
# ==================================================

from app.schemas.quotation_edit import (
    QuotationEditRequest,
)

from app.services.quotation_edit import (
    update_draft_quotation,
)


@router.patch(
    "/{quotation_id}",
    response_model=QuotationDetailResponse,
)
def update_quotation_endpoint(
    quotation_id: UUID,
    request: QuotationEditRequest,
    response: Response,

    context: OrganizationContext = Depends(
        require_supplier
    ),

    db: Session = Depends(get_db),
):

    response.headers["Cache-Control"] = "no-store"

    return update_draft_quotation(
        db=db,
        context=context,
        quotation_id=quotation_id,
        request=request,
    )


# ==================================================
# CONFIRM SUPPLIER QUOTATION
# ==================================================

from fastapi import HTTPException

from app.schemas.quotation_confirmation import (
    QuotationConfirmRequest,
    QuotationConfirmationResponse,
)

from app.services.quotation_confirmation import (
    confirm_quotation,
)

from app.services.document_storage import (
    PrivatePDFStorage,
    DocumentStorageError,
)

from app.services.document_service import (
    storage_http_error,
)


@router.post(
    "/{quotation_id}/confirm",
    response_model=QuotationConfirmationResponse,
)
def confirm_quotation_endpoint(
    quotation_id: UUID,
    request: QuotationConfirmRequest,
    response: Response,

    context: OrganizationContext = Depends(
        require_supplier
    ),

    db: Session = Depends(get_db),
):

    response.headers["Cache-Control"] = "no-store"

    try:

        storage = PrivatePDFStorage.from_env()

    except DocumentStorageError as exc:

        raise storage_http_error(exc) from None

    try:

        return confirm_quotation(
            db=db,
            context=context,
            quotation_id=quotation_id,
            request=request,
            storage=storage,
        )

    except HTTPException as exc:

        exc.headers = {
            **(exc.headers or {}),
            "Cache-Control": "no-store",
        }

        raise


# ==================================================
# SUPPLIER BID SUBMISSION
# ==================================================

import asyncio

from app.integrations.cardano import (
    CardanoClient,
    CardanoConfig,
    CardanoError,
)

from app.schemas.bid_submission import (
    BidSubmitRequest,
    BidSubmissionStatus,
)

from app.services.bid_submission import (
    get_submission_status,
    dispatch_bid_submission,
    ensure_submission_enabled,
)


@router.get(
    "/{quotation_id}/submission",
    response_model=BidSubmissionStatus,
)
def get_bid_submission_endpoint(
    quotation_id: UUID,
    response: Response,
    context: OrganizationContext = Depends(require_supplier),
    db: Session = Depends(get_db),
):

    response.headers["Cache-Control"] = "no-store"

    try:

        return get_submission_status(
            db, context, quotation_id
        )

    except HTTPException as exc:

        exc.headers = {
            **(exc.headers or {}),
            "Cache-Control": "no-store",
        }

        raise


async def execute_submission_request(
    context,
    quotation_id,
    expected_updated_at,
    config,
    storage,
):

    async with CardanoClient(config) as cardano:

        return await dispatch_bid_submission(
            context,
            quotation_id,
            expected_updated_at,
            cardano=cardano,
            storage=storage,
        )


@router.post(
    "/{quotation_id}/submit",
    response_model=BidSubmissionStatus,
)
def submit_bid_endpoint(
    quotation_id: UUID,
    request: BidSubmitRequest,
    response: Response,
    context: OrganizationContext = Depends(require_supplier),
    db: Session = Depends(get_db),
):

    response.headers["Cache-Control"] = "no-store"

    try:

        try:

            current = get_submission_status(
                db, context, quotation_id
            )

            if current.submission_state == "ACCEPTED":
                return current

            if current.quotation_updated_at != (
                request.expected_updated_at
            ):
                raise HTTPException(
                    409, "Quotation changed. Reload."
                )

            if not current.is_confirmed:
                raise HTTPException(
                    409, "Quotation must be confirmed first."
                )

            ensure_submission_enabled()

            if current.submission_state not in (
                "NOT_STARTED",
                "PENDING",
                "RECONCILIATION_REQUIRED",
            ):
                raise HTTPException(
                    409, "Submission state requires review."
                )

            try:

                config = CardanoConfig.from_env()

            except ValueError:

                raise HTTPException(
                    503, "Cardano service is not configured."
                ) from None

            storage = PrivatePDFStorage.from_env()

        finally:

            db.close()

        return asyncio.run(
            execute_submission_request(
                context,
                quotation_id,
                request.expected_updated_at,
                config,
                storage,
            )
        )

    except DocumentStorageError as exc:

        raise storage_http_error(exc) from None

    except CardanoError as exc:

        raise HTTPException(
            409 if exc.requires_reconciliation else 503,
            "Blockchain operation unresolved or unavailable. "
            "Refresh submission status.",
            headers={"Cache-Control": "no-store"},
        ) from None

    except HTTPException as exc:

        exc.headers = {
            **(exc.headers or {}),
            "Cache-Control": "no-store",
        }

        raise
