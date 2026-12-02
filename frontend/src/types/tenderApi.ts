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

export interface TenderListQueryParams {
  limit?: number
  offset?: number
}
