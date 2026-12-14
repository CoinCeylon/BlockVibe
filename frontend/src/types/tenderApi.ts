export type BackendEvaluationMethod = 'lowest_price_eligible'

export type BackendCriterionType =
  | 'supplier_credential'
  | 'supplier_registration'

export type BackendTenderSpecValue = string | number | boolean

export interface TenderItemRequestDto {
  product_name: string
  description: string | null
  quantity: number
  unit: string
  required_specifications: Record<string, BackendTenderSpecValue>
  min_warranty_months: number
}

export interface TenderItemResponseDto extends TenderItemRequestDto {
  id: string
  position: number
}

export interface TenderCriterionRequestDto {
  criterion_type: BackendCriterionType
  name: string
  description: string | null
  parameters: Record<string, BackendTenderSpecValue>
}

export interface TenderCriterionResponseDto extends TenderCriterionRequestDto {
  id: string
  position: number
}

export interface TenderCreateRequestDto {
  title: string
  description: string
  category: string
  budget_minor: number
  currency: 'LKR'
  submission_deadline: string
  max_delivery_days: number | null
  evaluation_method: BackendEvaluationMethod
  items: TenderItemRequestDto[]
  criteria: TenderCriterionRequestDto[]
}

export interface TenderSummaryResponseDto {
  id: string
  reference: string
  buyer_organization_id: string
  title: string
  category: string
  budget_minor: number
  currency: string
  submission_deadline: string
  status: string
  created_at: string
  published_at: string | null
}

export interface TenderDetailResponseDto extends TenderSummaryResponseDto {
  description: string
  max_delivery_days: number | null
  evaluation_method: string
  rule_version: number
  rule_commitment: string | null
  frozen_bid_set: string | null
  items: TenderItemResponseDto[]
  criteria: TenderCriterionResponseDto[]
}

export interface TenderUpdateRequestDto {
  expected_rule_version: number
  title?: string
  description?: string
  category?: string
  budget_minor?: number
  submission_deadline?: string
  max_delivery_days?: number | null
  items?: TenderItemRequestDto[]
  criteria?: TenderCriterionRequestDto[]
}

export interface TenderCancelRequestDto {
  expected_rule_version: number
  reason: string
}

export type BackendPublicationState =
  | 'NOT_STARTED'
  | 'PENDING'
  | 'RECONCILIATION_REQUIRED'
  | 'FAILED'
  | 'CONFIRMED_AWAITING_PUBLICATION'
  | 'PUBLISHED'
  | 'CANCELLED'
  | 'EXPIRED'
  | 'INCONSISTENT'

export interface TenderPublishRequestDto {
  expected_rule_version: number
}

export interface PublicationStatusResponseDto {
  tender_id: string
  tender_status: string
  rule_version: number
  publication_state: BackendPublicationState
  rule_commitment: string | null
  operation_id: string | null
  operation_state: string | null
  anchor_status: string | null
  cardano_tx_id: string | null
  confirmations: number
  network: string | null
  explorer_url: string | null
  submission_deadline: string
  published_at: string | null
  deadline_passed: boolean
}

export type BackendClosureState =
  | 'NOT_READY'
  | 'READY'
  | 'PENDING'
  | 'RECONCILIATION_REQUIRED'
  | 'CLOSED'
  | 'NO_BIDS'
  | 'INCONSISTENT'

export interface TenderCloseRequestDto {
  expected_rule_version: number
}

export interface TenderClosureStatusResponseDto {
  tender_id: string
  tender_status: string
  rule_version: number
  closure_state: BackendClosureState
  rule_commitment: string | null
  frozen_bid_set: string | null
  accepted_bid_count: number | null
  cardano_tx_id: string | null
  confirmations: number | null
  network: string | null
  explorer_url: string | null
  submission_deadline: string
  closed_at: string | null
  deadline_passed: boolean
}

export interface TenderListQueryParams {
  limit?: number
  offset?: number
}
