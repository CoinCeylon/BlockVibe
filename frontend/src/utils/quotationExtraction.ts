import type { UserRole } from '../types/common'
import type {
  IntegrationQuotationEditDraft,
  IntegrationQuotationEditItem,
  QuotationExtractionAttempt,
  QuotationExtractionResult,
  QuotationRecord,
} from '../types/quotation'
import type {
  AiExtractionResultDto,
  ExtractionAttemptResponseDto,
  ExtractionStartRequestDto,
} from '../types/quotationApi'
import type { Tender } from '../types/tender'
import { nullableMinorUnitsToEditableRupeesString } from './money'
import { evaluateEditableIntegrationDraft } from './quotationMappers'

export const MAX_EXTRACTION_ATTEMPTS_PER_DOCUMENT = 3
export const EXTRACTION_REQUEST_TIMEOUT_MS = 150_000

export function mapExtractionStartRequest(
  expectedUpdatedAt: string,
): ExtractionStartRequestDto {
  if (!expectedUpdatedAt || !expectedUpdatedAt.trim()) {
    throw new Error(
      'Exact quotation revision timestamp (updated_at) is required before extraction.',
    )
  }
  return {
    expected_updated_at: expectedUpdatedAt,
  }
}

export function computeExtractionMissingFields(
  result: Omit<QuotationExtractionResult, 'missingFields'> | null,
): string[] {
  if (!result) return []

  const missing: string[] = []
  if (!result.supplierName) missing.push('Supplier Name')
  if (!result.quotationReference) missing.push('Quotation Reference')
  if (!result.quotationDate) missing.push('Quotation Date')
  if (!result.currency) missing.push('Currency')
  if (!result.items || result.items.length === 0) missing.push('Line Items')
  if (result.subtotalMinor === null) missing.push('Subtotal')
  if (result.taxMinor === null) missing.push('Tax')
  if (result.discountMinor === null) missing.push('Discount')
  if (result.totalPriceMinor === null) missing.push('Total Price')
  if (result.deliveryDays === null) missing.push('Delivery Days')
  if (!result.validUntil) missing.push('Valid Until Date')
  if (!result.paymentTerms) missing.push('Payment Terms')
  return missing
}

export function mapAiExtractionResultDto(
  dto: AiExtractionResultDto,
): QuotationExtractionResult {
  const base: Omit<QuotationExtractionResult, 'missingFields'> = {
    schemaVersion: dto.schema_version,
    quotationId: dto.quotation_id,
    tenderId: dto.tender_id,
    supplierName: dto.supplier_name,
    quotationReference: dto.quotation_reference,
    quotationDate: dto.quotation_date,
    currency: dto.currency,
    items: dto.items
      ? dto.items.map((item) => ({
          description: item.description,
          quantity: item.quantity,
          unitPriceMinor: item.unit_price_minor,
          lineTotalMinor: item.line_total_minor,
          specifications: item.specifications ?? null,
          brand: item.brand,
          model: item.model,
          warrantyMonths: item.warranty_months,
        }))
      : null,
    subtotalMinor: dto.subtotal_minor,
    taxMinor: dto.tax_minor,
    discountMinor: dto.discount_minor,
    totalPriceMinor: dto.total_price_minor,
    deliveryDays: dto.delivery_days,
    validUntil: dto.valid_until,
    paymentTerms: dto.payment_terms,
    extractionConfidence: dto.extraction_confidence,
    validationWarnings: (dto.validation_errors ?? []).map((err) => ({
      field: err.field,
      code: err.code,
      message: err.message,
    })),
    extractionStatus: dto.extraction_status,
  }

  return {
    ...base,
    missingFields: computeExtractionMissingFields(base),
  }
}

export function mapExtractionAttemptDtoToRecord(
  dto: ExtractionAttemptResponseDto,
): QuotationExtractionAttempt {
  return {
    extractionId: dto.extraction_id,
    documentId: dto.document_id,
    quotationId: dto.quotation_id,
    extractionStatus: dto.extraction_status,
    reviewStatus: dto.review_status,
    result: dto.result ? mapAiExtractionResultDto(dto.result) : null,
    processingTimeMs: dto.processing_time_ms,
    errorCode: dto.error_code,
    completedAt: dto.completed_at,
  }
}

export interface DocumentExtractionEligibility {
  canExtract: boolean
  isRetryAfterFailure: boolean
  remainingAttempts: number
  reason: string | null
}

export function getDocumentExtractionEligibility(params: {
  quotation: QuotationRecord | null | undefined
  linkedTender: Tender | null | undefined
  attempts: QuotationExtractionAttempt[]
  activeRole?: UserRole | null
  activeOrganizationId?: string | null
}): DocumentExtractionEligibility {
  const attemptCount = params.attempts.length
  const remainingAttempts = Math.max(
    0,
    MAX_EXTRACTION_ATTEMPTS_PER_DOCUMENT - attemptCount,
  )

  const draftCheck = evaluateEditableIntegrationDraft(
    params.quotation,
    params.linkedTender,
    'run AI extraction',
    {
      activeRole: params.activeRole,
      activeOrganizationId: params.activeOrganizationId,
    },
  )

  if (!draftCheck.eligible) {
    return {
      canExtract: false,
      isRetryAfterFailure: false,
      remainingAttempts,
      reason: draftCheck.reason,
    }
  }

  if (params.attempts.some((a) => a.extractionStatus === 'processing')) {
    return {
      canExtract: false,
      isRetryAfterFailure: false,
      remainingAttempts,
      reason:
        'An extraction attempt is currently processing for this document. Wait or refresh extraction history.',
    }
  }

  if (
    params.attempts.some(
      (a) =>
        a.extractionStatus === 'extracted' ||
        a.extractionStatus === 'needs_review',
    )
  ) {
    return {
      canExtract: false,
      isRetryAfterFailure: false,
      remainingAttempts,
      reason:
        'This document already has a completed AI extraction result. Retries are only permitted after failed attempts.',
    }
  }

  if (attemptCount >= MAX_EXTRACTION_ATTEMPTS_PER_DOCUMENT) {
    return {
      canExtract: false,
      isRetryAfterFailure: false,
      remainingAttempts: 0,
      reason: `Maximum ${MAX_EXTRACTION_ATTEMPTS_PER_DOCUMENT} extraction attempts per document reached.`,
    }
  }

  return {
    canExtract: true,
    isRetryAfterFailure: attemptCount > 0,
    remainingAttempts,
    reason: null,
  }
}

/**
 * Applies user-reviewed AI extracted values into a local draft edit form state
 * WITHOUT altering expectedUpdatedAt, persistedItemCount, or server data.
 * Changes are only persisted when the supplier explicitly submits PATCH /quotations/{id}.
 */
export function mergeExtractionResultIntoDraft(
  currentDraft: IntegrationQuotationEditDraft,
  result: QuotationExtractionResult,
): IntegrationQuotationEditDraft {
  const extractedItems = result.items ?? []
  const maxRows = Math.min(
    100,
    Math.max(currentDraft.items.length, extractedItems.length),
  )

  const mergedItems: IntegrationQuotationEditItem[] = []
  for (let i = 0; i < maxRows; i += 1) {
    const existing = currentDraft.items[i]
    const extracted = extractedItems[i]

    if (!extracted) {
      if (existing) {
        mergedItems.push(existing)
      }
      continue
    }

    const specsEntries = extracted.specifications
      ? Object.entries(extracted.specifications).map(([key, value]) => ({
          key,
          value: typeof value === 'string' ? value : String(value),
        }))
      : existing?.specifications ?? []

    mergedItems.push({
      existingServerItemId: existing?.existingServerItemId ?? null,
      tenderItemId: existing?.tenderItemId ?? null,
      description: extracted.description ?? existing?.description ?? '',
      quantity:
        extracted.quantity !== null && extracted.quantity !== undefined
          ? String(extracted.quantity)
          : existing?.quantity ?? '',
      unitPriceRupees:
        extracted.unitPriceMinor !== null &&
        extracted.unitPriceMinor !== undefined
          ? nullableMinorUnitsToEditableRupeesString(extracted.unitPriceMinor)
          : existing?.unitPriceRupees ?? '',
      lineTotalRupees:
        extracted.lineTotalMinor !== null &&
        extracted.lineTotalMinor !== undefined
          ? nullableMinorUnitsToEditableRupeesString(extracted.lineTotalMinor)
          : existing?.lineTotalRupees ?? '',
      brand: extracted.brand ?? existing?.brand ?? '',
      model: extracted.model ?? existing?.model ?? '',
      warrantyMonths:
        extracted.warrantyMonths !== null &&
        extracted.warrantyMonths !== undefined
          ? String(extracted.warrantyMonths)
          : existing?.warrantyMonths ?? '',
      specifications: specsEntries,
    })
  }

  return {
    ...currentDraft,
    supplierName: result.supplierName ?? currentDraft.supplierName,
    quotationReference:
      result.quotationReference ?? currentDraft.quotationReference,
    quotationDate: result.quotationDate ?? currentDraft.quotationDate,
    subtotalRupees:
      result.subtotalMinor !== null
        ? nullableMinorUnitsToEditableRupeesString(result.subtotalMinor)
        : currentDraft.subtotalRupees,
    taxRupees:
      result.taxMinor !== null
        ? nullableMinorUnitsToEditableRupeesString(result.taxMinor)
        : currentDraft.taxRupees,
    discountRupees:
      result.discountMinor !== null
        ? nullableMinorUnitsToEditableRupeesString(result.discountMinor)
        : currentDraft.discountRupees,
    totalPriceRupees:
      result.totalPriceMinor !== null
        ? nullableMinorUnitsToEditableRupeesString(result.totalPriceMinor)
        : currentDraft.totalPriceRupees,
    deliveryDays:
      result.deliveryDays !== null && result.deliveryDays !== undefined
        ? String(result.deliveryDays)
        : currentDraft.deliveryDays,
    validUntil: result.validUntil ?? currentDraft.validUntil,
    paymentTerms: result.paymentTerms ?? currentDraft.paymentTerms,
    items: mergedItems,
  }
}
