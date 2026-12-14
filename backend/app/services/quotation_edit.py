
"""Authorized supplier quotation editing."""

from datetime import datetime, timedelta, timezone
from uuid import UUID, uuid4

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.authorization import OrganizationContext

from app.models import (
    AuditLog,
    BidCommitment,
    Quotation,
    QuotationItem,
    TenderItem,
)

from app.schemas.quotation import QuotationDetailResponse

from app.schemas.quotation_edit import (
    QuotationEditRequest,
)

from app.services.quotation_service import (
    ensure_supplier,
    lock_open_tender,
    build_quotation_detail,
)


def update_draft_quotation(
    db: Session,
    context: OrganizationContext,
    quotation_id: UUID,
    request: QuotationEditRequest,
) -> QuotationDetailResponse:

    try:

        ensure_supplier(context)

        # Identify the owned quotation's tender.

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

        # Lock tender before quotation.
        # All future submission operations must use
        # the same lock ordering.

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

        # Only unconfirmed draft quotations are editable.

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

        # Prevent stale browser updates.

        if (
            quotation.updated_at
            != request.expected_updated_at
        ):
            raise HTTPException(
                409,
                "Quotation changed. Reload before editing.",
            )

        # A committed quotation must not be modified.

        existing_commitment = db.execute(
            select(BidCommitment.id)
            .where(
                BidCommitment.quotation_id == quotation.id
            )
        ).scalar_one_or_none()

        if existing_commitment is not None:
            raise HTTPException(
                409,
                "Committed quotation cannot be edited.",
            )

        # Validate all tender-item references.

        requested_item_ids = {
            item.tender_item_id
            for item in request.items
            if item.tender_item_id is not None
        }

        if requested_item_ids:

            allowed_item_ids = set(
                db.execute(
                    select(TenderItem.id)
                    .where(
                        TenderItem.tender_id == tender.id
                    )
                ).scalars().all()
            )

            if not requested_item_ids <= allowed_item_ids:
                raise HTTPException(
                    422,
                    "Invalid tender item reference.",
                )

        # Lock the existing quotation items.

        existing_items = db.execute(
            select(QuotationItem)
            .where(
                QuotationItem.quotation_id == quotation.id
            )
            .order_by(QuotationItem.position)
            .with_for_update()
            .execution_options(populate_existing=True)
        ).scalars().all()

        if [
            item.position for item in existing_items
        ] != list(range(1, len(existing_items) + 1)):

            raise HTTPException(
                409,
                "Quotation item positions are inconsistent.",
            )

        # Runtime database role does not have DELETE
        # privileges for quotation items.

        if len(request.items) < len(existing_items):
            raise HTTPException(
                409,
                "Removing quotation items is not supported yet.",
            )

        # Update all editable scalar fields.

        editable_fields = (
            "supplier_name",
            "quotation_reference",
            "quotation_date",
            "subtotal_minor",
            "tax_minor",
            "discount_minor",
            "total_price_minor",
            "delivery_days",
            "valid_until",
            "payment_terms",
        )

        for field in editable_fields:

            setattr(
                quotation,
                field,
                getattr(request, field),
            )

        # Update existing positions and append new rows.

        for position, item_data in enumerate(
            request.items,
            start=1,
        ):

            if position <= len(existing_items):

                item = existing_items[position - 1]

            else:

                item = QuotationItem(
                    id=uuid4(),
                    quotation_id=quotation.id,
                    position=position,
                )

                db.add(item)

            for field, value in (
                item_data.model_dump().items()
            ):

                setattr(item, field, value)

        # Explicitly advance the optimistic concurrency
        # token, including item-only updates.

        previous_updated_at = quotation.updated_at

        quotation.updated_at = max(
            datetime.now(timezone.utc),
            previous_updated_at
            + timedelta(microseconds=1),
        )

        # Record the change without storing private
        # quotation contents in the audit log.

        db.add(
            AuditLog(
                actor_id=context.user_id,
                actor_organization_id=context.organization_id,
                actor_role=context.role,

                tender_id=tender.id,
                quotation_id=quotation.id,

                event_type="QUOTATION_DRAFT_UPDATED",
                resource_type="quotation",
                resource_id=quotation.id,

                outcome="success",
                verification_source="backend",

                event_details={
                    "item_count": len(request.items),
                    "status": "draft",
                    "previous_updated_at":
                        previous_updated_at.isoformat(),
                    "updated_at":
                        quotation.updated_at.isoformat(),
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

        result = build_quotation_detail(
            db,
            quotation,
        )

        db.commit()

        return result

    except Exception:

        db.rollback()

        raise
