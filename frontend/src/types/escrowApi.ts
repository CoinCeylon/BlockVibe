export type BackendEscrowStatus =
  | 'NOT_FOUND'
  | 'PENDING'
  | 'LOCKED'
  | 'RELEASED'
  | 'REFUNDED'
  | 'SPENT_UNVERIFIED'

export type BackendEscrowOperationState =
  | 'NOT_STARTED'
  | 'PENDING'
  | 'RECONCILIATION_REQUIRED'
  | 'COMPLETED'
  | 'FAILED'

export interface EscrowActionAckRequestDto {
  acknowledged: true
}

export interface ContractEscrowResponseDto {
  escrow_status?: BackendEscrowStatus | string
  winner_quotation_id?: string | null
  frozen_bid_set?: string | null
  proof_ref?: string | null
  escrow_tx_id?: string | null
  escrow_output_index?: number | null
  escrow_explorer?: string | null
  settlement_tx_id?: string | null
  settlement_explorer?: string | null
  deadline_ms?: number | null
  settled_at?: string | null
  last_verified_at?: string | null
  escrow_id?: string | null
  contract_id: string
  tender_id?: string | null
  status: BackendEscrowStatus | string
  operation_state: BackendEscrowOperationState | string | null
  amount_lovelace?: number | null
  fees_lovelace?: number | null
  contract_value_minor?: number | null
  currency?: string | null
  network?: string | null
  script_address?: string | null
  escrow_commitment?: string | null
  rule_commitment?: string | null
  datum_hash?: string | null
  authorization_mode?: string | null
  deadline_at?: string | null
  lock_tx_id?: string | null
  release_tx_id?: string | null
  refund_tx_id?: string | null
  explorer_url?: string | null
  confirmations?: number | null
  can_lock: boolean
  can_release: boolean
  can_refund: boolean
  locked_at?: string | null
  released_at?: string | null
  refunded_at?: string | null
  updated_at?: string | null
  error_code?: string | null
}
