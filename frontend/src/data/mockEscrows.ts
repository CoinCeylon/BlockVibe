import type { EscrowRecord } from '../types/escrow'
import type { EscrowTransactionRecord } from '../types/transaction'
import type { Tender } from '../types/tender'

/**
 * Configured synthetic test settlement amounts (in tADA) for Phase 8 demo workflow.
 * Intentionally independent from LKR contract values (never FX-converted).
 */
export const CONFIGURED_TEST_SETTLEMENT_TADA: Record<string, number> = {
  'FT-2026-001': 100,
  'FT-2026-004': 50,
}

export const DEFAULT_DEMO_SETTLEMENT_TADA = 75
export const DEFAULT_DEMO_NETWORK_FEE_TADA = 0.22

export function getConfiguredSettlementTadaForTender(tenderReference: string): number {
  return CONFIGURED_TEST_SETTLEMENT_TADA[tenderReference] ?? DEFAULT_DEMO_SETTLEMENT_TADA
}

export function buildEscrowReferenceForTender(tenderReference: string): string {
  return `ESC-${tenderReference}`
}

export const INITIAL_MOCK_ESCROWS: EscrowRecord[] = [
  {
    id: 'escrow-ft-2026-004',
    escrowReference: 'ESC-FT-2026-004',
    contractId: 'tender-ft-2026-004',
    contractReference: 'CTR-FT-2026-004',
    tenderId: 'tender-ft-2026-004',
    tenderReference: 'FT-2026-004',
    tenderTitle: 'Server Rack Infrastructure Upgrade',
    quotationId: 'quot-004-1',
    quotationReference: 'QT-2026-009',
    buyerId: 'demo-buyer-001',
    buyerName: 'Procurement Officer',
    purchasingOrganization: 'National University Procurement Unit',
    supplierId: 'demo-supplier-001',
    supplierName: 'Ceylon Enterprise Hardware (Pvt) Ltd',
    contractAmountLkr: 910000,
    settlementAmountTada: 50,
    estimatedNetworkFeeTada: 0.22,
    status: 'Released',
    network: 'Demo Mode',
    isDemoRecord: true,
    createdAt: '2026-03-01T10:15:00Z',
    updatedAt: '2026-03-14T16:10:00Z',
    fundedAt: '2026-03-02T09:30:00Z',
    releasedAt: '2026-03-14T16:10:00Z',
    refundedAt: null,
    fundingWalletProvider: 'demo',
    fundingWalletAddress: 'demo-wallet-buyer-local',
    supplierSettlementRef: 'demo-wallet-supplier-001',
    scriptAddress: null,
    fundingTxHash: null,
    releaseTxHash: null,
    refundTxHash: null,
    latestDemoRef: 'TX-DEMO-002',
    deliveryStatus: 'Confirmed',
    deliveryConfirmedAt: '2026-03-14T11:20:00Z',
    deliveryConfirmationSource: 'Delivery Module',
    deliveryConfirmationNote: 'All 42U server racks delivered, inspected, and signed off.',
    refundEligibility: {
      eligible: false,
      reason: 'Released payments cannot be refunded.',
      deadlineAt: null,
    },
    dispute: {
      isDisputed: false,
      reason: null,
      openedByRole: null,
      openedAt: null,
      resolutionNote: null,
    },
    lastError: null,
    notes: 'Historical completed demo procurement settled under Demo Mode.',
  },
]

export const INITIAL_MOCK_TRANSACTIONS: EscrowTransactionRecord[] = [
  {
    id: 'tx-demo-001',
    demoReference: 'TX-DEMO-001',
    escrowId: 'escrow-ft-2026-004',
    escrowReference: 'ESC-FT-2026-004',
    contractReference: 'CTR-FT-2026-004',
    tenderId: 'tender-ft-2026-004',
    tenderReference: 'FT-2026-004',
    tenderTitle: 'Server Rack Infrastructure Upgrade',
    supplierId: 'demo-supplier-001',
    supplierName: 'Ceylon Enterprise Hardware (Pvt) Ltd',
    category: 'Escrow Funding',
    status: 'Confirmed',
    network: 'Demo Mode',
    isDemoTransaction: true,
    amountTada: 50,
    networkFeeTada: 0.22,
    walletProvider: 'demo',
    walletAddress: 'demo-wallet-buyer-local',
    onChainTxHash: null,
    createdAt: '2026-03-02T09:29:00Z',
    submittedAt: '2026-03-02T09:29:15Z',
    confirmedAt: '2026-03-02T09:30:00Z',
    errorMessage: null,
    summary: 'Simulated Demo Wallet escrow funding for Server Rack Infrastructure Upgrade.',
  },
  {
    id: 'tx-demo-002',
    demoReference: 'TX-DEMO-002',
    escrowId: 'escrow-ft-2026-004',
    escrowReference: 'ESC-FT-2026-004',
    contractReference: 'CTR-FT-2026-004',
    tenderId: 'tender-ft-2026-004',
    tenderReference: 'FT-2026-004',
    tenderTitle: 'Server Rack Infrastructure Upgrade',
    supplierId: 'demo-supplier-001',
    supplierName: 'Ceylon Enterprise Hardware (Pvt) Ltd',
    category: 'Payment Release',
    status: 'Confirmed',
    network: 'Demo Mode',
    isDemoTransaction: true,
    amountTada: 50,
    networkFeeTada: 0.22,
    walletProvider: 'demo',
    walletAddress: 'demo-wallet-buyer-local',
    onChainTxHash: null,
    createdAt: '2026-03-14T16:08:00Z',
    submittedAt: '2026-03-14T16:08:20Z',
    confirmedAt: '2026-03-14T16:10:00Z',
    errorMessage: null,
    summary: 'Simulated Demo Wallet settlement release after delivery confirmation.',
  },
]

export function createAwaitingFundingEscrowFromTender(params: {
  tender: Tender
  quotationId: string
  quotationReference: string
  supplierId: string
  supplierName: string
  contractAmountLkr: number
  awardedAt: string
}): EscrowRecord {
  const { tender, quotationId, quotationReference, supplierId, supplierName, contractAmountLkr, awardedAt } = params
  return {
    id: `escrow-${tender.id}`,
    escrowReference: buildEscrowReferenceForTender(tender.reference),
    contractId: tender.id,
    contractReference: `CTR-${tender.reference}`,
    tenderId: tender.id,
    tenderReference: tender.reference,
    tenderTitle: tender.title,
    quotationId,
    quotationReference,
    buyerId: 'demo-buyer-001',
    buyerName: 'Procurement Officer',
    purchasingOrganization: tender.organizationName,
    supplierId,
    supplierName,
    contractAmountLkr,
    settlementAmountTada: getConfiguredSettlementTadaForTender(tender.reference),
    estimatedNetworkFeeTada: DEFAULT_DEMO_NETWORK_FEE_TADA,
    status: 'Awaiting Funding',
    network: 'Demo Mode',
    isDemoRecord: true,
    createdAt: awardedAt,
    updatedAt: awardedAt,
    fundedAt: null,
    releasedAt: null,
    refundedAt: null,
    fundingWalletProvider: null,
    fundingWalletAddress: null,
    supplierSettlementRef: `demo-wallet-${supplierId}`,
    scriptAddress: null,
    fundingTxHash: null,
    releaseTxHash: null,
    refundTxHash: null,
    latestDemoRef: null,
    deliveryStatus: 'Not Confirmed',
    deliveryConfirmedAt: null,
    deliveryConfirmationSource: null,
    deliveryConfirmationNote: null,
    refundEligibility: {
      eligible: false,
      reason: 'Escrow must be funded before a refund can be requested.',
      deadlineAt: null,
    },
    dispute: {
      isDisputed: false,
      reason: null,
      openedByRole: null,
      openedAt: null,
      resolutionNote: null,
    },
    lastError: null,
    notes: 'Automatically linked when contract was awarded. Ready for Demo Mode funding.',
  }
}
