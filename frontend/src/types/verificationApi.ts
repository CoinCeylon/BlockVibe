export type BackendTenderVerificationStatus =
  | 'NOT_STARTED'
  | 'PENDING'
  | 'GENERATED'
  | 'VERIFIED'
  | 'FAILED'
  | 'NOT_APPLICABLE'

export type BackendVerificationSelectionStatus =
  | 'WINNER_SELECTED'
  | 'NO_ELIGIBLE_BID'

export interface TenderVerificationRequestDto {
  expected_evaluation_id: string
  expected_frozen_bid_set: string
}

export interface TenderVerificationResponseDto {
  verification_id: string | null
  evaluation_id: string | null
  tender_id: string
  status: BackendTenderVerificationStatus
  verification_source: string | null
  proof_ref: string | null
  rule_commitment: string | null
  frozen_bid_set: string | null
  eligibility_attestation_digest: string | null
  winner_quotation_id: string | null
  selection_status: BackendVerificationSelectionStatus | string | null
  bid_count: number | null
  circuit_version: string | null
  network: string | null
  midnight_tx_id: string | null
  generated_at: string | null
  verified_at: string | null
  error_code: string | null
}
