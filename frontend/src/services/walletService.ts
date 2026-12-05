import type {
  CardanoNetwork,
  ConnectedWalletState,
  DetectedWalletInfo,
  WalletConnectOptions,
  WalletProviderId,
} from '../types/wallet'

export interface CardanoWalletAdapter {
  detectWallets(): Promise<DetectedWalletInfo[]>
  connectWallet(
    providerId: WalletProviderId,
    options?: WalletConnectOptions,
  ): Promise<ConnectedWalletState>
  disconnectWallet(): Promise<ConnectedWalletState>
  getWalletAddress(state: ConnectedWalletState): Promise<string | null>
  getWalletBalance(state: ConnectedWalletState): Promise<number | null>
  getNetwork(state: ConnectedWalletState): Promise<CardanoNetwork>
}

export interface Cip30ProviderApi {
  getNetworkId(): Promise<number>
  getChangeAddress(): Promise<string>
  getUnusedAddresses(): Promise<string[]>
  getUsedAddresses(): Promise<string[]>
  getBalance(): Promise<string>
}

export interface Cip30WindowEntry {
  name?: string
  icon?: string
  apiVersion?: string
  enable: () => Promise<Cip30ProviderApi>
  isEnabled?: () => Promise<boolean>
}

export function getWindowCardanoRegistry(): Record<string, Cip30WindowEntry> | null {
  if (typeof window === 'undefined') return null
  const maybeWindow = window as unknown as {
    cardano?: Record<string, Cip30WindowEntry>
  }
  return maybeWindow.cardano ?? null
}
