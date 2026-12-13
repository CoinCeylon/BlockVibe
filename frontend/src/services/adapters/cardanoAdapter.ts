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
 * Cardano Adapter Boundary:
 * - Escrow operations are backend-orchestrated (no browser wallet connections or
 *   direct frontend Cardano RPC/node service calls in Integration Mode).
 * - Demo Wallet simulation is restricted strictly to offline Demo Mode.
 */
export const cardanoAdapter = {
  async detectWallets(): Promise<DetectedWalletInfo[]> {
    if (isIntegrationMode()) {
      return []
    }
    const wallets = await walletService.detectWallets()
    return wallets.filter((w) => w.mode === 'demo')
  },

  async connectWallet(
    providerId: WalletProviderId,
    options?: WalletConnectOptions,
  ): Promise<ConnectedWalletState> {
    if (isIntegrationMode()) {
      throw createModuleNotConfiguredError(
        'cardano',
        'Browser wallet connections and direct Cardano service calls are disabled. Cardano Preprod escrow transitions are strictly backend-orchestrated.',
      )
    }
    if (providerId !== 'demo') {
      throw createModuleNotConfiguredError(
        'cardano',
        'CIP-30 browser wallet connections are disabled; use FairTender Demo Wallet in Demo Mode or backend-orchestrated escrow in Integration Mode.',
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
