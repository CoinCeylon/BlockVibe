from datetime import date
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field, StrictInt, JsonValue


class ValidationErrorDetail(BaseModel):
    field: str
    code: str
    message: str


class QuotationItem(BaseModel):
    description: str | None = None
    quantity: StrictInt | None = None
    unit_price_minor: StrictInt | None = None
    line_total_minor: StrictInt | None = None

    specifications: dict[str, JsonValue] | None = None

    brand: str | None = None
    model: str | None = None
    warranty_months: StrictInt | None = None


class QuotationExtractionResponse(BaseModel):
    schema_version: Literal["1.0"] = "1.0"

    quotation_id: UUID
    tender_id: UUID

    supplier_name: str | None = None
    quotation_reference: str | None = None
    quotation_date: date | None = None

    currency: Literal["LKR"] | None = None

    items: list[QuotationItem] | None = None

    subtotal_minor: StrictInt | None = None
    tax_minor: StrictInt | None = None
    discount_minor: StrictInt | None = None
    total_price_minor: StrictInt | None = None

    delivery_days: StrictInt | None = None
    valid_until: date | None = None
    payment_terms: str | None = None

    extraction_confidence: float | None = Field(
        default=None,
        ge=0.0,
        le=1.0
    )

    validation_errors: list[ValidationErrorDetail] = Field(
        default_factory=list
    )

    extraction_status: Literal[
        "extracted",
        "needs_review",
        "failed"
    ] = "needs_review"