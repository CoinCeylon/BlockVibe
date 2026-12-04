"""Inbound AI schema 1.0; not the confirmed quotation schema."""
from datetime import date
from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, JsonValue


class AIResponseModel(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)


class AIExtractionItem(AIResponseModel):
    description: str | None
    quantity: int | None
    unit_price_minor: int | None
    line_total_minor: int | None
    specifications: dict[str, JsonValue] | None
    brand: str | None
    model: str | None
    warranty_months: int | None


class AIValidationError(AIResponseModel):
    field: str
    code: str
    message: str


class AIExtractionResponse(AIResponseModel):
    schema_version: Literal["1.0"]
    quotation_id: UUID
    tender_id: UUID
    supplier_name: str | None
    quotation_reference: str | None
    quotation_date: date | None
    currency: Literal["LKR"] | None
    items: list[AIExtractionItem] | None
    subtotal_minor: int | None
    tax_minor: int | None
    discount_minor: int | None
    total_price_minor: int | None
    delivery_days: int | None
    valid_until: date | None
    payment_terms: str | None
    extraction_confidence: Annotated[float, Field(ge=0, le=1)] | None
    validation_errors: list[AIValidationError]
    extraction_status: Literal["extracted", "needs_review", "failed"]
