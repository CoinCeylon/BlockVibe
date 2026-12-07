
from datetime import date, datetime
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict


# ==================================================
# BASE REQUEST SCHEMA
# ==================================================

class QuotationRequest(BaseModel):

    model_config = ConfigDict(
        extra="forbid",
        str_strip_whitespace=True,
    )


# ==================================================
# CREATE QUOTATION DRAFT
# ==================================================

class QuotationCreateRequest(QuotationRequest):

    tender_id: UUID


# ==================================================
# QUOTATION ITEM RESPONSE
# ==================================================

class QuotationItemResponse(BaseModel):

    model_config = ConfigDict(
        from_attributes=True,
    )

    id: UUID

    tender_item_id: UUID | None

    position: int

    description: str | None

    quantity: int | None

    unit_price_minor: int | None

    line_total_minor: int | None

    specifications: dict[str, Any]

    brand: str | None

    model: str | None

    warranty_months: int | None


# ==================================================
# QUOTATION SUMMARY RESPONSE
# ==================================================

class QuotationSummaryResponse(BaseModel):

    model_config = ConfigDict(
        from_attributes=True,
    )

    id: UUID

    tender_id: UUID

    supplier_organization_id: UUID

    quotation_reference: str | None

    supplier_name: str | None

    currency: Literal["LKR"]

    total_price_minor: int | None

    status: Literal[
        "draft",
        "accepted",
        "cancelled",
    ]

    created_at: datetime

    updated_at: datetime

    submitted_at: datetime | None

    confirmed_by: UUID | None = None


# ==================================================
# COMPLETE QUOTATION RESPONSE
# ==================================================

class QuotationDetailResponse(
    QuotationSummaryResponse
):

    schema_version: str

    quotation_date: date | None

    subtotal_minor: int | None

    tax_minor: int | None

    discount_minor: int | None

    delivery_days: int | None

    valid_until: date | None

    payment_terms: str | None

    submission_sequence: int | None

    items: list[QuotationItemResponse]
