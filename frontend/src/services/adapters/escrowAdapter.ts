import { FEATURE_FLAGS, isIntegrationMode } from '../../config/featureFlags'
import type { UserRole } from '../../types/common'
import type {
  ContractEscrowSummary,
  EscrowRecord,
} from '../../types/escrow'
import type { ContractEscrowResponseDto } from '../../types/escrowApi'
import type { ConnectedWalletState } from '../../types/wallet'
import {
  DEMO_ESCROW_LOVELACE,
  mapEscrowActionRequest,
  mapEscrowDtoToSummary,
} from '../../utils/contractEscrow'
import { createModuleNotConfiguredError } from '../api/apiErrors'
import {
  assertBuyerEscrowActionAccess,
  assertEscrowReadAccess,
  escrowApi,
} from '../api/escrowApi'
import { escrowService } from '../escrowService'

export type EscrowOperationKind = 'lock' | 'release' | 'refund'

export function assertEscrowIntegrationEnabled(): void {
  if (!FEATURE_FLAGS.enableEscrowIntegration) {
    throw createModuleNotConfiguredError(
      'cardano',
      'Proposed Cardano escrow endpoints (POST /contracts/{id}/escrow/lock|release|refund, GET /contracts/{id}/escrow) are disabled by default (VITE_ENABLE_ESCROW_INTEGRATION=false) until backend confirmation.',
    )
  }
}

export const escrowAdapter = {
  isEscrowEndpointEnabled(): boolean {
    return FEATURE_FLAGS.enableEscrowIntegration
  },

  async getContractEscrowStatus(
    contractId: string,
    options: { role?: UserRole | null; activeOrgId?: string | null } = {},
    signal?: AbortSignal,
  ): Promise<ContractEscrowSummary | null> {
    if (!isIntegrationMode()) {
      return null
    }

    assertEscrowIntegrationEnabled()
    assertEscrowReadAccess(options.activeOrgId)
    const dto = await escrowApi.getContractEscrow(contractId, signal)
    return mapEscrowDtoToSummary(dto, {
      isEndpointEnabled: true,
      activeRole: options.role,
      isSimulated: false,
    })
  },

  async executeEscrowOperation(
    contractId: string,
    operation: EscrowOperationKind,
    acknowledged: boolean,
    options: { role?: UserRole | null; activeOrgId?: string | null } = {},
    signal?: AbortSignal,
  ): Promise<ContractEscrowSummary> {
    if (!isIntegrationMode()) {
      throw createModuleNotConfiguredError(
        'cardano',
        'Demo Mode simulates Cardano escrow transitions locally rather than calling /contracts/{id}/escrow/*.',
      )
    }

    assertEscrowIntegrationEnabled()
    assertBuyerEscrowActionAccess(options.role, options.activeOrgId)
    const payload = mapEscrowActionRequest(acknowledged)

    const dto =
      operation === 'lock'
        ? await escrowApi.lockContractEscrow(contractId, payload, signal)
        : operation === 'release'
          ? await escrowApi.releaseContractEscrow(contractId, payload, signal)
          : await escrowApi.refundContractEscrow(contractId, payload, signal)

    return mapEscrowDtoToSummary(dto, {
      isEndpointEnabled: true,
      activeRole: options.role,
      isSimulated: false,
    })
  },

  buildDemoContractEscrowSummary(input: {
    contractId: string
    tenderId?: string | null
    contractValueMinor?: number | null
  }): ContractEscrowSummary {
    const demoDto: ContractEscrowResponseDto = {
      escrow_id: null,
      contract_id: input.contractId,
      tender_id: input.tenderId ?? null,
      status: 'NOT_FOUND',
      operation_state: 'NOT_STARTED',
      amount_lovelace: DEMO_ESCROW_LOVELACE,
      contract_value_minor: input.contractValueMinor ?? null,
      currency: 'LKR',
      network: 'preprod',
      script_address: null,
      escrow_commitment: null,
      rule_commitment: null,
      datum_hash: null,
      authorization_mode: 'DEMO',
      deadline_at: null,
      lock_tx_id: null,
      release_tx_id: null,
      refund_tx_id: null,
      explorer_url: null,
      confirmations: null,
      can_lock: false,
      can_release: false,
      can_refund: false,
      locked_at: null,
      released_at: null,
      refunded_at: null,
      updated_at: null,
      error_code: null,
    }

    return mapEscrowDtoToSummary(demoDto, {
      isEndpointEnabled: false,
      activeRole: 'buyer',
      isSimulated: true,
    })
  },

  async getEscrows(): Promise<EscrowRecord[]> {
    if (isIntegrationMode()) {
      assertEscrowIntegrationEnabled()
      throw createModuleNotConfiguredError(
        'cardano',
        'Contract-scoped escrow inspection uses GET /contracts/{contract_id}/escrow in Integration Mode.',
      )
    }
    return escrowService.getEscrows()
  },

  async prepareFundingTransaction(
    escrowId: string,
    wallet: ConnectedWalletState,
  ) {
    if (isIntegrationMode()) {
      assertEscrowIntegrationEnabled()
      throw createModuleNotConfiguredError(
        'cardano',
        'Integration Mode submits backend-managed escrow actions via POST /contracts/{id}/escrow/lock without sending wallet credentials or signatures from the browser.',
      )
    }
    return escrowService.prepareFundingTransaction(escrowId, wallet)
  },

  async prepareReleaseTransaction(
    escrowId: string,
    wallet: ConnectedWalletState,
  ) {
    if (isIntegrationMode()) {
      assertEscrowIntegrationEnabled()
      throw createModuleNotConfiguredError(
        'cardano',
        'Integration Mode submits backend-managed escrow actions via POST /contracts/{id}/escrow/release without sending wallet credentials or signatures from the browser.',
      )
    }
    return escrowService.prepareReleaseTransaction(escrowId, wallet)
  },
}
