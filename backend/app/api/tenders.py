
from uuid import UUID

from fastapi import (
    APIRouter,
    Depends,
    Query,
    Response,
)

from sqlalchemy.orm import Session

from app.schemas.publication import PublicationStatusResponse

from app.services.publication_service import get_publication_status

from app.core.database import get_db


from app.core.authorization import (
    OrganizationContext,
    require_buyer,
    require_roles,
)

from app.schemas.tender import (
    TenderCreateRequest,
    TenderSummaryResponse,
    TenderDetailResponse,
    TenderUpdateRequest,
    TenderCancelRequest,
)

from app.services.tender_service import (
    create_draft_tender,
    list_tenders,
    get_tender,
    update_draft_tender,
    cancel_draft_tender,
)


router = APIRouter(
    prefix="/api/v1/tenders",
    tags=["Tenders"],
)


require_tender_reader = require_roles(
    "buyer",
    "supplier",
    "auditor",
)


# ==================================================
# CREATE TENDER
# ==================================================

@router.post(
    "",
    response_model=TenderDetailResponse,
    status_code=201,
)
def create_tender_endpoint(

    request: TenderCreateRequest,

    response: Response,

    context: OrganizationContext = Depends(
        require_buyer
    ),

    db: Session = Depends(get_db),

):

    response.headers["Cache-Control"] = "no-store"

    return create_draft_tender(
        db=db,
        context=context,
        request=request,
    )


# ==================================================
# LIST TENDERS
# ==================================================

@router.get(
    "",
    response_model=list[TenderSummaryResponse],
)
def list_tenders_endpoint(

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
        require_tender_reader
    ),

    db: Session = Depends(get_db),

):

    response.headers["Cache-Control"] = "no-store"

    return list_tenders(
        db=db,
        context=context,
        limit=limit,
        offset=offset,
    )


# ==================================================
# GET TENDER DETAILS
# ==================================================

@router.get(
    "/{tender_id}",
    response_model=TenderDetailResponse,
)
def get_tender_endpoint(

    tender_id: UUID,

    response: Response,

    context: OrganizationContext = Depends(
        require_tender_reader
    ),

    db: Session = Depends(get_db),

):

    response.headers["Cache-Control"] = "no-store"

    return get_tender(
        db=db,
        context=context,
        tender_id=tender_id,
    )



# ==================================================
# UPDATE DRAFT TENDER
# ==================================================

@router.patch(
    "/{tender_id}",
    response_model=TenderDetailResponse,
)
def update_tender_endpoint(

    tender_id: UUID,

    request: TenderUpdateRequest,

    response: Response,

    context: OrganizationContext = Depends(
        require_buyer
    ),

    db: Session = Depends(get_db),

):

    response.headers["Cache-Control"] = "no-store"

    return update_draft_tender(
        db=db,
        context=context,
        tender_id=tender_id,
        request=request,
    )


# ==================================================
# CANCEL DRAFT TENDER
# ==================================================

@router.post(
    "/{tender_id}/cancel",
    response_model=TenderDetailResponse,
)
def cancel_tender_endpoint(

    tender_id: UUID,

    request: TenderCancelRequest,

    response: Response,

    context: OrganizationContext = Depends(
        require_buyer
    ),

    db: Session = Depends(get_db),

):

    response.headers["Cache-Control"] = "no-store"

    return cancel_draft_tender(
        db=db,
        context=context,
        tender_id=tender_id,
        request=request,
    )


# ==================================================
# GET TENDER PUBLICATION STATUS
# ==================================================

@router.get(
    "/{tender_id}/publication",
    response_model=PublicationStatusResponse,
)
def get_publication_status_endpoint(

    tender_id: UUID,

    response: Response,

    context: OrganizationContext = Depends(
        require_buyer
    ),

    db: Session = Depends(get_db),

):

    response.headers["Cache-Control"] = "no-store"

    return get_publication_status(
        db=db,
        context=context,
        tender_id=tender_id,
    )


# ==================================================
# PUBLISH TENDER
# ==================================================

import asyncio
import os

from fastapi import HTTPException

from app.integrations.cardano import (
    CardanoClient,
    CardanoConfig,
    CardanoError,
)

from app.schemas.publication import TenderPublishRequest

from app.services.publication_dispatcher import (
    dispatch_publication,
)

from app.services.rule_payload import (
    PAYLOAD_VERSION,
    build_draft_rule_payload,
)


def publication_http_error(status_code, detail):

    return HTTPException(
        status_code=status_code,
        detail=detail,
        headers={"Cache-Control": "no-store"},
    )


async def execute_publication_request(
    config,
    context,
    tender_id,
    expected_rule_version,
):

    async with CardanoClient(config) as cardano:

        return await dispatch_publication(
            context,
            tender_id,
            expected_rule_version,
            cardano=cardano,
            build_rule_payload=build_draft_rule_payload,
        )


@router.post(
    "/{tender_id}/publish",
    response_model=PublicationStatusResponse,
)
def publish_tender_endpoint(
    tender_id: UUID,
    request: TenderPublishRequest,
    response: Response,
    context: OrganizationContext = Depends(
        require_buyer
    ),
    auth_db: Session = Depends(get_db),
):

    response.headers["Cache-Control"] = "no-store"

    try:

        # Verify ownership before contacting Cardano.

        current = get_publication_status(
            auth_db,
            context,
            tender_id,
        )

        if current.rule_version != request.expected_rule_version:

            raise publication_http_error(
                409,
                "Tender revision conflict.",
            )

        # Already published tenders are idempotent.
        # No Cardano connection is needed.

        if current.publication_state == "PUBLISHED":

            return current

        if current.deadline_passed:

            raise publication_http_error(
                409,
                "Tender submission deadline has passed.",
            )

        if current.publication_state not in (
            "NOT_STARTED",
            "PENDING",
            "RECONCILIATION_REQUIRED",
            "CONFIRMED_AWAITING_PUBLICATION",
        ):

            raise publication_http_error(
                409,
                "Tender publication state requires review.",
            )

        # Default-disabled integration gate.
        # Enable only for an approved payload version.

        if os.environ.get(
            "FAIRTENDER_APPROVED_RULE_PAYLOAD_VERSION"
        ) != PAYLOAD_VERSION:

            raise publication_http_error(
                503,
                "Tender publication is not enabled.",
            )

        # Validate service configuration before
        # creating blockchain operation records.

        try:

            config = CardanoConfig.from_env()

        except ValueError:

            raise publication_http_error(
                503,
                "Cardano service is not configured.",
            ) from None

    except HTTPException as exc:

        exc.headers = {
            **(exc.headers or {}),
            "Cache-Control": "no-store",
        }

        raise

    finally:

        # Release the authentication database session.
        # Publication phases use their own sessions.

        auth_db.close()

    try:

        # The synchronous FastAPI endpoint runs in a
        # worker thread. The async Cardano client is
        # created and closed inside this event loop.

        return asyncio.run(
            execute_publication_request(
                config,
                context,
                tender_id,
                request.expected_rule_version,
            )
        )

    except CardanoError as exc:

        if exc.requires_reconciliation:

            raise publication_http_error(
                409,
                "Blockchain operation requires reconciliation. "
                "Refresh publication status.",
            ) from None

        # A read failure or rejection does not clear
        # uncertainty from any previous submission.

        raise publication_http_error(
            503,
            "Cardano operation unavailable. "
            "Refresh publication status.",
        ) from None

    except HTTPException as exc:

        exc.headers = {
            **(exc.headers or {}),
            "Cache-Control": "no-store",
        }

        raise


# ==================================================
# BUYER TENDER CLOSURE
# ==================================================
from app.schemas.closure import TenderCloseRequest, ClosureStatusResponse
from app.services.closure_service import (
    get_closure_status, validate_close_request, dispatch_closure,
)


@router.get("/{tender_id}/closure", response_model=ClosureStatusResponse)
def get_closure_endpoint(
    tender_id: UUID, response: Response,
    context: OrganizationContext = Depends(require_buyer),
    db: Session = Depends(get_db),
):
    response.headers["Cache-Control"] = "no-store"
    try:
        return get_closure_status(db, context, tender_id)
    except HTTPException as exc:
        exc.headers = {**(exc.headers or {}), "Cache-Control": "no-store"}
        raise


@router.post("/{tender_id}/close", response_model=ClosureStatusResponse)
def close_tender_endpoint(
    tender_id: UUID, request: TenderCloseRequest, response: Response,
    context: OrganizationContext = Depends(require_buyer),
    auth_db: Session = Depends(get_db),
):
    response.headers["Cache-Control"] = "no-store"
    try:
        current = get_closure_status(auth_db, context, tender_id)
        validate_close_request(current, request.expected_rule_version)
        if current.closure_state in ("CLOSED", "NO_BIDS"):
            return current
    except HTTPException as exc:
        exc.headers = {**(exc.headers or {}), "Cache-Control": "no-store"}
        raise
    finally:
        auth_db.close()
    try:
        return asyncio.run(dispatch_closure(context, tender_id, request.expected_rule_version))
    except CardanoError as exc:
        if exc.requires_reconciliation:
            raise publication_http_error(409, "Blockchain operation requires reconciliation. Refresh closure status.") from None
        raise publication_http_error(503, "Cardano operation unavailable. Refresh closure status.") from None
    except HTTPException as exc:
        exc.headers = {**(exc.headers or {}), "Cache-Control": "no-store"}
        raise
