
from datetime import datetime, timezone
from uuid import UUID, uuid4

from fastapi import HTTPException

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.authorization import OrganizationContext
from app.core.commitments import is_hash

from app.models import (
    Tender,
    Quotation,
    QuotationItem,
    BlockchainAnchor,
    AuditLog,
)

from app.schemas.quotation import (
    QuotationCreateRequest,
    QuotationSummaryResponse,
    QuotationDetailResponse,
    QuotationItemResponse,
)


# ==================================================
# SUPPLIER AUTHORIZATION
# ==================================================

def ensure_supplier(
    context: OrganizationContext,
):

    if (
        context.role != "supplier"
        or context.organization_type != "supplier"
    ):

        raise HTTPException(
            status_code=403,
            detail="Supplier permissions required.",
        )


# ==================================================
# QUOTATION VISIBILITY
# ==================================================

def accessible_quotations(
    context: OrganizationContext,
):

    ensure_supplier(context)

    return select(Quotation).where(
        Quotation.supplier_organization_id
        == context.organization_id
    )


# ==================================================
# BUILD QUOTATION SUMMARY
# ==================================================

def build_quotation_summary(
    quotation: Quotation,
) -> QuotationSummaryResponse:

    return QuotationSummaryResponse.model_validate(
        quotation,
        from_attributes=True,
    )


# ==================================================
# BUILD COMPLETE QUOTATION RESPONSE
# ==================================================

def build_quotation_detail(
    db: Session,
    quotation: Quotation,
) -> QuotationDetailResponse:

    items = db.execute(
        select(QuotationItem)
        .where(
            QuotationItem.quotation_id
            == quotation.id
        )
        .order_by(QuotationItem.position)
    ).scalars().all()

    summary = build_quotation_summary(
        quotation
    )

    return QuotationDetailResponse(
        **summary.model_dump(),

        schema_version=quotation.schema_version,

        quotation_date=quotation.quotation_date,

        subtotal_minor=quotation.subtotal_minor,

        tax_minor=quotation.tax_minor,

        discount_minor=quotation.discount_minor,

        delivery_days=quotation.delivery_days,

        valid_until=quotation.valid_until,

        payment_terms=quotation.payment_terms,

        submission_sequence=(
            quotation.submission_sequence
        ),

        items=[
            QuotationItemResponse.model_validate(
                item,
                from_attributes=True,
            )
            for item in items
        ],
    )


# ==================================================
# VERIFY OPEN AND ANCHORED TENDER
# ==================================================

def lock_open_tender(
    db: Session,
    tender_id: UUID,
) -> Tender:

    tender = db.execute(
        select(Tender)
        .where(
            Tender.id == tender_id,
            Tender.status == "published",
            Tender.published_at.is_not(None),
        )
        .with_for_update()
        .execution_options(
            populate_existing=True
        )
    ).scalar_one_or_none()

    if tender is None:

        raise HTTPException(
            status_code=404,
            detail="Tender not available.",
        )

    if (
        tender.submission_deadline
        <= datetime.now(timezone.utc)
        or tender.closed_at is not None
        or tender.frozen_bid_set is not None
    ):

        raise HTTPException(
            status_code=404,
            detail="Tender not available.",
        )

    if not is_hash(tender.rule_commitment):

        raise HTTPException(
            status_code=409,
            detail="Tender rule commitment unavailable.",
        )

    anchor_id = db.execute(
        select(BlockchainAnchor.id)
        .where(
            BlockchainAnchor.tender_id == tender.id,

            BlockchainAnchor.kind == "rule",

            BlockchainAnchor.quotation_id.is_(None),

            BlockchainAnchor.commitment
            == tender.rule_commitment,

            BlockchainAnchor.network == "preprod",

            BlockchainAnchor.status == "confirmed",

            BlockchainAnchor.cardano_tx_id.is_not(None),

            BlockchainAnchor.confirmed_at.is_not(None),

            BlockchainAnchor.confirmations >= 2,
        )
    ).scalar_one_or_none()

    if anchor_id is None:

        raise HTTPException(
            status_code=409,
            detail="Confirmed rule anchor unavailable.",
        )

    return tender


# ==================================================
# CREATE QUOTATION DRAFT
# ==================================================

def create_draft_quotation(
    db: Session,
    context: OrganizationContext,
    request: QuotationCreateRequest,
) -> QuotationDetailResponse:

    ensure_supplier(context)

    try:

        tender = lock_open_tender(
            db,
            request.tender_id,
        )

        existing_id = db.execute(
            select(Quotation.id)
            .where(
                Quotation.tender_id == tender.id,

                Quotation.supplier_organization_id
                == context.organization_id,
            )
        ).scalar_one_or_none()

        if existing_id is not None:

            raise HTTPException(
                status_code=409,
                detail=(
                    "A quotation already exists "
                    "for this tender."
                ),
            )

        if (
            tender.submission_deadline
            <= datetime.now(timezone.utc)
        ):

            raise HTTPException(
                status_code=404,
                detail="Tender not available.",
            )

        quotation = Quotation(
            id=uuid4(),

            tender_id=tender.id,

            supplier_organization_id=(
                context.organization_id
            ),

            created_by=context.user_id,

            schema_version="1.0",

            currency="LKR",

            status="draft",
        )

        db.add(quotation)

        db.flush()

        audit = AuditLog(
            actor_id=context.user_id,

            actor_organization_id=(
                context.organization_id
            ),

            actor_role=context.role,

            tender_id=tender.id,

            quotation_id=quotation.id,

            event_type="QUOTATION_DRAFT_CREATED",

            resource_type="quotation",

            resource_id=quotation.id,

            outcome="success",

            verification_source="backend",

            event_details={
                "status": "draft",
                "schema_version": "1.0",
            },
        )

        db.add(audit)

        db.flush()

        result = build_quotation_detail(
            db,
            quotation,
        )

        db.commit()

        return result

    except IntegrityError as exc:

        db.rollback()

        diagnostic = getattr(
            exc.orig,
            "diag",
            None,
        )

        constraint = getattr(
            diagnostic,
            "constraint_name",
            None,
        )

        if (
            constraint
            == "uq_quotations_tender_supplier"
        ):

            raise HTTPException(
                status_code=409,
                detail=(
                    "A quotation already exists "
                    "for this tender."
                ),
            ) from None

        raise

    except Exception:

        db.rollback()

        raise


# ==================================================
# LIST SUPPLIER QUOTATIONS
# ==================================================

def list_quotations(
    db: Session,
    context: OrganizationContext,
    limit: int = 50,
    offset: int = 0,
) -> list[QuotationSummaryResponse]:

    statement = (
        accessible_quotations(context)
        .order_by(
            Quotation.created_at.desc(),
            Quotation.id.desc(),
        )
        .limit(limit)
        .offset(offset)
    )

    quotations = db.execute(
        statement
    ).scalars().all()

    return [
        build_quotation_summary(quotation)
        for quotation in quotations
    ]


# ==================================================
# RETRIEVE OWN QUOTATION
# ==================================================

def get_quotation(
    db: Session,
    context: OrganizationContext,
    quotation_id: UUID,
) -> QuotationDetailResponse:

    statement = (
        accessible_quotations(context)
        .where(
            Quotation.id == quotation_id
        )
    )

    quotation = db.execute(
        statement
    ).scalar_one_or_none()

    if quotation is None:

        raise HTTPException(
            status_code=404,
            detail="Quotation not found.",
            headers={
                "Cache-Control": "no-store"
            },
        )

    return build_quotation_detail(
        db,
        quotation,
    )
