import type { CardanoNetwork } from '../types/wallet'

export const PREPROD_CARDANOSCAN_TX_BASE =
  'https://preprod.cardanoscan.io/transaction/'

export const DEMO_ESCROW_DISPLAY_LABEL = 'DEMO Escrow — 5 test ADA'

export interface HistoricalPreprodEvidenceRecord {
  id: 'historical-supplier-release' | 'historical-buyer-refund'
  label: string
  outcomeKind: 'Supplier Release' | 'Buyer Refund'
  txHash: string
  explorerUrl: string
  description: string
  isHistoricalEvidence: true
  attachedToTenderId: null
}

/**
 * Historical Preprod testnet demonstration evidence supplied by the Cardano team.
 * Standalone verification artifacts only — never attach to unrelated tenders or
 * present as newly executed transactions.
 */
export const HISTORICAL_PREPROD_EVIDENCE: readonly HistoricalPreprodEvidenceRecord[] =
  [
    {
      id: 'historical-supplier-release',
      label: 'Historical Supplier Release (Cardano Preprod)',
      outcomeKind: 'Supplier Release',
      txHash:
        '2545326c40da4becf599a10cd70f37cc35f5ff3bdeb89ce1a37bb34cad33ae1a',
      explorerUrl: `${PREPROD_CARDANOSCAN_TX_BASE}2545326c40da4becf599a10cd70f37cc35f5ff3bdeb89ce1a37bb34cad33ae1a`,
      description:
        'Historical Cardano Preprod demonstration transaction proving verified supplier escrow release (not a newly executed transaction).',
      isHistoricalEvidence: true,
      attachedToTenderId: null,
    },
    {
      id: 'historical-buyer-refund',
      label: 'Historical Buyer Refund (Cardano Preprod)',
      outcomeKind: 'Buyer Refund',
      txHash:
        'dbc64c5bb533a52c28d070b887e4d96e52f4e9e938de0400b2c3734cfe69196d',
      explorerUrl: `${PREPROD_CARDANOSCAN_TX_BASE}dbc64c5bb533a52c28d070b887e4d96e52f4e9e938de0400b2c3734cfe69196d`,
      description:
        'Historical Cardano Preprod demonstration transaction proving buyer escrow refund recovery (not a newly executed transaction).',
      isHistoricalEvidence: true,
      attachedToTenderId: null,
    },
  ]

/**
 * Formats synthetic or Cardano Preprod escrow ADA values strictly in ADA.
 * Never mixes or converts LKR procurement values into ADA.
 */
export function formatTada(amount: number): string {
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(amount)
  return `${formatted} ADA`
}

export function formatCardanoPreprodDeposit(amount: number): string {
  return `${formatTada(amount)} on Cardano Preprod`
}

export function formatDemoEscrowLabel(amount = 5): string {
  if (amount === 5) return DEMO_ESCROW_DISPLAY_LABEL
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(amount)
  return `DEMO Escrow — ${formatted} test ADA`
}

export function shortenWalletAddress(address: string | null): string {
  if (!address) return 'Not connected'
  if (address.startsWith('demo-wallet')) {
    return address
  }
  if (address.length <= 18) {
    return address
  }
  return `${address.slice(0, 10)}...${address.slice(-6)}`
}

export function getPreprodExplorerUrlForHash(
  txHash: string | null | undefined,
  isSimulated: boolean,
): string | null {
  if (isSimulated || typeof txHash !== 'string') return null
  const trimmed = txHash.trim()
  if (!/^[a-fA-F0-9]{64}$/.test(trimmed)) return null
  return `${PREPROD_CARDANOSCAN_TX_BASE}${trimmed}`
}

/**
 * Returns a Cardano Preprod explorer link ONLY when a genuine non-demo tx hash exists
 * on Cardano Preprod Testnet. Demo Mode references strictly return null.
 */
export function getExplorerTransactionUrl(
  txHash: string | null,
  network: CardanoNetwork,
  isDemoTransaction: boolean,
): string | null {
  if (!txHash || isDemoTransaction || network !== 'Cardano Preprod Testnet') {
    return null
  }
  return getPreprodExplorerUrlForHash(txHash, false)
}
