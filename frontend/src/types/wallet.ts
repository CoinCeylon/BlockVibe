export type WalletProviderId = 'demo' | 'lace' | 'eternl' | 'nami' | 'other'

export type CardanoNetwork = 'Demo Mode' | 'Cardano Preprod Testnet'

export type WalletConnectionStatus =
  | 'Disconnected'
  | 'Connecting'
  | 'Connected'
  | 'Connection Rejected'
  | 'Wallet Unavailable'
  | 'Network Mismatch'
  | 'Error'

export type WalletMode = 'demo' | 'cip30'

export interface DetectedWalletInfo {
  id: WalletProviderId
  name: string
  mode: WalletMode
  isAvailable: boolean
  isInstalled: boolean
  supportedNetworks: CardanoNetwork[]
  description: string
  cip30Key?: string
}

export interface ConnectedWalletState {
  status: WalletConnectionStatus
  providerId: WalletProviderId | null
  providerName: string | null
  mode: WalletMode | null
  /**
   * For real CIP-30 connections, holds the Bech32 testnet address returned by the wallet.
   * For Demo Wallet, holds a clearly non-blockchain local demo identifier (never a fake addr_test1... address).
   */
  address: string | null
  network: CardanoNetwork
  /** Balance expressed in test ADA (tADA) for demo/preprod UI display only; never converted to LKR. */
  balanceTada: number | null
  isDemoWallet: boolean
  errorMessage: string | null
  connectedAt: string | null
}

export interface WalletConnectOptions {
  /** Optional Phase 8 demo simulation flag for testing rejection/unavailable/mismatch states cleanly. */
  simulateOutcome?: 'success' | 'rejected' | 'unavailable' | 'network-mismatch'
  targetNetwork?: CardanoNetwork
}
