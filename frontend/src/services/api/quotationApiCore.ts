import type { UserRole } from '../../types/common'
import type {
  QuotationCreateRequestDto,
  QuotationDetailResponseDto,
  QuotationEditRequestDto,
  QuotationListQueryParams,
  QuotationSummaryResponseDto,
} from '../../types/quotationApi'
import { AppApiError } from './apiErrors'
import { authSession } from './authSession'
import type { HttpClientInstance } from './httpClientCore'

const MODULE_NAME = 'Backend Quotations'

export function assertSupplierQuotationAccess(
  role?: UserRole | null,
  activeOrganizationId?: string | null,
): string {
  const orgId = activeOrganizationId ?? authSession.getActiveOrganizationId()
  if (role !== 'supplier') {
    throw new AppApiError({
      code: 'FORBIDDEN',
      message:
        'Only authenticated accounts with an active supplier organization membership can access quotation endpoints.',
      statusCode: 403,
      moduleName: MODULE_NAME,
      retryable: false,
    })
  }
  if (!orgId) {
    throw new AppApiError({
      code: 'FORBIDDEN',
      message:
        'A verified active supplier organization context (X-Organization-ID) is required.',
      statusCode: 403,
      moduleName: MODULE_NAME,
      retryable: false,
    })
  }
  return orgId
}

export function createQuotationApi(
  client: Pick<HttpClientInstance, 'get' | 'post' | 'patch'>,
) {
  return {
    createDraft(
      payload: QuotationCreateRequestDto,
      signal?: AbortSignal,
    ): Promise<QuotationDetailResponseDto> {
      return client.post<QuotationDetailResponseDto, QuotationCreateRequestDto>(
        '/quotations',
        payload,
        {
          signal,
          includeOrganizationHeader: true,
        },
        MODULE_NAME,
      )
    },

    listQuotations(
      query: QuotationListQueryParams = {},
      signal?: AbortSignal,
    ): Promise<QuotationSummaryResponseDto[]> {
      const limit = Math.min(100, Math.max(1, Math.trunc(query.limit ?? 50)))
      const offset = Math.max(0, Math.trunc(query.offset ?? 0))

      return client.get<QuotationSummaryResponseDto[]>(
        '/quotations',
        {
          signal,
          includeOrganizationHeader: true,
          params: { limit, offset },
        },
        MODULE_NAME,
      )
    },

    getQuotationById(
      quotationId: string,
      signal?: AbortSignal,
    ): Promise<QuotationDetailResponseDto> {
      return client.get<QuotationDetailResponseDto>(
        `/quotations/${encodeURIComponent(quotationId)}`,
        {
          signal,
          includeOrganizationHeader: true,
        },
        MODULE_NAME,
      )
    },

    updateDraft(
      quotationId: string,
      payload: QuotationEditRequestDto,
      signal?: AbortSignal,
    ): Promise<QuotationDetailResponseDto> {
      return client.patch<QuotationDetailResponseDto, QuotationEditRequestDto>(
        `/quotations/${encodeURIComponent(quotationId)}`,
        payload,
        {
          signal,
          includeOrganizationHeader: true,
        },
        MODULE_NAME,
      )
    },
  }
}
