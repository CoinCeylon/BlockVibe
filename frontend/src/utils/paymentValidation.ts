import type { CardanoNetwork, ConnectedWalletState } from '../types/wallet'

export interface WalletPaymentValidationResult {
  valid: boolean
  reason: string
}

export function isSupportedProcurementNetwork(network: CardanoNetwork | string): boolean {
  return network === 'Demo Mode' || network === 'Cardano Preprod Testnet'
}

export function validateWalletForEscrowAction(
  wallet: ConnectedWalletState,
  requiredAmountTada: number,
  estimatedFeeTada: number,
  expectedNetwork: CardanoNetwork,
  options?: { requireSufficientBalance?: boolean },
): WalletPaymentValidationResult {
  if (wallet.status !== 'Connected' || !wallet.providerId) {
    return {
      valid: false,
      reason: 'Connect a Demo Wallet or compatible Preprod wallet before authorizing a transaction.',
    }
  }

  if (!isSupportedProcurementNetwork(wallet.network)) {
    return {
      valid: false,
      reason: 'Only Demo Mode and Cardano Preprod Testnet are permitted for FairTender.',
    }
  }

  if (wallet.network !== expectedNetwork && expectedNetwork !== 'Demo Mode') {
    return {
      valid: false,
      reason: `Wallet network (${wallet.network}) does not match expected escrow network (${expectedNetwork}).`,
    }
  }

  if (options?.requireSufficientBalance) {
    const totalNeeded = Number((requiredAmountTada + estimatedFeeTada).toFixed(2))
    const available = wallet.balanceTada ?? 0
    if (available < totalNeeded) {
      return {
        valid: false,
        reason: `Insufficient balance: ${totalNeeded} tADA needed (${requiredAmountTada} tADA + ${estimatedFeeTada} tADA fee), ${available} tADA available.`,
      }
    }
  }

  return {
    valid: true,
    reason: 'Wallet checks passed.',
  }
}

export function validateTextReason(reason: string, minLength = 10): string | null {
  const trimmed = reason.trim()
  if (!trimmed) {
    return 'A detailed reason is required.'
  }
  if (trimmed.length < minLength) {
    return `Please provide at least ${minLength} characters explaining the reason.`
  }
  return null
}
