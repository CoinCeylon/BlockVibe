import type { UserRole } from '../../types/common'
import type {
  TenderVerificationRequestDto,
  TenderVerificationResponseDto,
} from '../../types/verificationApi'
import { TENDER_VERIFICATION_REQUEST_TIMEOUT_MS } from '../../utils/tenderVerification'
import { AppApiError } from './apiErrors'
import { authSession } from './authSession'
import type { HttpClientInstance } from './httpClientCore'

const MODULE_NAME = 'Midnight Verification'

export function assertBuyerVerificationAccess(
  role?: UserRole | null,
  activeOrganizationId?: string | null,
): string {
  const orgId = activeOrganizationId ?? authSession.getActiveOrganizationId()
  if (role !== 'buyer') {
    throw new AppApiError({
      code: 'FORBIDDEN',
      message:
        'Only authorized buyer accounts can view or trigger tender-level Midnight verification.',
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

export function createVerificationApi(
  client: Pick<HttpClientInstance, 'get' | 'post'>,
) {
  return {
    getTenderVerification(
      tenderId: string,
      signal?: AbortSignal,
    ): Promise<TenderVerificationResponseDto> {
      return client.get<TenderVerificationResponseDto>(
        `/tenders/${encodeURIComponent(tenderId)}/verification`,
        {
          signal,
          includeOrganizationHeader: true,
        },
        MODULE_NAME,
      )
    },

    triggerTenderVerification(
      tenderId: string,
      payload: TenderVerificationRequestDto,
      signal?: AbortSignal,
    ): Promise<TenderVerificationResponseDto> {
      return client.post<
        TenderVerificationResponseDto,
        TenderVerificationRequestDto
      >(
        `/tenders/${encodeURIComponent(tenderId)}/verification`,
        payload,
        {
          signal,
          includeOrganizationHeader: true,
          timeoutMs: TENDER_VERIFICATION_REQUEST_TIMEOUT_MS,
        },
        MODULE_NAME,
      )
    },
  }
}
