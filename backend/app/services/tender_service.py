
from datetime import datetime, timezone
from uuid import UUID, uuid4

from fastapi import HTTPException

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.authorization import OrganizationContext


from app.models import (
    Tender,
    TenderItem,
    TenderCriterion,
    AuditLog,
)

from app.schemas.tender import (
    TenderCreateRequest,
    TenderSummaryResponse,
    TenderDetailResponse,
    TenderItemResponse,
    TenderCriterionResponse,
    TenderUpdateRequest,
    TenderCancelRequest,
)


# ==================================================
# TENDER VISIBILITY
# ==================================================

def accessible_tenders(context: OrganizationContext):

    statement = select(Tender)

    if context.role == "buyer":

        return statement.where(
            Tender.buyer_organization_id
            == context.organization_id
        )

    if context.role == "supplier":

        return statement.where(
            Tender.status == "published",
            Tender.published_at.is_not(None),
            Tender.submission_deadline
            > datetime.now(timezone.utc),
        )

    if context.role == "auditor":

        return statement.where(
            Tender.buyer_organization_id
            == context.organization_id,
            Tender.published_at.is_not(None),
        )

    raise HTTPException(
        status_code=403,
        detail="Insufficient permissions.",
    )


# ==================================================
# BUILD TENDER SUMMARY
# ==================================================

def build_tender_summary(
    tender: Tender,
) -> TenderSummaryResponse:

    return TenderSummaryResponse.model_validate(
        tender,
        from_attributes=True,
    )


# ==================================================
# BUILD COMPLETE TENDER RESPONSE
# ==================================================

def build_tender_detail(
    db: Session,
    tender: Tender,
) -> TenderDetailResponse:

    items = db.execute(
        select(TenderItem)
        .where(
            TenderItem.tender_id == tender.id
        )
        .order_by(TenderItem.position)
    ).scalars().all()

    criteria = db.execute(
        select(TenderCriterion)
        .where(
            TenderCriterion.tender_id == tender.id
        )
        .order_by(TenderCriterion.position)
    ).scalars().all()

    summary = build_tender_summary(tender)

    return TenderDetailResponse(
        **summary.model_dump(),

        description=tender.description,

        max_delivery_days=tender.max_delivery_days,

        evaluation_method=tender.evaluation_method,

        rule_version=tender.rule_version,

        rule_commitment=tender.rule_commitment,

        frozen_bid_set=tender.frozen_bid_set,

        items=[
            TenderItemResponse.model_validate(
                item,
                from_attributes=True,
            )
            for item in items
        ],

        criteria=[
            TenderCriterionResponse.model_validate(
                criterion,
                from_attributes=True,
            )
            for criterion in criteria
        ],
    )


# ==================================================
# CREATE DRAFT TENDER
# ==================================================

def create_draft_tender(
    db: Session,
    context: OrganizationContext,
    request: TenderCreateRequest,
) -> TenderDetailResponse:

    if context.role != "buyer":

        raise HTTPException(
            status_code=403,
            detail="Only buyers can create tenders.",
        )

    if request.submission_deadline <= datetime.now(
        timezone.utc
    ):

        raise HTTPException(
            status_code=422,
            detail="Submission deadline must be in the future.",
        )

    tender_id = uuid4()

    # Generate a unique, backend-controlled reference.

    reference = f"FT-{tender_id.hex.upper()}"

    try:

        tender = Tender(
            id=tender_id,

            buyer_organization_id=(
                context.organization_id
            ),

            created_by=context.user_id,

            reference=reference,

            title=request.title,

            description=request.description,

            category=request.category,

            budget_minor=request.budget_minor,

            currency=request.currency,

            submission_deadline=(
                request.submission_deadline
            ),

            max_delivery_days=request.max_delivery_days,

            evaluation_method=request.evaluation_method,

            status="draft",

            rule_version=1,
        )

        db.add(tender)
        db.flush()

        # Save requested products.

        for position, item in enumerate(
            request.items,
            start=1,
        ):

            db.add(
                TenderItem(
                    tender_id=tender.id,
                    position=position,
                    **item.model_dump(),
                )
            )

        # Save eligibility criteria.

        for position, criterion in enumerate(
            request.criteria,
            start=1,
        ):

            db.add(
                TenderCriterion(
                    tender_id=tender.id,
                    position=position,
                    **criterion.model_dump(),
                )
            )

        db.flush()

        # Record the creation event.

        audit = AuditLog(
            actor_id=context.user_id,

            actor_organization_id=(
                context.organization_id
            ),

            actor_role=context.role,

            tender_id=tender.id,

            event_type="TENDER_DRAFT_CREATED",

            resource_type="tender",

            resource_id=tender.id,

            outcome="success",

            verification_source="backend",

            event_details={
                "reference": tender.reference,
                "item_count": len(request.items),
                "criterion_count": len(
                    request.criteria
                ),
                "status": "draft",
            },
        )

        db.add(audit)
        db.flush()

        result = build_tender_detail(
            db,
            tender,
        )

        db.commit()

        return result

    except Exception:

        db.rollback()

        raise


# ==================================================
# LIST ACCESSIBLE TENDERS
# ==================================================

def list_tenders(
    db: Session,
    context: OrganizationContext,
    limit: int = 50,
    offset: int = 0,
) -> list[TenderSummaryResponse]:

    statement = (
        accessible_tenders(context)
        .order_by(
            Tender.created_at.desc(),
            Tender.id.desc(),
        )
        .offset(offset)
        .limit(limit)
    )

    tenders = db.execute(
        statement
    ).scalars().all()

    return [
        build_tender_summary(tender)
        for tender in tenders
    ]


# ==================================================
# GET ACCESSIBLE TENDER BY ID
# ==================================================

def get_tender(
    db: Session,
    context: OrganizationContext,
    tender_id: UUID,
) -> TenderDetailResponse:

    statement = accessible_tenders(
        context
    ).where(
        Tender.id == tender_id
    )

    tender = db.execute(
        statement
    ).scalar_one_or_none()

    if tender is None:

        raise HTTPException(
            status_code=404,
            detail="Tender not found.",
        )

    return build_tender_detail(
        db,
        tender,
    )



# ==================================================
# LOCK AND VERIFY AN OWNED DRAFT
# ==================================================

def lock_owned_draft(
    db: Session,
    context: OrganizationContext,
    tender_id: UUID,
    expected_rule_version: int,
) -> Tender:

    if context.role != "buyer":

        raise HTTPException(
            status_code=403,
            detail="Buyer permissions required.",
        )

    tender = db.execute(
        select(Tender)
        .where(
            Tender.id == tender_id,
            Tender.buyer_organization_id
            == context.organization_id,
        )
        .with_for_update()
        .execution_options(populate_existing=True)
    ).scalar_one_or_none()

    if tender is None:

        raise HTTPException(
            status_code=404,
            detail="Tender not found.",
        )

    if (
        tender.status != "draft"
        or tender.published_at is not None
        or tender.rule_commitment is not None
        or tender.frozen_bid_set is not None
    ):

        raise HTTPException(
            status_code=409,
            detail="Only uncommitted draft tenders can be modified.",
        )

    if tender.rule_version != expected_rule_version:

        raise HTTPException(
            status_code=409,
            detail="Tender version conflict. Retrieve the latest tender.",
        )

    if tender.rule_version >= 2147483647:

        raise HTTPException(
            status_code=409,
            detail="Tender revision limit reached.",
        )

    return tender


# ==================================================
# UPDATE ITEMS OR CRITERIA IN PLACE
# ==================================================

def update_draft_rows(
    db: Session,
    model,
    tender_id: UUID,
    requested_rows,
):

    existing_rows = db.execute(
        select(model)
        .where(model.tender_id == tender_id)
        .order_by(model.position)
    ).scalars().all()

    if len(requested_rows) < len(existing_rows):

        raise HTTPException(
            status_code=409,
            detail=(
                "Removing existing items or criteria "
                "is not supported yet."
            ),
        )

    for position, request_row in enumerate(
        requested_rows,
        start=1,
    ):

        values = request_row.model_dump()

        if position <= len(existing_rows):

            existing = existing_rows[position - 1]

            for field, value in values.items():

                setattr(existing, field, value)

        else:

            db.add(
                model(
                    tender_id=tender_id,
                    position=position,
                    **values,
                )
            )


# ==================================================
# RECORD TENDER AUDIT EVENT
# ==================================================

def add_tender_audit(
    db: Session,
    context: OrganizationContext,
    tender: Tender,
    event_type: str,
    details: dict,
):

    db.add(
        AuditLog(
            actor_id=context.user_id,
            actor_organization_id=context.organization_id,
            actor_role=context.role,
            tender_id=tender.id,
            event_type=event_type,
            resource_type="tender",
            resource_id=tender.id,
            outcome="success",
            verification_source="backend",
            event_details=details,
        )
    )


# ==================================================
# UPDATE DRAFT TENDER
# ==================================================

def update_draft_tender(
    db: Session,
    context: OrganizationContext,
    tender_id: UUID,
    request: TenderUpdateRequest,
) -> TenderDetailResponse:

    try:

        tender = lock_owned_draft(
            db,
            context,
            tender_id,
            request.expected_rule_version,
        )

        supplied = (
            request.model_fields_set
            - {"expected_rule_version"}
        )

        previous_version = tender.rule_version

        scalar_fields = {
            "title",
            "description",
            "category",
            "budget_minor",
            "submission_deadline",
            "max_delivery_days",
        }

        for field in supplied & scalar_fields:

            setattr(
                tender,
                field,
                getattr(request, field),
            )

        if tender.submission_deadline <= datetime.now(
            timezone.utc
        ):

            raise HTTPException(
                status_code=422,
                detail="Submission deadline must be in the future.",
            )

        if "items" in supplied:

            update_draft_rows(
                db,
                TenderItem,
                tender.id,
                request.items,
            )

        if "criteria" in supplied:

            update_draft_rows(
                db,
                TenderCriterion,
                tender.id,
                request.criteria,
            )

        tender.rule_version += 1

        add_tender_audit(
            db,
            context,
            tender,
            "TENDER_DRAFT_UPDATED",
            {
                "updated_fields": sorted(supplied),
                "previous_rule_version": previous_version,
                "new_rule_version": tender.rule_version,
            },
        )

        db.flush()

        result = build_tender_detail(
            db,
            tender,
        )

        db.commit()

        return result

    except Exception:

        db.rollback()

        raise


# ==================================================
# CANCEL DRAFT TENDER
# ==================================================

def cancel_draft_tender(
    db: Session,
    context: OrganizationContext,
    tender_id: UUID,
    request: TenderCancelRequest,
) -> TenderDetailResponse:

    try:

        tender = lock_owned_draft(
            db,
            context,
            tender_id,
            request.expected_rule_version,
        )

        tender.status = "cancelled"

        tender.rule_version += 1

        add_tender_audit(
            db,
            context,
            tender,
            "TENDER_DRAFT_CANCELLED",
            {
                "reason": request.reason,
                "previous_status": "draft",
                "new_status": "cancelled",
                "rule_version": tender.rule_version,
            },
        )

        db.flush()

        result = build_tender_detail(
            db,
            tender,
        )

        db.commit()

        return result

    except Exception:

        db.rollback()

        raise
