"""Financial and structural validation of supplier-confirmed quotations."""

from datetime import date
from uuid import UUID

from fastapi import HTTPException

from app.core.commitments import (
    MAX_SAFE_INTEGER,
    canonical,
)


def require(condition, message):

    if not condition:

        raise HTTPException(
            status_code=422,
            detail=message,
        )


def valid_money(value):

    return (
        type(value) is int
        and 0 <= value <= MAX_SAFE_INTEGER
    )


def nonempty_text(value):

    return (
        isinstance(value, str)
        and bool(value.strip())
    )


def validate_complete_quotation(
    quotation,
    items,
    tender_item_ids: set[UUID],
    *,
    today: date,
) -> None:

    require(
        quotation.schema_version == "1.0",
        "Unsupported quotation schema.",
    )

    require(
        nonempty_text(quotation.supplier_name),
        "Supplier name is required.",
    )

    require(
        nonempty_text(quotation.quotation_reference),
        "Quotation reference is required.",
    )

    require(
        quotation.currency == "LKR",
        "Quotation currency must be LKR.",
    )

    require(
        type(quotation.quotation_date) is date
        and quotation.quotation_date <= today,
        "Valid quotation date required.",
    )

    require(
        type(quotation.valid_until) is date
        and quotation.valid_until >= today
        and quotation.valid_until >= quotation.quotation_date,
        "Quotation validity has expired or is invalid.",
    )

    require(
        type(quotation.delivery_days) is int
        and 1 <= quotation.delivery_days <= 3650,
        "Valid delivery period required.",
    )

    require(
        1 <= len(items) <= 100,
        "Quotation must contain between 1 and 100 items.",
    )

    require(
        [item.position for item in items]
        == list(range(1, len(items) + 1)),
        "Quotation item positions are inconsistent.",
    )

    subtotal = 0

    for item in items:

        require(
            nonempty_text(item.description),
            f"Item {item.position}: description required.",
        )

        require(
            isinstance(item.tender_item_id, UUID)
            and item.tender_item_id in tender_item_ids,
            f"Item {item.position}: valid tender item required.",
        )

        require(
            type(item.quantity) is int
            and 1 <= item.quantity <= 1000000,
            f"Item {item.position}: invalid quantity.",
        )

        require(
            valid_money(item.unit_price_minor),
            f"Item {item.position}: invalid unit price.",
        )

        require(
            valid_money(item.line_total_minor),
            f"Item {item.position}: invalid line total.",
        )

        calculated = item.quantity * item.unit_price_minor

        require(
            calculated <= MAX_SAFE_INTEGER
            and item.line_total_minor == calculated,
            f"Item {item.position}: line total mismatch.",
        )

        require(
            isinstance(item.specifications, dict),
            f"Item {item.position}: invalid specifications.",
        )

        try:

            canonical(item.specifications)

        except (ValueError, TypeError, RecursionError):

            raise HTTPException(
                422,
                f"Item {item.position}: unsupported specifications.",
            ) from None

        require(
            item.warranty_months is None
            or (
                type(item.warranty_months) is int
                and 0 <= item.warranty_months <= 120
            ),
            f"Item {item.position}: invalid warranty.",
        )

        subtotal += calculated

    require(
        subtotal <= MAX_SAFE_INTEGER,
        "Calculated subtotal exceeds supported range.",
    )

    for field in (
        "subtotal_minor",
        "tax_minor",
        "discount_minor",
        "total_price_minor",
    ):

        require(
            valid_money(getattr(quotation, field)),
            f"Invalid or missing {field}.",
        )

    require(
        quotation.subtotal_minor == subtotal,
        "Quotation subtotal mismatch.",
    )

    calculated_total = (
        subtotal
        + quotation.tax_minor
        - quotation.discount_minor
    )

    require(
        0 < calculated_total <= MAX_SAFE_INTEGER,
        "Quotation total is outside supported range.",
    )

    require(
        quotation.total_price_minor == calculated_total,
        "Quotation total mismatch.",
    )
