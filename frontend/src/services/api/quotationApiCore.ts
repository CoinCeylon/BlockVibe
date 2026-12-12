import type { UserRole } from '../../types/common'
import type {
  ExtractionAttemptResponseDto,
  ExtractionStartRequestDto,
  QuotationConfirmationResponseDto,
  QuotationConfirmRequestDto,
  QuotationCreateRequestDto,
  QuotationDetailResponseDto,
  QuotationDocumentResponseDto,
  QuotationDocumentUploadResponseDto,
  QuotationEditRequestDto,
  QuotationListQueryParams,
  QuotationSubmissionStatusResponseDto,
  QuotationSubmitRequestDto,
  QuotationSummaryResponseDto,
} from '../../types/quotationApi'
import { buildQuotationDocumentUploadFormData } from '../../utils/quotationDocumentValidation'
import { EXTRACTION_REQUEST_TIMEOUT_MS } from '../../utils/quotationExtraction'
import { BID_SUBMISSION_REQUEST_TIMEOUT_MS } from '../../utils/quotationSubmission'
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

    listDocuments(
      quotationId: string,
      signal?: AbortSignal,
    ): Promise<QuotationDocumentResponseDto[]> {
      return client.get<QuotationDocumentResponseDto[]>(
        `/quotations/${encodeURIComponent(quotationId)}/documents`,
        {
          signal,
          includeOrganizationHeader: true,
        },
        MODULE_NAME,
      )
    },

    uploadDocument(
      quotationId: string,
      params: {
        file: File | Blob
        filename?: string
        expectedUpdatedAt: string
      },
      options?: {
        signal?: AbortSignal
        onUploadProgress?: (percent: number) => void
      },
    ): Promise<QuotationDocumentUploadResponseDto> {
      const formData = buildQuotationDocumentUploadFormData(
        params.file,
        params.expectedUpdatedAt,
        params.filename,
      )

      return client.post<QuotationDocumentUploadResponseDto, FormData>(
        `/quotations/${encodeURIComponent(quotationId)}/documents`,
        formData,
        {
          signal: options?.signal,
          includeOrganizationHeader: true,
          onUploadProgress: options?.onUploadProgress,
        },
        MODULE_NAME,
      )
    },

    listDocumentExtractions(
      quotationId: string,
      documentId: string,
      signal?: AbortSignal,
    ): Promise<ExtractionAttemptResponseDto[]> {
      return client.get<ExtractionAttemptResponseDto[]>(
        `/quotations/${encodeURIComponent(quotationId)}/documents/${encodeURIComponent(documentId)}/extractions`,
        {
          signal,
          includeOrganizationHeader: true,
        },
        MODULE_NAME,
      )
    },

    extractDocument(
      quotationId: string,
      documentId: string,
      payload: ExtractionStartRequestDto,
      signal?: AbortSignal,
    ): Promise<ExtractionAttemptResponseDto> {
      return client.post<ExtractionAttemptResponseDto, ExtractionStartRequestDto>(
        `/quotations/${encodeURIComponent(quotationId)}/documents/${encodeURIComponent(documentId)}/extract`,
        payload,
        {
          signal,
          includeOrganizationHeader: true,
          timeoutMs: EXTRACTION_REQUEST_TIMEOUT_MS,
        },
        MODULE_NAME,
      )
    },

    confirmQuotation(
      quotationId: string,
      payload: QuotationConfirmRequestDto,
      signal?: AbortSignal,
    ): Promise<QuotationConfirmationResponseDto> {
      return client.post<
        QuotationConfirmationResponseDto,
        QuotationConfirmRequestDto
      >(
        `/quotations/${encodeURIComponent(quotationId)}/confirm`,
        payload,
        {
          signal,
          includeOrganizationHeader: true,
        },
        MODULE_NAME,
      )
    },

    getSubmissionStatus(
      quotationId: string,
      signal?: AbortSignal,
    ): Promise<QuotationSubmissionStatusResponseDto> {
      return client.get<QuotationSubmissionStatusResponseDto>(
        `/quotations/${encodeURIComponent(quotationId)}/submission`,
        {
          signal,
          includeOrganizationHeader: true,
        },
        MODULE_NAME,
      )
    },

    submitBid(
      quotationId: string,
      payload: QuotationSubmitRequestDto,
      signal?: AbortSignal,
    ): Promise<QuotationSubmissionStatusResponseDto> {
      return client.post<
        QuotationSubmissionStatusResponseDto,
        QuotationSubmitRequestDto
      >(
        `/quotations/${encodeURIComponent(quotationId)}/submit`,
        payload,
        {
          signal,
          includeOrganizationHeader: true,
          timeoutMs: BID_SUBMISSION_REQUEST_TIMEOUT_MS,
        },
        MODULE_NAME,
      )
    },
  }
}
