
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
