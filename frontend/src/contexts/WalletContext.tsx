import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { isIntegrationMode } from '../config/featureFlags'
import { useAuth } from '../hooks/useAuth'
import { authSession } from '../services/api/authSession'
import {
  createDisconnectedWalletState,
  walletService,
} from '../services/mockWalletService'
import type {
  ConnectedWalletState,
  DetectedWalletInfo,
  WalletConnectOptions,
  WalletProviderId,
} from '../types/wallet'
import { WalletContext, type WalletContextValue } from './walletContextStore'

const WALLET_STORAGE_KEY = 'fairtender_connected_wallet_v1'

function loadPersistedWallet(): ConnectedWalletState {
  if (isIntegrationMode()) {
    return createDisconnectedWalletState()
  }
  try {
    const raw = window.localStorage.getItem(WALLET_STORAGE_KEY)
    if (!raw) return createDisconnectedWalletState()
    const parsed = JSON.parse(raw) as ConnectedWalletState
    // Only restore Demo Wallet sessions safely across page reloads; CIP-30 sessions require re-enable
    if (parsed.status === 'Connected' && parsed.isDemoWallet) {
      return {
        ...parsed,
        balanceTada: walletService.getCurrentDemoBalance(),
      }
    }
    return createDisconnectedWalletState()
  } catch {
    return createDisconnectedWalletState()
  }
}

export function WalletProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const [wallet, setWallet] = useState<ConnectedWalletState>(() =>
    loadPersistedWallet(),
  )
  const [detectedWallets, setDetectedWallets] = useState<DetectedWalletInfo[]>([])
  const [isDetecting, setIsDetecting] = useState<boolean>(false)
  const [isConnecting, setIsConnecting] = useState<boolean>(false)

  useEffect(() => {
    if (!user?.id) {
      try {
        window.localStorage.removeItem(WALLET_STORAGE_KEY)
      } catch {
        // Ignore storage errors
      }
      return
    }
    const slug = isIntegrationMode()
      ? `wallet-${user.id}-${user.organizationId ?? 'no-org'}`
      : user.role === 'buyer'
        ? 'demo-wallet-buyer-local'
        : user.role === 'supplier'
          ? `demo-wallet-${user.id}`
          : 'demo-wallet-auditor-local'
    walletService.setDemoIdentity(slug)
  }, [user?.id, user?.role, user?.organizationId])

  useEffect(() => {
    const resetWallet = () => {
      setWallet(createDisconnectedWalletState())
      try {
        window.localStorage.removeItem(WALLET_STORAGE_KEY)
      } catch {
        // Ignore storage errors
      }
    }
    const unsubClear = authSession.subscribeSessionCleared(resetWallet)
    const unsubOrg = authSession.subscribeOrganizationChanged(resetWallet)
    return () => {
      unsubClear()
      unsubOrg()
    }
  }, [])

  useEffect(() => {
    let active = true
    walletService
      .detectWallets()
      .then((wallets) => {
        if (active) setDetectedWallets(wallets)
      })
      .catch(() => {
        if (active) setDetectedWallets([])
      })
    return () => {
      active = false
    }
  }, [])

  const persistWallet = useCallback((next: ConnectedWalletState) => {
    setWallet(next)
    try {
      if (next.status === 'Connected' && next.isDemoWallet) {
        window.localStorage.setItem(WALLET_STORAGE_KEY, JSON.stringify(next))
      } else {
        window.localStorage.removeItem(WALLET_STORAGE_KEY)
      }
    } catch {
      // Ignore storage errors
    }
  }, [])

  const refreshDetectedWallets = useCallback(async () => {
    setIsDetecting(true)
    try {
      const wallets = await walletService.detectWallets()
      setDetectedWallets(wallets)
    } finally {
      setIsDetecting(false)
    }
  }, [])

  const connectWallet = useCallback(
    async (
      providerId: WalletProviderId,
      options?: WalletConnectOptions,
    ): Promise<ConnectedWalletState> => {
      setIsConnecting(true)
      try {
        const result = await walletService.connectWallet(providerId, options)
        persistWallet(result)
        return result
      } finally {
        setIsConnecting(false)
      }
    },
    [persistWallet],
  )

  const disconnectWallet = useCallback(async () => {
    const next = await walletService.disconnectWallet()
    persistWallet(next)
  }, [persistWallet])

  const refreshBalance = useCallback(async () => {
    setWallet((prev) => {
      if (prev.status !== 'Connected' || !prev.isDemoWallet) {
        return prev
      }
      const nextBalance = walletService.getCurrentDemoBalance()
      const updated = { ...prev, balanceTada: nextBalance }
      try {
        window.localStorage.setItem(WALLET_STORAGE_KEY, JSON.stringify(updated))
      } catch {
        // Ignore storage errors
      }
      return updated
    })
  }, [])

  const clearWalletError = useCallback(() => {
    setWallet((prev) =>
      prev.status === 'Connected'
        ? { ...prev, errorMessage: null }
        : createDisconnectedWalletState(),
    )
  }, [])

  const effectiveWallet = useMemo(
    () => (user?.id ? wallet : createDisconnectedWalletState()),
    [user?.id, wallet],
  )

  const value = useMemo<WalletContextValue>(
    () => ({
      wallet: effectiveWallet,
      detectedWallets,
      isDetecting,
      isConnecting,
      refreshDetectedWallets,
      connectWallet,
      disconnectWallet,
      refreshBalance,
      clearWalletError,
    }),
    [
      effectiveWallet,
      detectedWallets,
      isDetecting,
      isConnecting,
      refreshDetectedWallets,
      connectWallet,
      disconnectWallet,
      refreshBalance,
      clearWalletError,
    ],
  )

  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>
}
