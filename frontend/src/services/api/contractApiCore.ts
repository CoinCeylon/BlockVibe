import type { UserRole } from '../../types/common'
import type {
  ContractResponseDto,
  TenderAwardRequestDto,
} from '../../types/contractApi'
import { CONTRACT_AWARD_REQUEST_TIMEOUT_MS } from '../../utils/contractAward'
import { AppApiError } from './apiErrors'
import { authSession } from './authSession'
import type { HttpClientInstance } from './httpClientCore'

const MODULE_NAME = 'Contract Award'

export function assertBuyerAwardAccess(
  role?: UserRole | null,
  activeOrganizationId?: string | null,
): string {
  const orgId = activeOrganizationId ?? authSession.getActiveOrganizationId()
  if (role !== 'buyer') {
    throw new AppApiError({
      code: 'FORBIDDEN',
      message:
        'Only authorized owning buyer accounts can confirm contract award.',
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

export function assertContractReadAccess(
  activeOrganizationId?: string | null,
): string {
  const orgId = activeOrganizationId ?? authSession.getActiveOrganizationId()
  if (!orgId) {
    throw new AppApiError({
      code: 'FORBIDDEN',
      message:
        'An active verified organization context (X-Organization-ID) is required to view contract records.',
      statusCode: 403,
      moduleName: MODULE_NAME,
      retryable: false,
    })
  }
  return orgId
}

export function createContractApi(
  client: Pick<HttpClientInstance, 'get' | 'post'>,
) {
  return {
    awardTender(
      tenderId: string,
      payload: TenderAwardRequestDto,
      signal?: AbortSignal,
    ): Promise<ContractResponseDto> {
      return client.post<ContractResponseDto, TenderAwardRequestDto>(
        `/tenders/${encodeURIComponent(tenderId)}/award`,
        payload,
        {
          signal,
          includeOrganizationHeader: true,
          timeoutMs: CONTRACT_AWARD_REQUEST_TIMEOUT_MS,
        },
        MODULE_NAME,
      )
    },

    getTenderContract(
      tenderId: string,
      signal?: AbortSignal,
    ): Promise<ContractResponseDto> {
      return client.get<ContractResponseDto>(
        `/tenders/${encodeURIComponent(tenderId)}/contract`,
        {
          signal,
          includeOrganizationHeader: true,
        },
        MODULE_NAME,
      )
    },

    getContractById(
      contractId: string,
      signal?: AbortSignal,
    ): Promise<ContractResponseDto> {
      return client.get<ContractResponseDto>(
        `/contracts/${encodeURIComponent(contractId)}`,
        {
          signal,
          includeOrganizationHeader: true,
        },
        MODULE_NAME,
      )
    },
  }
}
