import type { UserRole } from '../../types/common'
import type {
  PublicationStatusResponseDto,
  TenderCancelRequestDto,
  TenderCloseRequestDto,
  TenderClosureStatusResponseDto,
  TenderCreateRequestDto,
  TenderDetailResponseDto,
  TenderListQueryParams,
  TenderPublishRequestDto,
  TenderSummaryResponseDto,
  TenderUpdateRequestDto,
} from '../../types/tenderApi'
import { CLOSURE_REQUEST_TIMEOUT_MS } from '../../utils/tenderClosure'
import { PUBLISH_REQUEST_TIMEOUT_MS } from '../../utils/tenderMappers'
import { AppApiError } from './apiErrors'
import { authSession } from './authSession'
import type { HttpClientInstance } from './httpClientCore'

const MODULE_NAME = 'Backend Tenders'

export function assertBuyerPublicationAccess(
  role?: UserRole | null,
  activeOrganizationId?: string | null,
): string {
  const orgId = activeOrganizationId ?? authSession.getActiveOrganizationId()
  if (role !== 'buyer') {
    throw new AppApiError({
      code: 'FORBIDDEN',
      message:
        'Only authorized buyer accounts can view tender publication status.',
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

export function createTenderApi(
  client: Pick<HttpClientInstance, 'get' | 'post' | 'patch'>,
) {
  return {
    createDraft(
      payload: TenderCreateRequestDto,
      signal?: AbortSignal,
    ): Promise<TenderDetailResponseDto> {
      return client.post<TenderDetailResponseDto, TenderCreateRequestDto>(
        '/tenders',
        payload,
        {
          signal,
          includeOrganizationHeader: true,
        },
        MODULE_NAME,
      )
    },

    listTenders(
      query: TenderListQueryParams = {},
      signal?: AbortSignal,
    ): Promise<TenderSummaryResponseDto[]> {
      const limit = Math.min(100, Math.max(1, Math.trunc(query.limit ?? 50)))
      const offset = Math.max(0, Math.trunc(query.offset ?? 0))

      return client.get<TenderSummaryResponseDto[]>(
        '/tenders',
        {
          signal,
          includeOrganizationHeader: true,
          params: { limit, offset },
        },
        MODULE_NAME,
      )
    },

    getTenderById(
      tenderId: string,
      signal?: AbortSignal,
    ): Promise<TenderDetailResponseDto> {
      return client.get<TenderDetailResponseDto>(
        `/tenders/${encodeURIComponent(tenderId)}`,
        {
          signal,
          includeOrganizationHeader: true,
        },
        MODULE_NAME,
      )
    },

    updateDraft(
      tenderId: string,
      payload: TenderUpdateRequestDto,
      signal?: AbortSignal,
    ): Promise<TenderDetailResponseDto> {
      return client.patch<TenderDetailResponseDto, TenderUpdateRequestDto>(
        `/tenders/${encodeURIComponent(tenderId)}`,
        payload,
        {
          signal,
          includeOrganizationHeader: true,
        },
        MODULE_NAME,
      )
    },

    cancelDraft(
      tenderId: string,
      payload: TenderCancelRequestDto,
      signal?: AbortSignal,
    ): Promise<TenderDetailResponseDto> {
      return client.post<TenderDetailResponseDto, TenderCancelRequestDto>(
        `/tenders/${encodeURIComponent(tenderId)}/cancel`,
        payload,
        {
          signal,
          includeOrganizationHeader: true,
        },
        MODULE_NAME,
      )
    },

    getPublicationStatus(
      tenderId: string,
      signal?: AbortSignal,
    ): Promise<PublicationStatusResponseDto> {
      return client.get<PublicationStatusResponseDto>(
        `/tenders/${encodeURIComponent(tenderId)}/publication`,
        {
          signal,
          includeOrganizationHeader: true,
        },
        MODULE_NAME,
      )
    },

    publishTender(
      tenderId: string,
      payload: TenderPublishRequestDto,
      signal?: AbortSignal,
    ): Promise<PublicationStatusResponseDto> {
      return client.post<PublicationStatusResponseDto, TenderPublishRequestDto>(
        `/tenders/${encodeURIComponent(tenderId)}/publish`,
        payload,
        {
          signal,
          includeOrganizationHeader: true,
          timeoutMs: PUBLISH_REQUEST_TIMEOUT_MS,
        },
        MODULE_NAME,
      )
    },

    getClosureStatus(
      tenderId: string,
      signal?: AbortSignal,
    ): Promise<TenderClosureStatusResponseDto> {
      return client.get<TenderClosureStatusResponseDto>(
        `/tenders/${encodeURIComponent(tenderId)}/closure`,
        {
          signal,
          includeOrganizationHeader: true,
        },
        MODULE_NAME,
      )
    },

    closeTender(
      tenderId: string,
      payload: TenderCloseRequestDto,
      signal?: AbortSignal,
    ): Promise<TenderClosureStatusResponseDto> {
      return client.post<TenderClosureStatusResponseDto, TenderCloseRequestDto>(
        `/tenders/${encodeURIComponent(tenderId)}/close`,
        payload,
        {
          signal,
          includeOrganizationHeader: true,
          timeoutMs: CLOSURE_REQUEST_TIMEOUT_MS,
        },
        MODULE_NAME,
      )
    },
  }
}
