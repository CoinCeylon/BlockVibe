"""Backend extraction attempt response."""

from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel

from app.schemas.ai_extraction import AIExtractionResponse


class ExtractionAttemptResponse(BaseModel):

    extraction_id: UUID
    document_id: UUID
    quotation_id: UUID

    extraction_status: Literal[
        "processing",
        "extracted",
        "needs_review",
        "failed",
    ]

    review_status: Literal["pending", "reviewed"]

    result: AIExtractionResponse | None

    processing_time_ms: int | None

    error_code: str | None

    completed_at: datetime | None


from pydantic import AwareDatetime, ConfigDict


class ExtractionStartRequest(BaseModel):

    model_config = ConfigDict(extra="forbid")

    expected_updated_at: AwareDatetime
