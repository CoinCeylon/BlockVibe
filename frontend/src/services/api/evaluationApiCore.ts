import type { UserRole } from '../../types/common'
import type {
  TenderEvaluateRequestDto,
  TenderEvaluationResponseDto,
} from '../../types/evaluationApi'
import { EVALUATION_REQUEST_TIMEOUT_MS } from '../../utils/backendEvaluation'
import { AppApiError } from './apiErrors'
import { authSession } from './authSession'
import type { HttpClientInstance } from './httpClientCore'

const MODULE_NAME = 'Backend Evaluation'

export function assertBuyerEvaluationAccess(
  role?: UserRole | null,
  activeOrganizationId?: string | null,
): string {
  const orgId = activeOrganizationId ?? authSession.getActiveOrganizationId()
  if (role !== 'buyer') {
    throw new AppApiError({
      code: 'FORBIDDEN',
      message:
        'Only authorized buyer accounts can view or trigger tender evaluation.',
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

export function createEvaluationApi(
  client: Pick<HttpClientInstance, 'get' | 'post'>,
) {
  return {
    getEvaluationStatus(
      tenderId: string,
      signal?: AbortSignal,
    ): Promise<TenderEvaluationResponseDto> {
      return client.get<TenderEvaluationResponseDto>(
        `/tenders/${encodeURIComponent(tenderId)}/evaluation`,
        {
          signal,
          includeOrganizationHeader: true,
        },
        MODULE_NAME,
      )
    },

    evaluateTender(
      tenderId: string,
      payload: TenderEvaluateRequestDto,
      signal?: AbortSignal,
    ): Promise<TenderEvaluationResponseDto> {
      return client.post<TenderEvaluationResponseDto, TenderEvaluateRequestDto>(
        `/tenders/${encodeURIComponent(tenderId)}/evaluate`,
        payload,
        {
          signal,
          includeOrganizationHeader: true,
          timeoutMs: EVALUATION_REQUEST_TIMEOUT_MS,
        },
        MODULE_NAME,
      )
    },
  }
}
