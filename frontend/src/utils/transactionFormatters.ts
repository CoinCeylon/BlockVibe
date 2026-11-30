import type { CardanoNetwork } from '../types/wallet'

/**
 * Formats synthetic or testnet ADA values strictly in tADA.
 * Never mixes or converts LKR contract values into ADA.
 */
export function formatTada(amount: number): string {
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(amount)
  return `${formatted} tADA`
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
  if (!/^[a-fA-F0-9]{64}$/.test(txHash)) {
    return null
  }
  return `https://preprod.cardanoscan.io/transaction/${txHash}`
}
