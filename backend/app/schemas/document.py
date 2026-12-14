
"""Supplier quotation document response schemas."""

from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict


class QuotationDocumentResponse(BaseModel):

    model_config = ConfigDict(
        from_attributes=True,
    )

    id: UUID

    quotation_id: UUID

    original_filename: str

    content_type: Literal["application/pdf"]

    file_size_bytes: int

    document_hash: str

    created_at: datetime


class QuotationDocumentUploadResponse(BaseModel):

    document: QuotationDocumentResponse

    quotation_updated_at: datetime
