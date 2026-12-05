import { isIntegrationMode } from '../config/featureFlags'
import type {
  CardanoNetwork,
  ConnectedWalletState,
  DetectedWalletInfo,
  WalletConnectOptions,
  WalletProviderId,
} from '../types/wallet'
import {
  type CardanoWalletAdapter,
  getWindowCardanoRegistry,
} from './walletService'

const INITIAL_DEMO_BALANCE_TADA = 500

function simulateDelay(ms = 200): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms)
  })
}

export function createDisconnectedWalletState(): ConnectedWalletState {
  return {
    status: 'Disconnected',
    providerId: null,
    providerName: null,
    mode: null,
    address: null,
    network: 'Demo Mode',
    balanceTada: null,
    isDemoWallet: false,
    errorMessage: null,
    connectedAt: null,
  }
}

export class MockCardanoWalletAdapter implements CardanoWalletAdapter {
  private demoBalanceTada = INITIAL_DEMO_BALANCE_TADA
  private demoAccountLabel = 'demo-wallet-local'

  setDemoIdentity(accountSlug: string): void {
    this.demoAccountLabel = accountSlug
  }

  adjustDemoBalanceTada(deltaTada: number): number {
    this.demoBalanceTada = Math.max(
      0,
      Number((this.demoBalanceTada + deltaTada).toFixed(2)),
    )
    return this.demoBalanceTada
  }

  getCurrentDemoBalance(): number {
    return this.demoBalanceTada
  }

  async detectWallets(): Promise<DetectedWalletInfo[]> {
    await simulateDelay(120)
    const registry = getWindowCardanoRegistry()

    const hasLace = Boolean(registry?.lace?.enable)
    const hasEternl = Boolean(registry?.eternl?.enable)
    const hasNami = Boolean(registry?.nami?.enable)

    const allWallets: DetectedWalletInfo[] = [
      {
        id: 'demo',
        name: 'Demo Wallet (Simulated)',
        mode: 'demo',
        isAvailable: true,
        isInstalled: true,
        supportedNetworks: ['Demo Mode'],
        description:
          'Simulated FairTender demo wallet for testing escrow funding and release without a real blockchain transaction.',
      },
      {
        id: 'lace',
        name: 'Lace Wallet (CIP-30 Preprod Prep)',
        mode: 'cip30',
        isAvailable: hasLace,
        isInstalled: hasLace,
        supportedNetworks: ['Cardano Preprod Testnet'],
        description: hasLace
          ? 'Detected via window.cardano.lace. Connects strictly on Cardano Preprod Testnet.'
          : 'Lace browser extension was not detected on this browser.',
        cip30Key: 'lace',
      },
      {
        id: 'eternl',
        name: 'Eternl Wallet (CIP-30 Preprod Prep)',
        mode: 'cip30',
        isAvailable: hasEternl,
        isInstalled: hasEternl,
        supportedNetworks: ['Cardano Preprod Testnet'],
        description: hasEternl
          ? 'Detected via window.cardano.eternl. Connects strictly on Cardano Preprod Testnet.'
          : 'Eternl browser extension was not detected on this browser.',
        cip30Key: 'eternl',
      },
      {
        id: 'nami',
        name: 'Nami / Other CIP-30 Wallet',
        mode: 'cip30',
        isAvailable: hasNami,
        isInstalled: hasNami,
        supportedNetworks: ['Cardano Preprod Testnet'],
        description: hasNami
          ? 'Detected via window.cardano.nami. Connects strictly on Cardano Preprod Testnet.'
          : 'Compatible CIP-30 browser extension was not detected on this browser.',
        cip30Key: 'nami',
      },
    ]

    return isIntegrationMode()
      ? allWallets.filter((w) => w.mode === 'cip30')
      : allWallets
  }

  async connectWallet(
    providerId: WalletProviderId,
    options?: WalletConnectOptions,
  ): Promise<ConnectedWalletState> {
    await simulateDelay(260)

    if (options?.simulateOutcome === 'rejected') {
      return {
        ...createDisconnectedWalletState(),
        status: 'Connection Rejected',
        providerId,
        providerName:
          providerId === 'demo'
            ? 'Demo Wallet (Simulated)'
            : `${providerId.toUpperCase()} Wallet`,
        errorMessage:
          'Wallet connection request was rejected by the user. No permissions were granted.',
      }
    }

    if (options?.simulateOutcome === 'unavailable') {
      return {
        ...createDisconnectedWalletState(),
        status: 'Wallet Unavailable',
        providerId,
        providerName: `${providerId.toUpperCase()} Wallet`,
        errorMessage:
          'Selected Cardano CIP-30 wallet provider is not installed or unavailable in this browser.',
      }
    }

    if (options?.simulateOutcome === 'network-mismatch') {
      return {
        ...createDisconnectedWalletState(),
        status: 'Network Mismatch',
        providerId,
        providerName:
          providerId === 'demo'
            ? 'Demo Wallet (Simulated)'
            : `${providerId.toUpperCase()} Wallet`,
        network: 'Cardano Preprod Testnet',
        errorMessage:
          'Wallet is set to an incompatible Cardano network (Mainnet is blocked). Switch your wallet to Cardano Preprod Testnet or use Demo Wallet.',
      }
    }

    if (providerId === 'demo') {
      if (isIntegrationMode()) {
        return {
          ...createDisconnectedWalletState(),
          status: 'Wallet Unavailable',
          providerId: 'demo',
          providerName: 'Demo Wallet (Disabled)',
          network: 'Cardano Preprod Testnet',
          errorMessage:
            'Simulated Demo Wallet is disabled in Integration Mode. Connect a Cardano Preprod Testnet CIP-30 wallet instead.',
        }
      }
      return {
        status: 'Connected',
        providerId: 'demo',
        providerName: 'Demo Wallet (Simulated)',
        mode: 'demo',
        address: this.demoAccountLabel,
        network: 'Demo Mode',
        balanceTada: this.demoBalanceTada,
        isDemoWallet: true,
        errorMessage: null,
        connectedAt: new Date().toISOString(),
      }
    }

    // Attempt real CIP-30 detection ONLY if present in browser; never fall back silently to Demo Wallet!
    const registry = getWindowCardanoRegistry()
    const entry = registry?.[providerId]
    if (!entry || typeof entry.enable !== 'function') {
      return {
        ...createDisconnectedWalletState(),
        status: 'Wallet Unavailable',
        providerId,
        providerName: `${providerId.toUpperCase()} Wallet`,
        errorMessage: `${providerId.toUpperCase()} CIP-30 extension is not installed or not enabled in this browser. Install it or select Demo Wallet explicitly.`,
      }
    }

    try {
      const api = await entry.enable()
      const networkId = await api.getNetworkId()
      // CIP-30: networkId 0 = Testnet/Preprod, 1 = Mainnet (Mainnet MUST be blocked)
      if (networkId !== 0) {
        return {
          ...createDisconnectedWalletState(),
          status: 'Network Mismatch',
          providerId,
          providerName: entry.name ?? providerId,
          mode: 'cip30',
          network: 'Cardano Preprod Testnet',
          errorMessage:
            'Cardano Mainnet is blocked for FairTender testing. Switch your wallet extension to Cardano Preprod Testnet (networkId 0).',
        }
      }

      const rawUsed = await api.getUsedAddresses()
      const rawUnused = rawUsed.length > 0 ? [] : await api.getUnusedAddresses()
      const hexOrBech32Address =
        rawUsed[0] ?? rawUnused[0] ?? (await api.getChangeAddress())

      return {
        status: 'Connected',
        providerId,
        providerName: entry.name ?? `${providerId.toUpperCase()} (CIP-30)`,
        mode: 'cip30',
        address: hexOrBech32Address,
        network: 'Cardano Preprod Testnet',
        balanceTada: null,
        isDemoWallet: false,
        errorMessage: null,
        connectedAt: new Date().toISOString(),
      }
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'CIP-30 wallet authorization was declined or failed.'
      const isRejected = /reject|cancel|declin|denied/i.test(message)
      return {
        ...createDisconnectedWalletState(),
        status: isRejected ? 'Connection Rejected' : 'Error',
        providerId,
        providerName: entry.name ?? providerId,
        mode: 'cip30',
        network: 'Cardano Preprod Testnet',
        errorMessage: message,
      }
    }
  }

  async disconnectWallet(): Promise<ConnectedWalletState> {
    await simulateDelay(90)
    return createDisconnectedWalletState()
  }

  async getWalletAddress(state: ConnectedWalletState): Promise<string | null> {
    return state.address
  }

  async getWalletBalance(state: ConnectedWalletState): Promise<number | null> {
    return state.isDemoWallet ? this.demoBalanceTada : state.balanceTada
  }

  async getNetwork(state: ConnectedWalletState): Promise<CardanoNetwork> {
    return state.network
  }
}

export const walletService = new MockCardanoWalletAdapter()
