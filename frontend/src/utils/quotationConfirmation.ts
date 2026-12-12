import type { UserRole } from '../types/common'
import type {
  QuotationBackendDocumentRecord,
  QuotationConfirmationResult,
  QuotationExtractionAttempt,
  QuotationRecord,
} from '../types/quotation'
import type {
  QuotationConfirmationResponseDto,
  QuotationConfirmRequestDto,
} from '../types/quotationApi'
import type { Tender } from '../types/tender'
import { MAX_SAFE_INTEGER_MINOR } from './money'
import { evaluateEditableIntegrationDraft } from './quotationMappers'

export const CONFIRMED_AWAITING_SUBMISSION_LABEL =
  'Confirmed — awaiting submission'

export function isQuotationConfirmedAwaitingSubmission(
  quotation:
    | Pick<QuotationRecord, 'status' | 'confirmedBy' | 'submittedAt'>
    | null
    | undefined,
): boolean {
  if (!quotation) return false
  return (
    quotation.status === 'Draft' &&
    Boolean(quotation.confirmedBy) &&
    !quotation.submittedAt
  )
}

export function getQuotationDisplayStatusLabel(
  quotation: Pick<QuotationRecord, 'status' | 'confirmedBy' | 'submittedAt'>,
): string {
  if (isQuotationConfirmedAwaitingSubmission(quotation)) {
    return CONFIRMED_AWAITING_SUBMISSION_LABEL
  }
  return quotation.status
}

export function mapConfirmQuotationRequest(params: {
  expectedUpdatedAt: string
  documentId: string
  extractionId: string
  acknowledged: boolean
}): QuotationConfirmRequestDto {
  const expectedUpdatedAt = params.expectedUpdatedAt
  if (!expectedUpdatedAt || !expectedUpdatedAt.trim()) {
    throw new Error(
      'Exact quotation revision timestamp (updated_at) is required before confirming.',
    )
  }
  const documentId = params.documentId.trim()
  if (!documentId) {
    throw new Error('Selected quotation PDF document is required.')
  }
  const extractionId = params.extractionId.trim()
  if (!extractionId) {
    throw new Error('Selected AI extraction result is required.')
  }
  if (params.acknowledged !== true) {
    throw new Error('Explicit supplier acknowledgement is required.')
  }

  return {
    expected_updated_at: expectedUpdatedAt,
    document_id: documentId,
    extraction_id: extractionId,
    acknowledged: true,
  }
}

export function mapConfirmationResponseDtoToResult(
  dto: QuotationConfirmationResponseDto,
): QuotationConfirmationResult {
  return {
    quotationId: dto.quotation_id,
    documentId: dto.document_id,
    extractionId: dto.extraction_id,
    confirmedBy: dto.confirmed_by,
    confirmedAt: dto.confirmed_at,
    quotationUpdatedAt: dto.quotation_updated_at,
    status: dto.status,
    isConfirmed: Boolean(dto.is_confirmed),
  }
}

function getColomboIsoDateToday(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Colombo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
}

function isValidSafeMinor(value: number | null | undefined): value is number {
  return (
    typeof value === 'number' &&
    Number.isSafeInteger(value) &&
    value >= 0 &&
    value <= MAX_SAFE_INTEGER_MINOR
  )
}

export function validateQuotationCompletenessForConfirmation(
  quotation: QuotationRecord,
  linkedTender: Tender | null | undefined,
  options: { todayIsoDate?: string } = {},
): string[] {
  const issues: string[] = []
  const today = options.todayIsoDate ?? getColomboIsoDateToday()

  const rawSupplierName = quotation.supplierInfo.organizationName.trim()
  if (!rawSupplierName || rawSupplierName === 'Supplier Organization') {
    issues.push('Supplier name must be saved in the quotation.')
  }

  if (
    !quotation.quotationReference.trim() ||
    quotation.quotationReference === quotation.id
  ) {
    issues.push('Quotation reference must be saved.')
  }

  if (!quotation.quotationDate) {
    issues.push('Quotation date is required.')
  } else if (quotation.quotationDate > today) {
    issues.push('Quotation date cannot be in the future.')
  }

  if (!quotation.validUntil) {
    issues.push('Validity date (valid until) is required.')
  } else {
    if (quotation.validUntil < today) {
      issues.push('Quotation validity date has expired.')
    }
    if (
      quotation.quotationDate &&
      quotation.validUntil < quotation.quotationDate
    ) {
      issues.push('Validity date precedes quotation date.')
    }
  }

  if (
    quotation.nullableDeliveryDays === null ||
    quotation.nullableDeliveryDays === undefined ||
    !Number.isInteger(quotation.nullableDeliveryDays) ||
    quotation.nullableDeliveryDays < 1 ||
    quotation.nullableDeliveryDays > 3650
  ) {
    issues.push('Delivery duration (1 to 3650 days) is required.')
  }

  const items = quotation.backendItems ?? []
  if (items.length === 0 || items.length > 100) {
    issues.push('At least 1 saved quotation line item (up to 100) is required.')
  }

  const allowedTenderItemIds = new Set(
    (linkedTender?.items ?? []).map((item) => item.id),
  )

  let calculatedSubtotalBig = 0n
  items.forEach((item, idx) => {
    const label = `Item #${idx + 1}`
    if (!item.description || !item.description.trim()) {
      issues.push(`${label}: description is required.`)
    }
    if (
      !item.tenderItemId ||
      (allowedTenderItemIds.size > 0 &&
        !allowedTenderItemIds.has(item.tenderItemId))
    ) {
      issues.push(`${label}: must be linked to a valid tender item.`)
    }
    if (
      typeof item.quantity !== 'number' ||
      !Number.isInteger(item.quantity) ||
      item.quantity < 1 ||
      item.quantity > 1_000_000
    ) {
      issues.push(`${label}: positive integer quantity (1–1,000,000) required.`)
    }
    if (!isValidSafeMinor(item.unitPriceMinor)) {
      issues.push(`${label}: unit price is required.`)
    }
    if (!isValidSafeMinor(item.lineTotalMinor)) {
      issues.push(`${label}: line total is required.`)
    }
    if (
      typeof item.quantity === 'number' &&
      Number.isInteger(item.quantity) &&
      item.quantity >= 1 &&
      isValidSafeMinor(item.unitPriceMinor) &&
      isValidSafeMinor(item.lineTotalMinor)
    ) {
      const calcBig = BigInt(item.quantity) * BigInt(item.unitPriceMinor)
      if (calcBig > BigInt(MAX_SAFE_INTEGER_MINOR)) {
        issues.push(`${label}: line total exceeds safe integer limit.`)
      } else if (BigInt(item.lineTotalMinor) !== calcBig) {
        issues.push(`${label}: line total does not match quantity × unit price.`)
      } else {
        calculatedSubtotalBig += calcBig
      }
    }
  })

  const pricing = quotation.nullablePricing
  if (
    !pricing ||
    !isValidSafeMinor(pricing.subtotalMinor) ||
    !isValidSafeMinor(pricing.taxMinor) ||
    !isValidSafeMinor(pricing.discountMinor) ||
    !isValidSafeMinor(pricing.totalPriceMinor)
  ) {
    issues.push(
      'Subtotal, tax, discount, and final total must all be saved before confirming.',
    )
  } else {
    if (items.length > 0 && BigInt(pricing.subtotalMinor) !== calculatedSubtotalBig) {
      issues.push('Saved subtotal does not match the sum of saved line items.')
    }
    const calcTotalBig =
      calculatedSubtotalBig +
      BigInt(pricing.taxMinor) -
      BigInt(pricing.discountMinor)
    if (calcTotalBig <= 0n || calcTotalBig > BigInt(MAX_SAFE_INTEGER_MINOR)) {
      issues.push('Final quotation total must be a positive safe LKR amount.')
    } else if (BigInt(pricing.totalPriceMinor) !== calcTotalBig) {
      issues.push('Final quotation total must equal subtotal + tax - discount.')
    }
  }

  return issues
}

export interface QuotationConfirmationEligibility {
  confirmable: boolean
  blockers: string[]
  reason: string | null
}

export function getQuotationConfirmationEligibility(params: {
  quotation: QuotationRecord | null | undefined
  linkedTender: Tender | null | undefined
  selectedDocument: QuotationBackendDocumentRecord | null | undefined
  selectedExtraction: QuotationExtractionAttempt | null | undefined
  acknowledged: boolean
  hasUnsavedEdits?: boolean
  activeRole?: UserRole | null
  activeOrganizationId?: string | null
  todayIsoDate?: string
}): QuotationConfirmationEligibility {
  const blockers: string[] = []

  const draftCheck = evaluateEditableIntegrationDraft(
    params.quotation,
    params.linkedTender,
    'confirm this quotation',
    {
      activeRole: params.activeRole,
      activeOrganizationId: params.activeOrganizationId,
    },
  )

  if (!draftCheck.eligible) {
    const msg = draftCheck.reason ?? 'Quotation is not in a confirmable draft state.'
    return {
      confirmable: false,
      blockers: [msg],
      reason: msg,
    }
  }

  if (params.hasUnsavedEdits) {
    blockers.push(
      'You have unsaved edits in the quotation form. Save draft changes (PATCH) before confirming.',
    )
  }

  if (!params.selectedDocument) {
    blockers.push('Select an uploaded PDF document for this quotation.')
  } else if (params.selectedDocument.quotationId !== params.quotation?.id) {
    blockers.push('Selected document does not belong to this quotation.')
  }

  if (!params.selectedExtraction) {
    blockers.push(
      'An AI extraction attempt with status "extracted" or "needs_review" is required.',
    )
  } else {
    if (
      params.selectedDocument &&
      params.selectedExtraction.documentId !== params.selectedDocument.id
    ) {
      blockers.push('Selected extraction does not match the selected PDF document.')
    }
    if (
      params.selectedExtraction.extractionStatus !== 'extracted' &&
      params.selectedExtraction.extractionStatus !== 'needs_review'
    ) {
      blockers.push(
        `Only "extracted" or "needs_review" extractions can be confirmed (current status: ${params.selectedExtraction.extractionStatus}).`,
      )
    }
    if (!params.selectedExtraction.result) {
      blockers.push('Selected extraction does not have a valid stored result.')
    }
  }

  if (params.quotation) {
    const completenessIssues = validateQuotationCompletenessForConfirmation(
      params.quotation,
      params.linkedTender,
      { todayIsoDate: params.todayIsoDate },
    )
    blockers.push(...completenessIssues)
  }

  if (!params.acknowledged) {
    blockers.push(
      'Confirm the supplier acknowledgement checkbox before confirming your quotation.',
    )
  }

  return {
    confirmable: blockers.length === 0,
    blockers,
    reason: blockers[0] ?? null,
  }
}
