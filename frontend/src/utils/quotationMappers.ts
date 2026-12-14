import type { UserRole } from '../types/common'
import type {
  IntegrationQuotationEditDraft,
  IntegrationQuotationEditItem,
  IntegrationQuotationSpecEntry,
  MappedBackendQuotationItem,
  QuotationBackendDocumentRecord,
  QuotationRecord,
  QuotationSubmissionStatus,
} from '../types/quotation'
import type {
  BackendQuotationSpecValue,
  BackendQuotationStatus,
  QuotationCreateRequestDto,
  QuotationDetailResponseDto,
  QuotationDocumentResponseDto,
  QuotationEditRequestDto,
  QuotationItemEditRequestDto,
  QuotationSummaryResponseDto,
} from '../types/quotationApi'
import type { Tender } from '../types/tender'
import {
  formatLkrFromMinorUnits,
  minorUnitsToRupees,
  nullableMinorUnitsToEditableRupeesString,
  nullableNonNegativeRupeesToMinorUnits,
} from './money'

const BACKEND_STATUS_MAP: Record<
  BackendQuotationStatus,
  QuotationSubmissionStatus
> = {
  draft: 'Draft',
  accepted: 'Accepted',
  cancelled: 'Cancelled',
}

export function mapBackendQuotationStatus(
  status: BackendQuotationStatus | string,
): QuotationSubmissionStatus {
  const normalized = status.trim().toLowerCase() as BackendQuotationStatus
  if (normalized in BACKEND_STATUS_MAP) {
    return BACKEND_STATUS_MAP[normalized]
  }
  throw new Error(`Unsupported backend quotation status "${status}".`)
}

export function mapCreateQuotationDraftRequest(
  tenderId: string,
): QuotationCreateRequestDto {
  const trimmed = tenderId.trim()
  if (!trimmed) {
    throw new Error('Tender UUID is required to create a quotation draft.')
  }
  return {
    tender_id: trimmed,
  }
}

export function formatNullableMinorLkr(
  minorUnits: number | null | undefined,
  fallbackText = 'Not provided',
): string {
  if (minorUnits === null || minorUnits === undefined) {
    return fallbackText
  }
  if (!Number.isSafeInteger(minorUnits) || minorUnits < 0) {
    return fallbackText
  }
  return formatLkrFromMinorUnits(minorUnits)
}

export function formatNullableDeliveryDays(
  days: number | null | undefined,
): string {
  if (days === null || days === undefined || !Number.isFinite(days)) {
    return 'Not specified'
  }
  return days === 1 ? '1 day' : `${days} days`
}

export function formatNullableIsoTimestamp(
  isoValue: string | null | undefined,
  fallbackText = 'Not submitted',
): string {
  if (!isoValue || !isoValue.trim()) {
    return fallbackText
  }
  const date = new Date(isoValue)
  if (Number.isNaN(date.getTime())) {
    return fallbackText
  }
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

export function formatNullableDateOnly(
  dateValue: string | null | undefined,
  fallbackText = 'Not set',
): string {
  if (!dateValue || !dateValue.trim()) {
    return fallbackText
  }
  const date = new Date(dateValue)
  if (Number.isNaN(date.getTime())) {
    return fallbackText
  }
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(date)
}

export function formatNullableText(
  value: string | null | undefined,
  fallbackText = 'Not provided',
): string {
  if (value === null || value === undefined || !value.trim()) {
    return fallbackText
  }
  return value.trim()
}

export function formatQuotationSummaryTotal(quotation: QuotationRecord): string {
  if (quotation.isIntegrationRecord && quotation.nullablePricing) {
    return formatNullableMinorLkr(
      quotation.nullablePricing.totalPriceMinor,
      'Not provided',
    )
  }
  return formatLkrFromMinorUnits(Math.round(quotation.pricing.totalAmount * 100))
}

export function isTenderEligibleForQuotationDraft(
  tender: Tender | null | undefined,
): { eligible: boolean; reason: string | null } {
  if (!tender) {
    return {
      eligible: false,
      reason:
        'An eligible published tender with a confirmed rule commitment is required before creating a quotation draft.',
    }
  }

  if (tender.status !== 'Open') {
    return {
      eligible: false,
      reason:
        'Live quotation draft creation requires a genuinely published tender. Tender publication and Cardano Preprod rule anchoring are not yet implemented.',
    }
  }

  const deadlineMs = Date.parse(tender.submissionDeadline)
  if (Number.isNaN(deadlineMs) || deadlineMs <= Date.now()) {
    return {
      eligible: false,
      reason: 'Submission deadline is not in the future.',
    }
  }

  if (!tender.ruleCommitment) {
    return {
      eligible: false,
      reason:
        'Quotation creation requires a backend rule commitment and confirmed Cardano Preprod anchor (>= 2 confirmations), which are pending publication integration.',
    }
  }

  return { eligible: true, reason: null }
}

function resolveNumericPricingFallback(minorUnits: number | null): number {
  if (minorUnits === null || !Number.isSafeInteger(minorUnits) || minorUnits < 0) {
    return 0
  }
  return minorUnitsToRupees(minorUnits)
}

export function mapQuotationSummaryDtoToRecord(
  dto: QuotationSummaryResponseDto,
  linkedTender?: Tender | null,
): QuotationRecord {
  const mappedStatus = mapBackendQuotationStatus(dto.status)
  const displayRef = dto.quotation_reference?.trim() || dto.id
  const supplierName = dto.supplier_name?.trim() || 'Supplier Organization'
  const totalProvided =
    dto.total_price_minor !== null && Number.isSafeInteger(dto.total_price_minor)

  return {
    id: dto.id,
    quotationReference: displayRef,
    tenderId: dto.tender_id,
    tenderReference: linkedTender?.reference ?? `Tender ${dto.tender_id.slice(0, 8)}`,
    tenderTitle: linkedTender?.title ?? 'Tender Details Unavailable',
    purchasingOrganization:
      linkedTender?.organizationName ?? 'Authorized Procuring Organization',
    supplierId: dto.supplier_organization_id,
    supplierOrganizationId: dto.supplier_organization_id,
    submissionReference: dto.submitted_at ? displayRef : 'Unsubmitted Draft',
    anonymousLabel: supplierName,
    createdAt: dto.created_at,
    updatedAt: dto.updated_at,
    rawUpdatedAt: dto.updated_at,
    submittedAt: dto.submitted_at ?? '',
    confirmedBy: dto.confirmed_by ?? null,
    tenderDeadline: linkedTender?.submissionDeadline ?? '',
    documentStatus:
      dto.status === 'draft' ? 'Draft Incomplete' : 'Pending Completeness Check',
    status: mappedStatus,
    backendStatus: dto.status,
    verificationStatus:
      dto.status === 'draft' ? 'Not Submitted' : 'Pending Midnight Proof',
    isSealedPreDeadline: false,
    isIntegrationRecord: true,
    isSummaryOnly: true,
    tenderTitleKnown: Boolean(linkedTender?.title),
    tenderDeadlineKnown: Boolean(linkedTender?.submissionDeadline),
    nullablePricing: {
      subtotalMinor: null,
      taxMinor: null,
      discountMinor: null,
      totalPriceMinor: dto.total_price_minor,
    },
    nullableDeliveryDays: null,
    nullablePaymentTerms: null,
    supplierInfo: {
      organizationName: supplierName,
      registrationNumber: '',
      contactPerson: '',
      contactEmail: '',
      contactPhone: '',
      businessAddress: '',
    },
    items: [],
    pricing: {
      subtotal: totalProvided ? resolveNumericPricingFallback(dto.total_price_minor) : 0,
      taxRatePercent: 0,
      taxAmount: 0,
      discountAmount: 0,
      totalAmount: totalProvided
        ? resolveNumericPricingFallback(dto.total_price_minor)
        : 0,
      currency: dto.currency,
    },
    deliveryTerms: {
      deliveryDays: 0,
      proposedDeliveryDate: '',
      deliveryMethod: 'Not specified',
      warrantyDetails: 'Not specified',
      paymentTerms: 'Not provided',
      validityDays: 0,
      additionalConditions: '',
    },
    documents: [],
    eligibilityDeclarations: {
      businessRegistrationNumber: '',
      yearsExperience: 0,
      certificationsDeclared: '',
      offeredWarrantyYears: 0,
      deliveryCapabilityDays: 0,
      financialEligibilityDeclaration: '',
      declarationStatus: 'Verification required',
      notes: '',
    },
    progress: {
      draftCreated: true,
      quotationSubmitted: Boolean(dto.submitted_at),
      deadlineReached: false,
      aiDocumentAnalysis: false,
      midnightVerification: false,
      tenderEvaluation: false,
      supplierSelection: dto.status === 'accepted',
      contractAward: false,
      paymentSettlement: false,
    },
  }
}

export function mapQuotationDetailDtoToRecord(
  dto: QuotationDetailResponseDto,
  linkedTender?: Tender | null,
): QuotationRecord {
  const base = mapQuotationSummaryDtoToRecord(dto, linkedTender)
  const sortedBackendItems: MappedBackendQuotationItem[] = [...dto.items]
    .sort((a, b) => a.position - b.position)
    .map((item) => ({
      id: item.id,
      tenderItemId: item.tender_item_id,
      position: item.position,
      description: item.description,
      quantity: item.quantity,
      unitPriceMinor: item.unit_price_minor,
      lineTotalMinor: item.line_total_minor,
      specifications: item.specifications ?? {},
      brand: item.brand,
      model: item.model,
      warrantyMonths: item.warranty_months,
    }))

  return {
    ...base,
    isSummaryOnly: false,
    schemaVersion: dto.schema_version,
    quotationDate: dto.quotation_date,
    validUntil: dto.valid_until,
    submissionSequence: dto.submission_sequence,
    nullablePricing: {
      subtotalMinor: dto.subtotal_minor,
      taxMinor: dto.tax_minor,
      discountMinor: dto.discount_minor,
      totalPriceMinor: dto.total_price_minor,
    },
    nullableDeliveryDays: dto.delivery_days,
    nullablePaymentTerms: dto.payment_terms,
    backendItems: sortedBackendItems,
    items: sortedBackendItems.map((item) => ({
      tenderItemId: item.tenderItemId ?? item.id,
      requestedItemName: item.description ?? `Line Item #${item.position}`,
      offeredProduct: item.description ?? `Line Item #${item.position}`,
      brand: item.brand ?? 'Not specified',
      model: item.model ?? '',
      description: item.description ?? '',
      quantity: item.quantity ?? 0,
      unit: 'unit',
      unitPrice: resolveNumericPricingFallback(item.unitPriceMinor),
      warrantyPeriod:
        item.warrantyMonths !== null
          ? `${item.warrantyMonths} months`
          : 'Not specified',
      technicalSpecifications: Object.entries(item.specifications)
        .map(([k, v]) => `${k}: ${String(v)}`)
        .join(', '),
      additionalNotes: '',
    })),
    pricing: {
      subtotal: resolveNumericPricingFallback(dto.subtotal_minor),
      taxRatePercent: 0,
      taxAmount: resolveNumericPricingFallback(dto.tax_minor),
      discountAmount: resolveNumericPricingFallback(dto.discount_minor),
      totalAmount: resolveNumericPricingFallback(dto.total_price_minor),
      currency: dto.currency,
    },
    deliveryTerms: {
      ...base.deliveryTerms,
      deliveryDays: dto.delivery_days ?? 0,
      paymentTerms: dto.payment_terms ?? 'Not provided',
    },
  }
}

export function createEmptyIntegrationEditItem(
  tenderItemId: string | null = null,
): IntegrationQuotationEditItem {
  return {
    existingServerItemId: null,
    tenderItemId,
    description: '',
    quantity: '',
    unitPriceRupees: '',
    lineTotalRupees: '',
    brand: '',
    model: '',
    warrantyMonths: '',
    specifications: [],
  }
}

function mapSpecsRecordToEntries(
  specs: Record<string, unknown>,
): IntegrationQuotationSpecEntry[] {
  return Object.entries(specs ?? {}).map(([key, value]) => ({
    key,
    value: typeof value === 'string' ? value : String(value),
  }))
}

function parseOptionalStrictInt(
  raw: string,
  fieldLabel: string,
): number | null {
  const trimmed = raw.trim()
  if (!trimmed) {
    return null
  }
  if (!/^-?\d+$/.test(trimmed)) {
    throw new Error(`${fieldLabel} must be an integer.`)
  }
  const num = Number(trimmed)
  if (!Number.isSafeInteger(num)) {
    throw new Error(`${fieldLabel} exceeds safe integer bounds.`)
  }
  return num
}

function mapEntriesToSpecsDto(
  entries: IntegrationQuotationSpecEntry[],
): Record<string, BackendQuotationSpecValue> {
  const result: Record<string, BackendQuotationSpecValue> = {}
  for (const entry of entries) {
    const key = entry.key.trim()
    if (!key) continue
    const rawVal = entry.value.trim()
    if (rawVal === 'true') {
      result[key] = true
    } else if (rawVal === 'false') {
      result[key] = false
    } else if (/^-?\d+$/.test(rawVal)) {
      const parsedInt = Number(rawVal)
      result[key] = Number.isSafeInteger(parsedInt) ? parsedInt : rawVal
    } else {
      result[key] = rawVal
    }
  }
  return result
}

function toNullableTrimmedString(value: string): string | null {
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : null
}

export function mapQuotationRecordToEditDraft(
  quotation: QuotationRecord,
): IntegrationQuotationEditDraft {
  const exactUpdatedAt = quotation.rawUpdatedAt ?? quotation.updatedAt
  const backendItems = quotation.backendItems ?? []

  return {
    expectedUpdatedAt: exactUpdatedAt,
    supplierName:
      quotation.supplierInfo.organizationName === 'Supplier Organization' &&
      !quotation.quotationDate &&
      !quotation.nullablePricing?.totalPriceMinor
        ? ''
        : quotation.supplierInfo.organizationName === 'Supplier Organization'
          ? ''
          : quotation.supplierInfo.organizationName,
    quotationReference:
      quotation.quotationReference === quotation.id
        ? ''
        : quotation.quotationReference,
    quotationDate: quotation.quotationDate ?? '',
    subtotalRupees: nullableMinorUnitsToEditableRupeesString(
      quotation.nullablePricing?.subtotalMinor,
    ),
    taxRupees: nullableMinorUnitsToEditableRupeesString(
      quotation.nullablePricing?.taxMinor,
    ),
    discountRupees: nullableMinorUnitsToEditableRupeesString(
      quotation.nullablePricing?.discountMinor,
    ),
    totalPriceRupees: nullableMinorUnitsToEditableRupeesString(
      quotation.nullablePricing?.totalPriceMinor,
    ),
    deliveryDays:
      quotation.nullableDeliveryDays !== null &&
      quotation.nullableDeliveryDays !== undefined
        ? String(quotation.nullableDeliveryDays)
        : '',
    validUntil: quotation.validUntil ?? '',
    paymentTerms: quotation.nullablePaymentTerms ?? '',
    persistedItemCount: backendItems.length,
    items: backendItems.map((item) => ({
      existingServerItemId: item.id,
      tenderItemId: item.tenderItemId,
      description: item.description ?? '',
      quantity:
        item.quantity !== null && item.quantity !== undefined
          ? String(item.quantity)
          : '',
      unitPriceRupees: nullableMinorUnitsToEditableRupeesString(
        item.unitPriceMinor,
      ),
      lineTotalRupees: nullableMinorUnitsToEditableRupeesString(
        item.lineTotalMinor,
      ),
      brand: item.brand ?? '',
      model: item.model ?? '',
      warrantyMonths:
        item.warrantyMonths !== null && item.warrantyMonths !== undefined
          ? String(item.warrantyMonths)
          : '',
      specifications: mapSpecsRecordToEntries(item.specifications),
    })),
  }
}

export function mapEditDraftToQuotationEditRequest(
  draft: IntegrationQuotationEditDraft,
): QuotationEditRequestDto {
  const expectedUpdatedAt = draft.expectedUpdatedAt
  if (!expectedUpdatedAt || !expectedUpdatedAt.trim()) {
    throw new Error(
      'Exact server updated_at revision token is required before saving.',
    )
  }

  if (draft.items.length < draft.persistedItemCount) {
    throw new Error(
      'Removing previously saved quotation items is not supported.',
    )
  }

  const mappedItems: QuotationItemEditRequestDto[] = draft.items.map((item) => ({
    tender_item_id: toNullableTrimmedString(item.tenderItemId ?? ''),
    description: toNullableTrimmedString(item.description),
    quantity: parseOptionalStrictInt(item.quantity, 'Quantity'),
    unit_price_minor: nullableNonNegativeRupeesToMinorUnits(
      item.unitPriceRupees,
      'Unit price',
    ),
    line_total_minor: nullableNonNegativeRupeesToMinorUnits(
      item.lineTotalRupees,
      'Line total',
    ),
    specifications: mapEntriesToSpecsDto(item.specifications),
    brand: toNullableTrimmedString(item.brand),
    model: toNullableTrimmedString(item.model),
    warranty_months: parseOptionalStrictInt(
      item.warrantyMonths,
      'Warranty months',
    ),
  }))

  return {
    expected_updated_at: expectedUpdatedAt,
    supplier_name: toNullableTrimmedString(draft.supplierName),
    quotation_reference: toNullableTrimmedString(draft.quotationReference),
    quotation_date: toNullableTrimmedString(draft.quotationDate),
    subtotal_minor: nullableNonNegativeRupeesToMinorUnits(
      draft.subtotalRupees,
      'Subtotal',
    ),
    tax_minor: nullableNonNegativeRupeesToMinorUnits(draft.taxRupees, 'Tax'),
    discount_minor: nullableNonNegativeRupeesToMinorUnits(
      draft.discountRupees,
      'Discount',
    ),
    total_price_minor: nullableNonNegativeRupeesToMinorUnits(
      draft.totalPriceRupees,
      'Total price',
    ),
    delivery_days: parseOptionalStrictInt(draft.deliveryDays, 'Delivery days'),
    valid_until: toNullableTrimmedString(draft.validUntil),
    payment_terms: toNullableTrimmedString(draft.paymentTerms),
    items: mappedItems,
  }
}

export function evaluateEditableIntegrationDraft(
  quotation: QuotationRecord | null | undefined,
  linkedTender: Tender | null | undefined,
  actionLabel: string,
  options: {
    activeRole?: UserRole | null
    activeOrganizationId?: string | null
  } = {},
): { eligible: boolean; reason: string | null } {
  if (options.activeRole !== 'supplier' || !options.activeOrganizationId) {
    return {
      eligible: false,
      reason: `Only authenticated accounts with an active supplier organization membership can ${actionLabel}.`,
    }
  }

  if (!quotation || !quotation.isIntegrationRecord) {
    return {
      eligible: false,
      reason: 'Quotation record is unavailable.',
    }
  }

  if (
    quotation.supplierOrganizationId &&
    quotation.supplierOrganizationId !== options.activeOrganizationId
  ) {
    return {
      eligible: false,
      reason: 'This quotation belongs to a different supplier organization.',
    }
  }

  if (
    quotation.backendStatus !== 'draft' ||
    quotation.status !== 'Draft' ||
    Boolean(quotation.confirmedBy) ||
    Boolean(quotation.submittedAt) ||
    (quotation.submissionSequence !== null &&
      quotation.submissionSequence !== undefined)
  ) {
    return {
      eligible: false,
      reason: `Confirmed, committed, or submitted quotations cannot ${actionLabel}.`,
    }
  }

  if (!quotation.rawUpdatedAt) {
    return {
      eligible: false,
      reason:
        'Exact server revision timestamp (updated_at) is missing. Reload quotation details first.',
    }
  }

  if (!linkedTender) {
    return {
      eligible: false,
      reason:
        'Associated tender details are unavailable or the tender is not currently open and anchored.',
    }
  }

  const tenderEligibility = isTenderEligibleForQuotationDraft(linkedTender)
  if (!tenderEligibility.eligible) {
    return {
      eligible: false,
      reason:
        tenderEligibility.reason ??
        `Only drafts linked to an open, anchored tender with a future deadline can ${actionLabel}.`,
    }
  }

  return { eligible: true, reason: null }
}

export function getIntegrationQuotationEditEligibility(
  quotation: QuotationRecord | null | undefined,
  linkedTender: Tender | null | undefined,
  options: {
    activeRole?: UserRole | null
    activeOrganizationId?: string | null
  } = {},
): { editable: boolean; reason: string | null } {
  const result = evaluateEditableIntegrationDraft(
    quotation,
    linkedTender,
    'edit quotation drafts',
    options,
  )
  return { editable: result.eligible, reason: result.reason }
}

export function getIntegrationQuotationDocumentUploadEligibility(
  quotation: QuotationRecord | null | undefined,
  linkedTender: Tender | null | undefined,
  existingDocumentCount: number,
  options: {
    activeRole?: UserRole | null
    activeOrganizationId?: string | null
  } = {},
): { uploadable: boolean; reason: string | null } {
  const draftCheck = evaluateEditableIntegrationDraft(
    quotation,
    linkedTender,
    'upload PDF documents',
    options,
  )
  if (!draftCheck.eligible) {
    return { uploadable: false, reason: draftCheck.reason }
  }
  if (existingDocumentCount >= 5) {
    return {
      uploadable: false,
      reason: 'Maximum five PDF documents per quotation reached.',
    }
  }
  return { uploadable: true, reason: null }
}

export function mapQuotationDocumentDtoToRecord(
  dto: QuotationDocumentResponseDto,
): QuotationBackendDocumentRecord {
  return {
    id: dto.id,
    quotationId: dto.quotation_id,
    originalFilename: dto.original_filename,
    contentType: dto.content_type,
    fileSizeBytes: dto.file_size_bytes,
    documentHash: dto.document_hash,
    createdAt: dto.created_at,
  }
}
