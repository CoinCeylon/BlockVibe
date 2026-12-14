"""Provisional procurement rule payload.

Do not use for live publication until the cross-component
payload contract has been approved.
"""

import json

from datetime import timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.commitments import canonical

from app.models import (
    Tender,
    TenderItem,
    TenderCriterion,
)

from app.services.evaluation_engine import (
    ALGORITHM_VERSION,
    validate_rules,
    require,
)


PAYLOAD_VERSION = "FairTender/rule/draft-1"


def serialize_deadline(value):

    require(
        value is not None
        and value.utcoffset() is not None,
        "Timezone-aware deadline required.",
    )

    return value.astimezone(
        timezone.utc
    ).isoformat(
        timespec="microseconds"
    ).replace("+00:00", "Z")


def build_rule_payload_from_records(
    tender,
    items,
    criteria,
):

    items = tuple(items)
    criteria = tuple(criteria)

    validate_rules(
        tender,
        items,
        criteria,
    )

    require(
        type(tender.rule_version) is int
        and 1 <= tender.rule_version <= 2147483647,
        "Invalid rule version.",
    )

    ordered_items = sorted(
        items,
        key=lambda item: item.position,
    )

    ordered_criteria = sorted(
        criteria,
        key=lambda criterion: criterion.position,
    )

    require(
        [item.position for item in ordered_items]
        == list(range(1, len(items) + 1)),
        "Invalid tender item positions.",
    )

    require(
        [
            criterion.position
            for criterion in ordered_criteria
        ]
        == list(range(1, len(criteria) + 1)),
        "Invalid tender criterion positions.",
    )

    payload = {
        "payload_version": PAYLOAD_VERSION,

        "tender_id": str(tender.id),

        "buyer_organization_id": str(
            tender.buyer_organization_id
        ),

        "rule_version": tender.rule_version,

        "reference": tender.reference,
        "title": tender.title,
        "description": tender.description,
        "category": tender.category,

        "budget_minor": tender.budget_minor,
        "currency": tender.currency,

        "submission_deadline": serialize_deadline(
            tender.submission_deadline
        ),

        "max_delivery_days": tender.max_delivery_days,

        "evaluation_method": tender.evaluation_method,

        "algorithm_version": ALGORITHM_VERSION,

        "tie_breaker": "earliest_submission_sequence",

        "business_timezone": "Asia/Colombo",

        "items": [
            {
                "tender_item_id": str(item.id),
                "position": item.position,
                "product_name": item.product_name,
                "description": item.description,
                "quantity": item.quantity,
                "unit": item.unit,

                "required_specifications":
                    item.required_specifications,

                "min_warranty_months":
                    item.min_warranty_months,
            }
            for item in ordered_items
        ],

        "criteria": [
            {
                "criterion_id": str(criterion.id),
                "position": criterion.position,
                "criterion_type": criterion.criterion_type,
                "name": criterion.name,
                "description": criterion.description,
                "parameters": criterion.parameters,
            }
            for criterion in ordered_criteria
        ],
    }

    # Validate canonical encoding and detach all
    # nested values from mutable database objects.

    return json.loads(canonical(payload))


def build_draft_rule_payload(
    db: Session,
    tender: Tender,
) -> dict:

    """
    The caller must hold the parent tender lock.

    This function is read-only and does not own
    the database transaction.
    """

    items = db.execute(
        select(TenderItem)
        .where(TenderItem.tender_id == tender.id)
        .order_by(TenderItem.position)
        .execution_options(populate_existing=True)
    ).scalars().all()

    criteria = db.execute(
        select(TenderCriterion)
        .where(TenderCriterion.tender_id == tender.id)
        .order_by(TenderCriterion.position)
        .execution_options(populate_existing=True)
    ).scalars().all()

    return build_rule_payload_from_records(
        tender,
        items,
        criteria,
    )
