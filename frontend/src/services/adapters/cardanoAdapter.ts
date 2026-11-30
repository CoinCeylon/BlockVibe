import { MODULE_CONTRACTS } from '../../config/apiConfig'
import { isIntegrationMode } from '../../config/featureFlags'
import { createModuleNotConfiguredError } from '../api/apiErrors'
import { walletService } from '../mockWalletService'
import type {
  ConnectedWalletState,
  DetectedWalletInfo,
  WalletConnectOptions,
  WalletProviderId,
} from '../../types/wallet'

/**
 * Cardano Wallet Adapter:
 * - Browser CIP-30 wallet detection (`window.cardano`) & Preprod network checks are active
 *   without requiring external SDK packages yet.
 * - Simulated Demo Wallet is explicitly disallowed in Integration Mode.
 */
export const cardanoAdapter = {
  async detectWallets(): Promise<DetectedWalletInfo[]> {
    const wallets = await walletService.detectWallets()
    if (isIntegrationMode()) {
      return wallets.filter((w) => w.mode === 'cip30')
    }
    return wallets
  },

  async connectWallet(
    providerId: WalletProviderId,
    options?: WalletConnectOptions,
  ): Promise<ConnectedWalletState> {
    if (isIntegrationMode() && providerId === 'demo') {
      throw createModuleNotConfiguredError(
        'cardano',
        'Demo Wallet is disabled in Integration Mode. Connect a Cardano Preprod Testnet CIP-30 wallet instead.',
      )
    }
    return walletService.connectWallet(providerId, options)
  },

  async disconnectWallet(): Promise<ConnectedWalletState> {
    return walletService.disconnectWallet()
  },

  assertEscrowValidatorReady(): never {
    throw createModuleNotConfiguredError(
      'cardano',
      MODULE_CONTRACTS.cardano.missingContractNote,
    )
  },
}
