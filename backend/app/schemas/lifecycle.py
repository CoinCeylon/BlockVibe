from datetime import date, datetime
from typing import Literal
from uuid import UUID
from pydantic import BaseModel, ConfigDict, Field, field_validator

class StrictRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

class EvaluateRequest(StrictRequest):
    expected_frozen_bid_set: str = Field(pattern=r"^[0-9a-f]{64}$")

class VerificationRequest(EvaluateRequest):
    expected_evaluation_id: UUID

class EvaluationReason(BaseModel):
    code: str
    reference: str | None = None

class EvaluationRow(BaseModel):
    quotation_id: UUID
    supplier_organization_id: UUID
    total_price_minor: int
    submission_sequence: int
    is_eligible: bool
    rank: int | None
    disqualification_reasons: list[EvaluationReason]

class EvaluationResponse(BaseModel):
    evaluation_id: UUID | None
    tender_id: UUID
    status: Literal["NOT_STARTED","PENDING","COMPLETED","NO_ELIGIBLE_BID","NO_BIDS","FAILED"]
    rule_commitment: str | None
    frozen_bid_set: str | None
    evaluation_method: str
    algorithm_version: str
    winner_quotation_id: UUID | None
    winner_supplier_organization_id: UUID | None
    evaluated_at: datetime | None
    results: list[EvaluationRow]

class AwardRequest(StrictRequest):
    expected_evaluation_id: UUID
    expected_winner_quotation_id: UUID
    terms: str | None = Field(default=None,max_length=10000)

class ContractResponse(BaseModel):
    contract_id: UUID
    reference: str
    tender_id: UUID
    evaluation_id: UUID
    quotation_id: UUID
    buyer_organization_id: UUID
    supplier_organization_id: UUID
    contract_value_minor: int
    currency: str
    terms: str | None
    authorization_mode: Literal["DEMO","VERIFIED"]
    awarded_at: datetime
    delivery_due_at: datetime
    status: str

class AcknowledgeRequest(StrictRequest):
    acknowledged: bool = Field(strict=True)

    @field_validator("acknowledged")
    @classmethod
    def must_acknowledge(cls,value):
        if value is not True: raise ValueError("Acknowledgement required.")
        return value

class DeliveredItem(StrictRequest):
    tender_item_id: UUID
    quantity: int = Field(strict=True,ge=1,le=1000000)

class DeliveryRequest(StrictRequest):
    delivery_reference: str = Field(min_length=1,max_length=100)
    delivery_date: date
    delivered_items: list[DeliveredItem] = Field(min_length=1,max_length=100)
    notes: str | None = Field(default=None,max_length=10000)

class DeliveryResponse(BaseModel):
    delivery_id: UUID
    contract_id: UUID
    delivery_sequence: int
    delivery_reference: str
    delivery_date: date
    delivered_items: list[DeliveredItem]
    notes: str | None
    submitted_at: datetime
    status: Literal["submitted","accepted","rejected"]

class InspectionItem(StrictRequest):
    tender_item_id: UUID
    quantity_accepted: int = Field(strict=True,ge=0,le=1000000)
    passed: bool = Field(strict=True)

class InspectionRequest(StrictRequest):
    decision: Literal["accepted","rejected"]
    inspection_results: list[InspectionItem] = Field(min_length=1,max_length=100)
    notes: str | None = Field(default=None,max_length=10000)

class InspectionResponse(BaseModel):
    inspection_id: UUID
    delivery_id: UUID
    decision: Literal["accepted","rejected"]
    inspection_results: list[InspectionItem]
    notes: str | None
    inspected_at: datetime
    contract_status: str
    escrow_release_eligible: bool

class EscrowResponse(BaseModel):
    escrow_id: UUID | None = None
    contract_id: UUID
    tender_id: UUID
    winner_quotation_id: UUID
    authorization_mode: str
    network: Literal["preprod"] = "preprod"
    escrow_status: str = "NOT_FOUND"
    operation_state: str = "NOT_STARTED"
    amount_lovelace: int = 5000000
    rule_commitment: str
    frozen_bid_set: str
    proof_ref: str | None = None
    escrow_tx_id: str | None = None
    escrow_output_index: int | None = None
    script_address: str | None = None
    confirmations: int = 0
    escrow_explorer: str | None = None
    settlement_tx_id: str | None = None
    settlement_explorer: str | None = None
    deadline_ms: int | None = None
    locked_at: datetime | None = None
    settled_at: datetime | None = None
    last_verified_at: datetime | None = None
    can_lock: bool = False
    can_release: bool = False
    can_refund: bool = False

class VerificationResponse(BaseModel):
    verification_id: UUID | None
    evaluation_id: UUID | None
    tender_id: UUID
    status: Literal["NOT_STARTED","PENDING","GENERATED","VERIFIED","FAILED","NOT_APPLICABLE"]
    verification_source: Literal["MIDNIGHT"]
    proof_ref: str | None
    rule_commitment: str | None
    frozen_bid_set: str | None
    eligibility_attestation_digest: str | None
    winner_quotation_id: UUID | None
    selection_status: Literal["WINNER_SELECTED","NO_ELIGIBLE_BID"] | None
    bid_count: int
    circuit_version: str | None
    network: str | None
    midnight_tx_id: str | None
    generated_at: datetime | None
    verified_at: datetime | None
    error_code: str | None
