import {
  isModuleEnabledAndConfigured,
  MODULE_CONTRACTS,
} from '../../config/apiConfig'
import { isIntegrationMode } from '../../config/featureFlags'
import { createModuleNotConfiguredError } from '../api/apiErrors'
import { escrowService } from '../escrowService'
import type { EscrowRecord } from '../../types/escrow'
import type { ConnectedWalletState } from '../../types/wallet'

function assertEscrowIntegrationReady(): never {
  if (!isModuleEnabledAndConfigured('cardano')) {
    throw createModuleNotConfiguredError(
      'cardano',
      'Cardano escrow integration requires VITE_ENABLE_CARDANO=true and confirmed Aiken validator/tx-builder endpoints.',
    )
  }
  throw createModuleNotConfiguredError(
    'cardano',
    MODULE_CONTRACTS.cardano.missingContractNote,
  )
}

export const escrowAdapter = {
  async getEscrows(): Promise<EscrowRecord[]> {
    if (isIntegrationMode()) {
      assertEscrowIntegrationReady()
    }
    return escrowService.getEscrows()
  },

  async prepareFundingTransaction(
    escrowId: string,
    wallet: ConnectedWalletState,
  ) {
    if (isIntegrationMode()) {
      assertEscrowIntegrationReady()
    }
    return escrowService.prepareFundingTransaction(escrowId, wallet)
  },

  async prepareReleaseTransaction(
    escrowId: string,
    wallet: ConnectedWalletState,
  ) {
    if (isIntegrationMode()) {
      assertEscrowIntegrationReady()
    }
    return escrowService.prepareReleaseTransaction(escrowId, wallet)
  },
}
