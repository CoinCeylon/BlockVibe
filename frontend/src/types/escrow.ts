import type {
  BackendEscrowOperationState,
  BackendEscrowStatus,
} from './escrowApi'
import type { CardanoNetwork, WalletProviderId } from './wallet'

export type { BackendEscrowOperationState, BackendEscrowStatus }

export type EscrowStatus =
  | 'Awaiting Funding'
  | 'Funding Pending'
  | 'Funded'
  | 'Awaiting Delivery'
  | 'Delivery Confirmed'
  | 'Release Pending'
  | 'Released'
  | 'Refund Pending'
  | 'Refunded'
  | 'Disputed'
  | 'Failed'

export type DeliveryConfirmationStatus =
  | 'Not Confirmed'
  | 'Pending Confirmation'
  | 'Confirmed'

export interface EscrowLifecycleStage {
  key:
    | 'contract_awarded'
    | 'escrow_created'
    | 'funding_submitted'
    | 'funding_confirmed'
    | 'awaiting_delivery'
    | 'delivery_confirmed'
    | 'release_submitted'
    | 'payment_released'
  label: string
  description: string
  completed: boolean
  timestamp: string | null
}

export interface RefundEligibilityInfo {
  eligible: boolean
  reason: string
  deadlineAt: string | null
}

export interface DisputeInfo {
  isDisputed: boolean
  reason: string | null
  openedByRole: 'buyer' | 'supplier' | null
  openedAt: string | null
  resolutionNote: string | null
}

export interface EscrowRecord {
  id: string
  escrowReference: string
  contractId: string
  contractReference: string
  tenderId: string
  tenderReference: string
  tenderTitle: string
  quotationId: string
  quotationReference: string
  buyerId: string
  buyerName: string
  purchasingOrganization: string
  supplierId: string
  supplierName: string
  /** Contract value in LKR preserved directly from the awarded contract (never converted to tADA). */
  contractAmountLkr: number
  /** Synthetic test settlement figure in tADA kept strictly separate from LKR contract value. */
  settlementAmountTada: number
  estimatedNetworkFeeTada: number
  status: EscrowStatus
  network: CardanoNetwork
  isDemoRecord: boolean
  createdAt: string
  updatedAt: string
  fundedAt: string | null
  releasedAt: string | null
  refundedAt: string | null
  fundingWalletProvider: WalletProviderId | null
  fundingWalletAddress: string | null
  /** Recipient identifier (internal demo ref in Demo Mode, real address only when bound by real wallet). */
  supplierSettlementRef: string | null
  /** Set only when a real on-chain script address is returned by a verified backend/blockchain adapter. */
  scriptAddress: string | null
  /** Set only when a real Cardano transaction hash exists; null in Demo Mode. */
  fundingTxHash: string | null
  releaseTxHash: string | null
  refundTxHash: string | null
  /** Internal demo ledger reference (e.g. TX-DEMO-001) distinct from real Cardano hashes. */
  latestDemoRef: string | null
  deliveryStatus: DeliveryConfirmationStatus
  deliveryConfirmedAt: string | null
  deliveryConfirmationSource: 'Phase 8 Synthetic Fixture' | 'Delivery Module' | null
  deliveryConfirmationNote: string | null
  refundEligibility: RefundEligibilityInfo
  dispute: DisputeInfo
  lastError: string | null
  notes: string | null
}

export interface EscrowFilterState {
  search: string
  status: EscrowStatus | 'All'
  supplierId: string
  sortBy: 'updated_desc' | 'updated_asc' | 'amount_desc' | 'amount_asc'
}

export type EscrowPendingStage = 'lock' | 'settlement' | 'reconciliation'

export interface ContractEscrowSummary {
  winnerQuotationId: string | null
  frozenBidSet: string | null
  proofRef: string | null
  escrowOutputIndex: number | null
  lastVerifiedAt: string | null
  escrowId: string | null
  contractId: string
  tenderId: string | null
  status: BackendEscrowStatus
  operationState: BackendEscrowOperationState
  pendingStage: EscrowPendingStage | null
  amountLovelace: number
  amountAdaDisplay: string
  escrowDepositLabel: string
  feesLovelace: number | null
  feesAdaDisplay: string | null
  contractValueMinor: number | null
  contractValueLkr: number | null
  currency: string
  network: string
  scriptAddress: string | null
  escrowCommitment: string | null
  ruleCommitment: string | null
  datumHash: string | null
  authorizationMode: string | null
  isDemoAuthorized: boolean
  isGenuineMidnightAuthorized: boolean
  deadlineAt: string | null
  lockTxId: string | null
  lockExplorerUrl: string | null
  releaseTxId: string | null
  refundTxId: string | null
  settlementKind: 'release' | 'refund' | null
  settlementTxId: string | null
  settlementAt: string | null
  settlementExplorerUrl: string | null
  activeTxId: string | null
  explorerUrl: string | null
  confirmations: number | null
  minimumConfirmationsRequired: number
  hasRequiredSettlementConfirmations: boolean
  canLock: boolean
  canRelease: boolean
  canRefund: boolean
  lockedAt: string | null
  releasedAt: string | null
  refundedAt: string | null
  updatedAt: string | null
  errorCode: string | null
  isReconciliationRequired: boolean
  isSpentUnverified: boolean
  isSettlementSuccess: boolean
  isEndpointEnabled: boolean
  isSimulated: boolean
}
