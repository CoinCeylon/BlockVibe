"""Supplier bid submission API schemas."""

from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import AwareDatetime, BaseModel, ConfigDict


class BidSubmitRequest(BaseModel):

    model_config = ConfigDict(extra="forbid")

    expected_updated_at: AwareDatetime


class BidSubmissionStatus(BaseModel):

    quotation_id: UUID
    tender_id: UUID
    status: str

    submission_state: Literal[
        "NOT_STARTED",
        "PENDING",
        "RECONCILIATION_REQUIRED",
        "ACCEPTED",
        "EXPIRED",
        "INCONSISTENT",
    ]

    is_confirmed: bool
    deadline_passed: bool
    quotation_updated_at: datetime

    bid_commitment: str | None = None
    submission_sequence: int | None = None
    submitted_at: datetime | None = None
    cardano_tx_id: str | None = None
    confirmations: int = 0
    explorer_url: str | None = None
