export type BackendAnchorType = 'rule' | 'bid' | 'frozen_bid_set'

export type BackendAnchorStatus = 'pending' | 'confirmed' | 'failed'

export type BackendAuditOutcome = 'success' | 'pending' | 'failure'

export interface AuditorAnchorRecordDto {
  anchor_id?: string | null
  anchor_type: BackendAnchorType | string
  commitment: string | null
  status: BackendAnchorStatus | string
  cardano_tx_id?: string | null
  tx_id?: string | null
  confirmations: number | null
  network?: string | null
  explorer_url: string | null
  created_at?: string | null
  confirmed_at?: string | null
}

export interface AuditorEvaluationEvidenceDto {
  evaluation_id: string | null
  status: string
  evaluation_method?: string | null
  algorithm_version?: string | null
  winner_quotation_id: string | null
  winner_supplier_organization_id?: string | null
  evaluated_at: string | null
}

export interface AuditorVerificationEvidenceDto {
  verification_id: string | null
  status: string
  verification_source: string | null
  proof_ref: string | null
  selection_status?: string | null
  circuit_version?: string | null
  network?: string | null
  midnight_tx_id: string | null
  generated_at?: string | null
  verified_at?: string | null
  error_code?: string | null
}

export interface AuditorContractEvidenceDto {
  contract_id: string
  reference: string
  status: string
  contract_value_minor: number | null
  currency?: string | null
  authorization_mode: string | null
  awarded_at: string | null
  delivery_due_at?: string | null
}

export interface AuditorEscrowEvidenceDto {
  escrow_id: string | null
  status: string
  operation_state: string | null
  amount_lovelace: number | null
  network?: string | null
  lock_tx_id: string | null
  release_tx_id: string | null
  refund_tx_id: string | null
  confirmations: number | null
  explorer_url: string | null
  updated_at?: string | null
}

export interface AuditorTenderRecordsResponseDto {
  tender_id: string
  reference: string
  tender_status: string
  rule_commitment: string | null
  frozen_bid_set: string | null
  accepted_bid_count: number | null
  anchors: AuditorAnchorRecordDto[]
  evaluation: AuditorEvaluationEvidenceDto | null
  verification: AuditorVerificationEvidenceDto | null
  contract: AuditorContractEvidenceDto | null
  escrow: AuditorEscrowEvidenceDto | null
}

export interface AuditorEventItemDto {
  event_id?: string | null
  id?: string | null
  tender_id: string
  event_type: string
  category?: string | null
  outcome: BackendAuditOutcome | string
  actor?: string | null
  timestamp: string
  summary?: string | null
  description?: string | null
  reference?: string | null
  cardano_tx_id?: string | null
  tx_id?: string | null
  explorer_url?: string | null
}

export interface AuditorTenderEventsResponseDto {
  items: AuditorEventItemDto[]
  limit: number
  offset: number
}
