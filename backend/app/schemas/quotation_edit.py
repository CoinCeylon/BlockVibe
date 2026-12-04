
"""Supplier quotation editing request schemas."""

from datetime import date
from typing import Annotated
from uuid import UUID

from pydantic import (
    AwareDatetime,
    Field,
    StrictBool,
    StrictInt,
    StrictStr,
    model_validator,
)

from app.core.commitments import canonical
from app.schemas.quotation import QuotationRequest


MAX_SAFE_INTEGER = 9007199254740991

Money = Annotated[
    int,
    Field(strict=True, ge=0, le=MAX_SAFE_INTEGER),
]


class QuotationItemEditRequest(QuotationRequest):

    tender_item_id: UUID | None = None

    description: str | None = Field(
        default=None,
        min_length=1,
        max_length=4000,
    )

    quantity: int | None = Field(
        default=None,
        strict=True,
        ge=1,
        le=1000000,
    )

    unit_price_minor: Money | None = None

    line_total_minor: Money | None = None

    specifications: dict[
        str, StrictStr | StrictInt | StrictBool
    ] = Field(
        default_factory=dict,
        max_length=50,
    )

    brand: str | None = Field(
        default=None,
        max_length=100,
    )

    model: str | None = Field(
        default=None,
        max_length=150,
    )

    warranty_months: int | None = Field(
        default=None,
        strict=True,
        ge=0,
        le=120,
    )

    @model_validator(mode="after")
    def validate_line_total(self):

        if (
            self.quantity is not None
            and self.unit_price_minor is not None
        ):

            calculated = (
                self.quantity * self.unit_price_minor
            )

            if calculated > MAX_SAFE_INTEGER:
                raise ValueError(
                    "Calculated line total exceeds supported range."
                )

            if (
                self.line_total_minor is not None
                and self.line_total_minor != calculated
            ):
                raise ValueError(
                    "Line total does not match quantity and unit price."
                )

        canonical(self.specifications)

        return self


class QuotationEditRequest(QuotationRequest):

    expected_updated_at: AwareDatetime

    supplier_name: str | None = Field(
        min_length=1,
        max_length=200,
    )

    quotation_reference: str | None = Field(
        min_length=1,
        max_length=100,
    )

    quotation_date: date | None

    subtotal_minor: Money | None

    tax_minor: Money | None

    discount_minor: Money | None

    total_price_minor: Money | None

    delivery_days: int | None = Field(
        strict=True,
        ge=1,
        le=3650,
    )

    valid_until: date | None

    payment_terms: str | None = Field(
        max_length=4000,
    )

    items: list[QuotationItemEditRequest] = Field(
        max_length=100,
    )

    @model_validator(mode="after")
    def validate_quotation(self):

        if (
            self.quotation_date is not None
            and self.valid_until is not None
            and self.valid_until < self.quotation_date
        ):
            raise ValueError(
                "Validity date precedes quotation date."
            )

        if (
            self.items
            and all(
                item.line_total_minor is not None
                for item in self.items
            )
        ):

            calculated_subtotal = sum(
                item.line_total_minor
                for item in self.items
            )

            if calculated_subtotal > MAX_SAFE_INTEGER:
                raise ValueError(
                    "Calculated subtotal exceeds supported range."
                )

            if (
                self.subtotal_minor is not None
                and self.subtotal_minor != calculated_subtotal
            ):
                raise ValueError(
                    "Subtotal does not match quotation items."
                )

        if all(
            value is not None
            for value in (
                self.subtotal_minor,
                self.tax_minor,
                self.discount_minor,
            )
        ):

            calculated_total = (
                self.subtotal_minor
                + self.tax_minor
                - self.discount_minor
            )

            if not 0 <= calculated_total <= MAX_SAFE_INTEGER:
                raise ValueError(
                    "Calculated quotation total is outside supported range."
                )

            if (
                self.total_price_minor is not None
                and self.total_price_minor != calculated_total
            ):
                raise ValueError(
                    "Quotation total does not match financial breakdown."
                )

        return self
