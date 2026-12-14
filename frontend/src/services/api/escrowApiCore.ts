import type { UserRole } from '../../types/common'
import type {
  ContractEscrowResponseDto,
  EscrowActionAckRequestDto,
} from '../../types/escrowApi'
import { ESCROW_ACTION_TIMEOUT_MS } from '../../utils/contractEscrow'
import { AppApiError } from './apiErrors'
import { authSession } from './authSession'
import type { HttpClientInstance } from './httpClientCore'

const MODULE_NAME = 'Cardano Escrow'

export function assertBuyerEscrowActionAccess(
  role?: UserRole | null,
  activeOrganizationId?: string | null,
): string {
  const orgId = activeOrganizationId ?? authSession.getActiveOrganizationId()
  if (role !== 'buyer') {
    throw new AppApiError({
      code: 'FORBIDDEN',
      message:
        'Only authorized owning buyer accounts can execute escrow lock, release, or refund transactions.',
      statusCode: 403,
      moduleName: MODULE_NAME,
      retryable: false,
    })
  }
  if (!orgId) {
    throw new AppApiError({
      code: 'FORBIDDEN',
      message:
        'An active verified buyer organization context (X-Organization-ID) is required.',
      statusCode: 403,
      moduleName: MODULE_NAME,
      retryable: false,
    })
  }
  return orgId
}

export function assertEscrowReadAccess(
  activeOrganizationId?: string | null,
): string {
  const orgId = activeOrganizationId ?? authSession.getActiveOrganizationId()
  if (!orgId) {
    throw new AppApiError({
      code: 'FORBIDDEN',
      message:
        'An active verified organization context (X-Organization-ID) is required to inspect escrow status.',
      statusCode: 403,
      moduleName: MODULE_NAME,
      retryable: false,
    })
  }
  return orgId
}

export function createEscrowApi(
  client: Pick<HttpClientInstance, 'get' | 'post'>,
) {
  return {
    getContractEscrow(
      contractId: string,
      signal?: AbortSignal,
    ): Promise<ContractEscrowResponseDto> {
      return client.get<ContractEscrowResponseDto>(
        `/contracts/${encodeURIComponent(contractId)}/escrow`,
        {
          signal,
          includeOrganizationHeader: true,
        },
        MODULE_NAME,
      )
    },

    lockContractEscrow(
      contractId: string,
      payload: EscrowActionAckRequestDto,
      signal?: AbortSignal,
    ): Promise<ContractEscrowResponseDto> {
      return client.post<ContractEscrowResponseDto, EscrowActionAckRequestDto>(
        `/contracts/${encodeURIComponent(contractId)}/escrow/lock`,
        payload,
        {
          signal,
          includeOrganizationHeader: true,
          timeoutMs: ESCROW_ACTION_TIMEOUT_MS,
        },
        MODULE_NAME,
      )
    },

    releaseContractEscrow(
      contractId: string,
      payload: EscrowActionAckRequestDto,
      signal?: AbortSignal,
    ): Promise<ContractEscrowResponseDto> {
      return client.post<ContractEscrowResponseDto, EscrowActionAckRequestDto>(
        `/contracts/${encodeURIComponent(contractId)}/escrow/release`,
        payload,
        {
          signal,
          includeOrganizationHeader: true,
          timeoutMs: ESCROW_ACTION_TIMEOUT_MS,
        },
        MODULE_NAME,
      )
    },

    refundContractEscrow(
      contractId: string,
      payload: EscrowActionAckRequestDto,
      signal?: AbortSignal,
    ): Promise<ContractEscrowResponseDto> {
      return client.post<ContractEscrowResponseDto, EscrowActionAckRequestDto>(
        `/contracts/${encodeURIComponent(contractId)}/escrow/refund`,
        payload,
        {
          signal,
          includeOrganizationHeader: true,
          timeoutMs: ESCROW_ACTION_TIMEOUT_MS,
        },
        MODULE_NAME,
      )
    },
  }
}
