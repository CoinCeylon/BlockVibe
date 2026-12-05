import type { EscrowRecord } from '../types/escrow'
import type { EscrowTransactionRecord } from '../types/transaction'
import type { ConnectedWalletState } from '../types/wallet'
import { mockEscrowService } from './mockEscrowService'

export type FundingSimulationOutcome =
  | 'confirmed'
  | 'rejected'
  | 'timeout'
  | 'failed'

export interface PreparedTransactionSummary {
  escrowId: string
  escrowReference: string
  contractReference: string
  tenderTitle: string
  supplierName: string
  contractAmountLkr: number
  settlementAmountTada: number
  estimatedFeeTada: number
  totalDebitedTada: number
  network: ConnectedWalletState['network']
  walletProviderName: string
  walletAddress: string
  isDemoTransaction: boolean
}

export interface EscrowActionResponse {
  escrow: EscrowRecord
  transaction: EscrowTransactionRecord
}

export interface EscrowAdapter {
  getEscrows(): Promise<EscrowRecord[]>
  getEscrowById(escrowId: string): Promise<EscrowRecord | null>
  getSupplierEscrows(supplierId: string): Promise<EscrowRecord[]>
  getSupplierEscrowById(
    escrowId: string,
    supplierId: string,
  ): Promise<{ escrow: EscrowRecord | null; accessDenied: boolean }>
  prepareFundingTransaction(
    escrowId: string,
    wallet: ConnectedWalletState,
  ): Promise<PreparedTransactionSummary>
  submitFundingTransaction(
    escrowId: string,
    wallet: ConnectedWalletState,
    actorName: string,
    simulateOutcome?: FundingSimulationOutcome,
  ): Promise<EscrowActionResponse>
  prepareReleaseTransaction(
    escrowId: string,
    wallet: ConnectedWalletState,
  ): Promise<PreparedTransactionSummary>
  submitReleaseTransaction(
    escrowId: string,
    wallet: ConnectedWalletState,
    actorName: string,
    simulateOutcome?: FundingSimulationOutcome,
  ): Promise<EscrowActionResponse>
  requestRefund(
    escrowId: string,
    reason: string,
    wallet: ConnectedWalletState,
    actorName: string,
  ): Promise<EscrowActionResponse>
  reportDispute(
    escrowId: string,
    reason: string,
    openedByRole: 'buyer' | 'supplier',
    actorName: string,
  ): Promise<EscrowRecord>
  setSyntheticDeliveryFixtureForPhase8Test(
    escrowId: string,
    note: string,
    actorName: string,
  ): Promise<EscrowRecord>
  getTransactionStatus(txId: string): Promise<EscrowTransactionRecord | null>
  getTransactionHistory(escrowId?: string): Promise<EscrowTransactionRecord[]>
}

export const escrowService: EscrowAdapter = mockEscrowService
