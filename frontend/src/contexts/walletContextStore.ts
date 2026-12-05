import { createContext } from 'react'
import type {
  ConnectedWalletState,
  DetectedWalletInfo,
  WalletConnectOptions,
  WalletProviderId,
} from '../types/wallet'

export interface WalletContextValue {
  wallet: ConnectedWalletState
  detectedWallets: DetectedWalletInfo[]
  isDetecting: boolean
  isConnecting: boolean
  refreshDetectedWallets: () => Promise<void>
  connectWallet: (
    providerId: WalletProviderId,
    options?: WalletConnectOptions,
  ) => Promise<ConnectedWalletState>
  disconnectWallet: () => Promise<void>
  refreshBalance: () => Promise<void>
  clearWalletError: () => void
}

export const WalletContext = createContext<WalletContextValue | undefined>(
  undefined,
)
