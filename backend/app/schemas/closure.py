"""Buyer closure API contract."""
from datetime import datetime
from typing import Literal
from uuid import UUID
from pydantic import BaseModel, ConfigDict, Field


class TenderCloseRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    expected_rule_version: int = Field(strict=True, ge=1, le=2147483647)


class ClosureStatusResponse(BaseModel):
    tender_id: UUID
    tender_status: str
    rule_version: int
    closure_state: Literal[
        "NOT_READY", "READY", "PENDING", "RECONCILIATION_REQUIRED",
        "CLOSED", "NO_BIDS", "INCONSISTENT",
    ]
    rule_commitment: str | None
    frozen_bid_set: str | None = None
    accepted_bid_count: int | None = None
    cardano_tx_id: str | None = None
    confirmations: int = 0
    network: str | None = None
    explorer_url: str | None = None
    submission_deadline: datetime
    closed_at: datetime | None = None
    deadline_passed: bool
