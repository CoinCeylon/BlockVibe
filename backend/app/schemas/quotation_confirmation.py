"""Supplier quotation confirmation schemas."""

from datetime import datetime
from uuid import UUID

from pydantic import AwareDatetime, StrictBool, field_validator

from app.schemas.quotation import QuotationRequest


class QuotationConfirmRequest(QuotationRequest):

    expected_updated_at: AwareDatetime

    document_id: UUID

    extraction_id: UUID

    acknowledged: StrictBool

    @field_validator("acknowledged")
    @classmethod
    def require_acknowledgement(cls, value):

        if value is not True:
            raise ValueError(
                "Supplier acknowledgement is required."
            )

        return value


class QuotationConfirmationResponse(QuotationRequest):

    quotation_id: UUID

    document_id: UUID

    extraction_id: UUID

    confirmed_by: UUID

    confirmed_at: datetime

    quotation_updated_at: datetime

    status: str

    is_confirmed: bool
