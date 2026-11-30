import type { CardanoNetwork, WalletProviderId } from './wallet'

export type TransactionCategory = 'Escrow Funding' | 'Payment Release' | 'Refund'

export type TransactionFlowStatus =
  | 'Awaiting Wallet Approval'
  | 'User Rejected'
  | 'Submitting'
  | 'Submitted'
  | 'Confirming'
  | 'Confirmed'
  | 'Failed'
  | 'Confirmation Timeout'

export interface EscrowTransactionRecord {
  id: string
  /** Clearly labelled internal reference in Demo Mode (e.g. TX-DEMO-001). */
  demoReference: string
  escrowId: string
  escrowReference: string
  contractReference: string
  tenderId: string
  tenderReference: string
  tenderTitle: string
  supplierId: string
  supplierName: string
  category: TransactionCategory
  status: TransactionFlowStatus
  network: CardanoNetwork
  isDemoTransaction: boolean
  amountTada: number
  networkFeeTada: number
  walletProvider: WalletProviderId | null
  walletAddress: string | null
  /** Real Cardano transaction hash ONLY when returned by an actual Cardano Preprod wallet/node integration. */
  onChainTxHash: string | null
  createdAt: string
  submittedAt: string | null
  confirmedAt: string | null
  errorMessage: string | null
  summary: string
}

export interface TransactionFilterState {
  search: string
  category: TransactionCategory | 'All'
  status: TransactionFlowStatus | 'All'
}
