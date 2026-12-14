import { FEATURE_FLAGS, isIntegrationMode } from '../../config/featureFlags'
import type { UserRole } from '../../types/common'
import type {
  IntegrationQuotationEditDraft,
  QuotationBackendDocumentRecord,
  QuotationBidSubmissionStatus,
  QuotationConfirmationResult,
  QuotationExtractionAttempt,
  QuotationRecord,
} from '../../types/quotation'
import type { QuotationListQueryParams } from '../../types/quotationApi'
import type { Tender } from '../../types/tender'
import {
  mapConfirmationResponseDtoToResult,
  mapConfirmQuotationRequest,
} from '../../utils/quotationConfirmation'
import {
  mapExtractionAttemptDtoToRecord,
  mapExtractionStartRequest,
} from '../../utils/quotationExtraction'
import {
  mapCreateQuotationDraftRequest,
  mapEditDraftToQuotationEditRequest,
  mapQuotationDetailDtoToRecord,
  mapQuotationDocumentDtoToRecord,
  mapQuotationSummaryDtoToRecord,
} from '../../utils/quotationMappers'
import {
  mapSubmissionStatusDtoToDomain,
  mapSubmitQuotationRequest,
} from '../../utils/quotationSubmission'
import { createModuleNotConfiguredError } from '../api/apiErrors'
import { quotationApi } from '../api/quotationApi'
import { assertSupplierQuotationAccess } from '../api/quotationApiCore'
import {
  deleteQuotationDraft as deleteDemoQuotationDraft,
  getAllQuotations as getDemoAllQuotations,
  getQuotationById as getDemoQuotationById,
  getQuotationsByTenderId as getDemoQuotationsByTenderId,
  getSupplierQuotationById as getDemoSupplierQuotationById,
  getSupplierQuotations as getDemoSupplierQuotations,
  withdrawQuotation as withdrawDemoQuotation,
} from '../quotationService'
import { tenderAdapter } from './tenderAdapter'

export interface PaginatedQuotationResult {
  items: QuotationRecord[]
  limit: number
  offset: number
  hasMore: boolean
}

export { assertSupplierQuotationAccess }

function assertBidSubmissionEndpointEnabled(): void {
  if (!isIntegrationMode()) {
    throw createModuleNotConfiguredError(
      'backend',
      'Demo mode uses simulated local quotation submissions instead of backend bid submission endpoints.',
    )
  }
  if (
    !FEATURE_FLAGS.enableBackendApi ||
    !FEATURE_FLAGS.enableBidSubmissionIntegration
  ) {
    throw createModuleNotConfiguredError(
      'backend',
      'Proposed bid submission endpoints (POST /quotations/{quotation_id}/submit, GET /quotations/{quotation_id}/submission) are disabled by default (VITE_ENABLE_BID_SUBMISSION=false) pending backend confirmation.',
    )
  }
}

export const quotationAdapter = {
  async listSupplierQuotationsPage(
    query: QuotationListQueryParams = {},
    options: {
      supplierId?: string
      role?: UserRole | null
      tendersById?: Map<string, Tender>
    } = {},
    signal?: AbortSignal,
  ): Promise<PaginatedQuotationResult> {
    const limit = Math.min(100, Math.max(1, Math.trunc(query.limit ?? 50)))
    const offset = Math.max(0, Math.trunc(query.offset ?? 0))

    if (!isIntegrationMode()) {
      if (!options.supplierId) {
        return { items: [], limit, offset, hasMore: false }
      }
      const all = await getDemoSupplierQuotations(options.supplierId)
      const slice = all.slice(offset, offset + limit)
      return {
        items: slice,
        limit,
        offset,
        hasMore: offset + slice.length < all.length,
      }
    }

    assertSupplierQuotationAccess(options.role)
    const summaries = await quotationApi.listQuotations({ limit, offset }, signal)
    const items = summaries.map((dto) =>
      mapQuotationSummaryDtoToRecord(dto, options.tendersById?.get(dto.tender_id)),
    )

    return {
      items,
      limit,
      offset,
      hasMore: summaries.length === limit,
    }
  },

  async getSupplierQuotationDetails(
    quotationId: string,
    options: {
      supplierId?: string
      role?: UserRole | null
    } = {},
    signal?: AbortSignal,
  ): Promise<{ quotation: QuotationRecord | null; accessDenied: boolean }> {
    if (!isIntegrationMode()) {
      if (!options.supplierId) {
        return { quotation: null, accessDenied: false }
      }
      return getDemoSupplierQuotationById(quotationId, options.supplierId)
    }

    assertSupplierQuotationAccess(options.role)
    const detail = await quotationApi.getQuotationById(quotationId, signal)

    let linkedTender: Tender | null
    try {
      linkedTender = await tenderAdapter.getTenderById(detail.tender_id, undefined, signal)
    } catch {
      // Do not fail quotation retrieval if tender summary/detail is unavailable or 404.
      linkedTender = null
    }

    return {
      quotation: mapQuotationDetailDtoToRecord(detail, linkedTender),
      accessDenied: false,
    }
  },

  async createQuotationDraft(
    tenderId: string,
    role?: UserRole | null,
    linkedTender?: Tender | null,
    signal?: AbortSignal,
  ): Promise<QuotationRecord> {
    if (!isIntegrationMode()) {
      throw createModuleNotConfiguredError(
        'backend',
        'Demo mode uses the multi-step local quotation draft workflow.',
      )
    }

    assertSupplierQuotationAccess(role)
    const payload = mapCreateQuotationDraftRequest(tenderId)
    const created = await quotationApi.createDraft(payload, signal)

    let resolvedTender = linkedTender ?? null
    if (!resolvedTender) {
      try {
        resolvedTender = await tenderAdapter.getTenderById(created.tender_id, undefined, signal)
      } catch {
        resolvedTender = null
      }
    }

    return mapQuotationDetailDtoToRecord(created, resolvedTender)
  },

  async updateSupplierDraftQuotation(
    quotationId: string,
    draft: IntegrationQuotationEditDraft,
    options: {
      role?: UserRole | null
      linkedTender?: Tender | null
    } = {},
    signal?: AbortSignal,
  ): Promise<QuotationRecord> {
    if (!isIntegrationMode()) {
      throw createModuleNotConfiguredError(
        'backend',
        'Demo mode uses the local quotation store.',
      )
    }

    assertSupplierQuotationAccess(options.role)
    const payload = mapEditDraftToQuotationEditRequest(draft)
    const updated = await quotationApi.updateDraft(quotationId, payload, signal)

    let resolvedTender = options.linkedTender ?? null
    if (!resolvedTender) {
      try {
        resolvedTender = await tenderAdapter.getTenderById(
          updated.tender_id,
          undefined,
          signal,
        )
      } catch {
        resolvedTender = null
      }
    }

    return mapQuotationDetailDtoToRecord(updated, resolvedTender)
  },

  async listSupplierQuotationDocuments(
    quotationId: string,
    options: { role?: UserRole | null } = {},
    signal?: AbortSignal,
  ): Promise<QuotationBackendDocumentRecord[]> {
    if (!isIntegrationMode()) {
      return []
    }

    assertSupplierQuotationAccess(options.role)
    const docs = await quotationApi.listDocuments(quotationId, signal)
    return docs.map(mapQuotationDocumentDtoToRecord)
  },

  async uploadSupplierQuotationDocument(
    quotationId: string,
    params: {
      file: File | Blob
      filename?: string
      expectedUpdatedAt: string
    },
    options: {
      role?: UserRole | null
      signal?: AbortSignal
      onUploadProgress?: (percent: number) => void
    } = {},
  ): Promise<{
    document: QuotationBackendDocumentRecord
    quotationUpdatedAt: string
  }> {
    if (!isIntegrationMode()) {
      throw createModuleNotConfiguredError(
        'backend',
        'Demo mode uses in-browser session file previews instead of backend PDF uploads.',
      )
    }

    assertSupplierQuotationAccess(options.role)
    const result = await quotationApi.uploadDocument(
      quotationId,
      params,
      {
        signal: options.signal,
        onUploadProgress: options.onUploadProgress,
      },
    )
    return {
      document: mapQuotationDocumentDtoToRecord(result.document),
      quotationUpdatedAt: result.quotation_updated_at,
    }
  },

  async listSupplierDocumentExtractions(
    quotationId: string,
    documentId: string,
    options: { role?: UserRole | null } = {},
    signal?: AbortSignal,
  ): Promise<QuotationExtractionAttempt[]> {
    if (!isIntegrationMode()) {
      return []
    }

    assertSupplierQuotationAccess(options.role)
    const list = await quotationApi.listDocumentExtractions(
      quotationId,
      documentId,
      signal,
    )
    return list.map(mapExtractionAttemptDtoToRecord)
  },

  async extractSupplierDocument(
    quotationId: string,
    documentId: string,
    expectedUpdatedAt: string,
    options: { role?: UserRole | null } = {},
    signal?: AbortSignal,
  ): Promise<QuotationExtractionAttempt> {
    if (!isIntegrationMode()) {
      throw createModuleNotConfiguredError(
        'backend',
        'Demo mode uses mockAiService instead of backend extraction endpoints.',
      )
    }

    assertSupplierQuotationAccess(options.role)
    const payload = mapExtractionStartRequest(expectedUpdatedAt)
    const attempt = await quotationApi.extractDocument(
      quotationId,
      documentId,
      payload,
      signal,
    )
    return mapExtractionAttemptDtoToRecord(attempt)
  },

  async confirmSupplierQuotation(
    quotationId: string,
    params: {
      expectedUpdatedAt: string
      documentId: string
      extractionId: string
      acknowledged: boolean
    },
    options: { role?: UserRole | null } = {},
    signal?: AbortSignal,
  ): Promise<QuotationConfirmationResult> {
    if (!isIntegrationMode()) {
      throw createModuleNotConfiguredError(
        'backend',
        'Demo mode uses the simulated quotation submission form instead of backend confirmation.',
      )
    }

    assertSupplierQuotationAccess(options.role)
    const payload = mapConfirmQuotationRequest(params)
    const response = await quotationApi.confirmQuotation(
      quotationId,
      payload,
      signal,
    )
    return mapConfirmationResponseDtoToResult(response)
  },

  async getSupplierQuotationSubmissionStatus(
    quotationId: string,
    options: { role?: UserRole | null } = {},
    signal?: AbortSignal,
  ): Promise<QuotationBidSubmissionStatus> {
    assertBidSubmissionEndpointEnabled()
    assertSupplierQuotationAccess(options.role)
    const dto = await quotationApi.getSubmissionStatus(quotationId, signal)
    return mapSubmissionStatusDtoToDomain(dto)
  },

  async submitSupplierQuotationBid(
    quotationId: string,
    expectedUpdatedAt: string,
    options: { role?: UserRole | null } = {},
    signal?: AbortSignal,
  ): Promise<QuotationBidSubmissionStatus> {
    assertBidSubmissionEndpointEnabled()
    assertSupplierQuotationAccess(options.role)
    const payload = mapSubmitQuotationRequest(expectedUpdatedAt)
    const dto = await quotationApi.submitBid(quotationId, payload, signal)
    return mapSubmissionStatusDtoToDomain(dto)
  },

  async deleteSupplierDraft(id: string, supplierId: string): Promise<void> {
    if (isIntegrationMode()) {
      throw createModuleNotConfiguredError(
        'backend',
        'Quotation deletion is not supported in Integration Mode.',
      )
    }
    return deleteDemoQuotationDraft(id, supplierId)
  },

  async withdrawSupplierQuotation(
    id: string,
    supplierId: string,
  ): Promise<QuotationRecord> {
    if (isIntegrationMode()) {
      throw createModuleNotConfiguredError(
        'backend',
        'Quotation cancellation and withdrawal endpoints are pending backend integration.',
      )
    }
    return withdrawDemoQuotation(id, supplierId)
  },

  async getAllBuyerQuotations(): Promise<QuotationRecord[]> {
    if (isIntegrationMode()) {
      throw createModuleNotConfiguredError(
        'backend',
        'Buyer quotation listing and evaluation APIs are pending backend integration.',
      )
    }
    return getDemoAllQuotations()
  },

  async getQuotationsByTenderId(tenderId: string): Promise<QuotationRecord[]> {
    if (isIntegrationMode()) {
      throw createModuleNotConfiguredError(
        'backend',
        'Buyer & Auditor tender quotation evaluation endpoints are pending backend integration.',
      )
    }
    return getDemoQuotationsByTenderId(tenderId)
  },

  async getBuyerQuotationById(id: string): Promise<QuotationRecord | null> {
    if (isIntegrationMode()) {
      throw createModuleNotConfiguredError(
        'backend',
        'Buyer quotation inspection endpoints are pending backend integration.',
      )
    }
    return getDemoQuotationById(id)
  },
}
