
from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


PublicationState = Literal[
    "NOT_STARTED",
    "PENDING",
    "RECONCILIATION_REQUIRED",
    "FAILED",
    "CONFIRMED_AWAITING_PUBLICATION",
    "PUBLISHED",
    "CANCELLED",
    "EXPIRED",
    "INCONSISTENT",
]


class TenderPublishRequest(BaseModel):

    model_config = ConfigDict(
        extra="forbid",
    )

    expected_rule_version: int = Field(
        strict=True,
        ge=1,
        le=2147483647,
    )


class PublicationStatusResponse(BaseModel):

    tender_id: UUID

    tender_status: str

    rule_version: int

    publication_state: PublicationState

    rule_commitment: str | None

    operation_id: UUID | None

    operation_state: str | None

    anchor_status: str | None

    cardano_tx_id: str | None

    confirmations: int = 0

    network: str | None

    explorer_url: str | None

    submission_deadline: datetime

    published_at: datetime | None

    deadline_passed: bool
