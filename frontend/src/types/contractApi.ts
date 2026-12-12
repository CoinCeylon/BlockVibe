export type BackendContractStatus =
  | 'awarded'
  | 'in_delivery'
  | 'delivery_accepted'
  | 'completed'
  | 'cancelled'
  | 'disputed'

export interface TenderAwardRequestDto {
  expected_evaluation_id: string
  expected_winner_quotation_id: string
  terms?: string | null
}

export interface ContractResponseDto {
  contract_id: string
  reference: string
  tender_id: string
  evaluation_id: string
  quotation_id: string
  buyer_organization_id: string
  supplier_organization_id: string
  contract_value_minor: number
  currency: string
  terms: string | null
  authorization_mode: string | null
  awarded_at: string
  delivery_due_at: string | null
  status: BackendContractStatus | string
}
