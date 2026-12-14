export type BackendEvaluationStatus =
  | 'NOT_STARTED'
  | 'PENDING'
  | 'COMPLETED'
  | 'NO_ELIGIBLE_BID'
  | 'NO_BIDS'
  | 'FAILED'

export interface TenderEvaluateRequestDto {
  expected_frozen_bid_set: string
}

export interface TenderDisqualificationReasonDto {
  code: string
  reference?: string | null
}

export interface TenderEvaluationItemResultDto {
  quotation_id: string
  supplier_organization_id: string
  total_price_minor: number
  submission_sequence: number | null
  is_eligible: boolean
  rank: number | null
  disqualification_reasons: TenderDisqualificationReasonDto[]
}

export interface TenderEvaluationResponseDto {
  evaluation_id: string | null
  tender_id: string
  status: BackendEvaluationStatus
  rule_commitment: string | null
  frozen_bid_set: string | null
  evaluation_method: string | null
  algorithm_version: string | null
  winner_quotation_id: string | null
  winner_supplier_organization_id: string | null
  evaluated_at: string | null
  results: TenderEvaluationItemResultDto[]
}
