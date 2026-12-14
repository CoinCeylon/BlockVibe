import type { UserRole } from '../types/common'
import type { ProcurementCategory, TenderStatus } from '../types/procurement'
import { PROCUREMENT_CATEGORIES } from '../types/procurement'
import type {
  Tender,
  TenderFormValues,
  TenderItem,
  TenderPublicationStatus,
} from '../types/tender'
import type {
  BackendTenderSpecValue,
  PublicationStatusResponseDto,
  TenderCancelRequestDto,
  TenderCreateRequestDto,
  TenderCriterionRequestDto,
  TenderDetailResponseDto,
  TenderItemRequestDto,
  TenderPublishRequestDto,
  TenderSummaryResponseDto,
  TenderUpdateRequestDto,
} from '../types/tenderApi'
import {
  minorUnitsToEditableRupeesString,
  minorUnitsToRupees,
  rupeesToMinorUnits,
} from './money'

const BACKEND_STATUS_MAP: Record<string, TenderStatus> = {
  draft: 'Draft',
  published: 'Open',
  open: 'Open',
  closed: 'Closed',
  under_evaluation: 'Under Evaluation',
  awarded: 'Awarded',
  completed: 'Completed',
  cancelled: 'Cancelled',
}

export function mapBackendTenderStatus(rawStatus: string): TenderStatus {
  const normalized = rawStatus.trim().toLowerCase()
  return BACKEND_STATUS_MAP[normalized] ?? 'Draft'
}

export function mapBackendCategory(rawCategory: string): ProcurementCategory {
  const trimmed = rawCategory.trim()
  if (PROCUREMENT_CATEGORIES.includes(trimmed as ProcurementCategory)) {
    return trimmed as ProcurementCategory
  }
  return 'Other'
}

export function yearsToWarrantyMonths(years: number): number {
  if (!Number.isFinite(years) || years < 0) return 0
  return Math.min(120, Math.max(0, Math.round(years * 12)))
}

export function parseItemWarrantyMonths(
  item: Pick<TenderItem, 'minimumWarranty' | 'minWarrantyMonths'>,
  fallbackYears = 0,
): number {
  if (
    typeof item.minWarrantyMonths === 'number' &&
    Number.isInteger(item.minWarrantyMonths) &&
    item.minWarrantyMonths >= 0 &&
    item.minWarrantyMonths <= 120
  ) {
    return item.minWarrantyMonths
  }

  const text = item.minimumWarranty.trim().toLowerCase()
  if (text) {
    const monthMatch = /(\d+)\s*(?:month|months|mo)\b/.exec(text)
    if (monthMatch) {
      return Math.min(120, Math.max(0, Number.parseInt(monthMatch[1], 10)))
    }
    const yearMatch = /(\d+)\s*(?:year|years|yr|yrs)\b/.exec(text)
    if (yearMatch) {
      return Math.min(120, Math.max(0, Number.parseInt(yearMatch[1], 10) * 12))
    }
    const bareNumber = /^(\d+)$/.exec(text)
    if (bareNumber) {
      return Math.min(120, Math.max(0, Number.parseInt(bareNumber[1], 10)))
    }
  }

  return yearsToWarrantyMonths(fallbackYears)
}

export function formatWarrantyMonthsLabel(months: number): string {
  if (!Number.isFinite(months) || months <= 0) {
    return '0 months'
  }
  return months === 1 ? '1 month' : `${months} months`
}

export function toTimezoneAwareIsoUtc(deadlineInput: string): string {
  const trimmed = deadlineInput.trim()
  if (!trimmed) {
    throw new Error('Submission deadline is required.')
  }
  const parsed = new Date(trimmed)
  if (Number.isNaN(parsed.getTime())) {
    throw new Error('Submission deadline is not a valid date/time.')
  }
  if (parsed.getTime() <= Date.now()) {
    throw new Error('Submission deadline must be in the future.')
  }
  return parsed.toISOString()
}

export function toDateTimeLocalInputValue(isoTimestamp: string): string {
  const date = new Date(isoTimestamp)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export function formatRequiredSpecificationsSummary(
  specs: Record<string, BackendTenderSpecValue>,
): string {
  const entries = Object.entries(specs)
  if (entries.length === 0) return ''
  if (entries.length === 1 && entries[0][0] === 'specification_summary') {
    return String(entries[0][1])
  }
  return entries
    .map(([key, value]) => `${key}: ${String(value)}`)
    .join('\n')
}

export function mapTenderItemToRequest(
  item: TenderItem,
  fallbackWarrantyYears = 0,
): TenderItemRequestDto {
  const trimmedName = item.name.trim()
  const trimmedDesc = item.description.trim()
  const trimmedUnit = item.unit.trim() || 'unit'
  const specs: Record<string, BackendTenderSpecValue> = {}

  if (
    item.requiredSpecificationsMap &&
    Object.keys(item.requiredSpecificationsMap).length > 0 &&
    item.technicalSpecifications.trim() ===
      formatRequiredSpecificationsSummary(item.requiredSpecificationsMap)
  ) {
    for (const [k, v] of Object.entries(item.requiredSpecificationsMap)) {
      if (
        typeof v === 'string' ||
        typeof v === 'number' ||
        typeof v === 'boolean'
      ) {
        specs[k] = v
      }
    }
  } else if (item.technicalSpecifications.trim()) {
    specs.specification_summary = item.technicalSpecifications.trim()
  }

  if (item.additionalRequirements.trim()) {
    specs.additional_requirements = item.additionalRequirements.trim()
  }

  return {
    product_name: trimmedName,
    description: trimmedDesc.length > 0 ? trimmedDesc : null,
    quantity: Math.trunc(item.quantity),
    unit: trimmedUnit.slice(0, 30),
    required_specifications: specs,
    min_warranty_months: parseItemWarrantyMonths(item, fallbackWarrantyYears),
  }
}

export function buildCriteriaFromFormValues(
  values: TenderFormValues,
  existingCriteria?: Tender['criteriaRecords'],
): TenderCriterionRequestDto[] {
  if (existingCriteria && existingCriteria.length > 0) {
    return existingCriteria.map((c) => ({
      criterion_type:
        c.criterionType === 'supplier_registration'
          ? 'supplier_registration'
          : 'supplier_credential',
      name: c.name.trim(),
      description: c.description?.trim() ? c.description.trim() : null,
      parameters: { ...c.parameters },
    }))
  }

  const criteria: TenderCriterionRequestDto[] = []

  if (values.eligibilityRequirements.verifiedBusinessRegistration) {
    criteria.push({
      criterion_type: 'supplier_registration',
      name: 'Business Registration',
      description: null,
      parameters: {
        credential_type: 'business_registration',
        require_verified: true,
      },
    })
  }

  for (const cert of values.eligibilityRequirements.requiredCertifications) {
    const trimmedCert = cert.trim()
    if (trimmedCert.length < 2) continue
    if (
      values.eligibilityRequirements.verifiedBusinessRegistration &&
      trimmedCert.toLowerCase() === 'business registration certificate'
    ) {
      continue
    }
    criteria.push({
      criterion_type: 'supplier_credential',
      name: trimmedCert.slice(0, 200),
      description: null,
      parameters: {
        require_verified: true,
      },
    })
  }

  return criteria.slice(0, 50)
}

export function mapFormValuesToCreateRequest(
  values: TenderFormValues,
): TenderCreateRequestDto {
  const budgetMinor = rupeesToMinorUnits(values.maxBudget)
  const submissionDeadline = toTimezoneAwareIsoUtc(values.submissionDeadline)
  const rawMaxDeliveryDays = values.eligibilityRequirements.maxDeliveryDays
  const maxDeliveryDays =
    typeof rawMaxDeliveryDays === 'number' &&
    Number.isInteger(rawMaxDeliveryDays) &&
    rawMaxDeliveryDays >= 1
      ? Math.min(3650, rawMaxDeliveryDays)
      : null

  return {
    title: values.title.trim(),
    description: values.description.trim(),
    category: (values.category || 'Other').trim(),
    budget_minor: budgetMinor,
    currency: 'LKR',
    submission_deadline: submissionDeadline,
    max_delivery_days: maxDeliveryDays,
    evaluation_method: 'lowest_price_eligible',
    items: values.items.map((item) =>
      mapTenderItemToRequest(
        item,
        values.eligibilityRequirements.minimumWarrantyYears,
      ),
    ),
    criteria: buildCriteriaFromFormValues(values),
  }
}

export function mapFormValuesToUpdateRequest(
  values: TenderFormValues,
  baseline: Tender,
): TenderUpdateRequestDto {
  const expectedRuleVersion = baseline.ruleVersion
  if (!expectedRuleVersion || !Number.isInteger(expectedRuleVersion)) {
    throw new Error('Latest tender revision (rule_version) is required before updating.')
  }

  const payload: TenderUpdateRequestDto = {
    expected_rule_version: expectedRuleVersion,
  }

  const trimmedTitle = values.title.trim()
  if (trimmedTitle !== baseline.title) {
    payload.title = trimmedTitle
  }

  const trimmedDescription = values.description.trim()
  if (trimmedDescription !== baseline.description) {
    payload.description = trimmedDescription
  }

  const nextCategory = (values.category || 'Other').trim()
  if (nextCategory !== baseline.category) {
    payload.category = nextCategory
  }

  const nextBudgetMinor = rupeesToMinorUnits(values.maxBudget)
  const baselineBudgetMinor =
    baseline.budgetMinor ?? rupeesToMinorUnits(baseline.maxBudget)
  if (nextBudgetMinor !== baselineBudgetMinor) {
    payload.budget_minor = nextBudgetMinor
  }

  const nextDeadlineIso = toTimezoneAwareIsoUtc(values.submissionDeadline)
  const baselineDeadlineMs = Date.parse(baseline.submissionDeadline)
  if (
    Number.isNaN(baselineDeadlineMs) ||
    Math.abs(Date.parse(nextDeadlineIso) - baselineDeadlineMs) >= 1000
  ) {
    payload.submission_deadline = nextDeadlineIso
  }

  const nextMaxDeliveryDays =
    typeof values.eligibilityRequirements.maxDeliveryDays === 'number' &&
    Number.isInteger(values.eligibilityRequirements.maxDeliveryDays) &&
    values.eligibilityRequirements.maxDeliveryDays >= 1
      ? values.eligibilityRequirements.maxDeliveryDays
      : null
  const baselineDeliveryDays =
    baseline.eligibilityRequirements.maxDeliveryDays > 0
      ? baseline.eligibilityRequirements.maxDeliveryDays
      : null
  if (nextMaxDeliveryDays !== baselineDeliveryDays) {
    payload.max_delivery_days = nextMaxDeliveryDays
  }

  const nextItems = values.items.map((item) =>
    mapTenderItemToRequest(
      item,
      values.eligibilityRequirements.minimumWarrantyYears,
    ),
  )
  const prevItems = baseline.items.map((item) =>
    mapTenderItemToRequest(
      item,
      baseline.eligibilityRequirements.minimumWarrantyYears,
    ),
  )
  if (JSON.stringify(nextItems) !== JSON.stringify(prevItems)) {
    payload.items = nextItems
  }

  const suppliedKeys = Object.keys(payload).filter(
    (k) => k !== 'expected_rule_version',
  )
  if (suppliedKeys.length === 0) {
    throw new Error('No editable tender fields were modified.')
  }

  return payload
}

export function mapCancelTenderRequest(
  expectedRuleVersion: number,
  reason: string,
): TenderCancelRequestDto {
  const trimmedReason = reason.trim()
  if (trimmedReason.length < 3) {
    throw new Error('Cancellation reason must be at least 3 characters.')
  }
  return {
    expected_rule_version: expectedRuleVersion,
    reason: trimmedReason.slice(0, 500),
  }
}

export function mapTenderSummaryDtoToTender(
  dto: TenderSummaryResponseDto,
  organizationNameFallback?: string,
): Tender {
  const status = mapBackendTenderStatus(dto.status)
  const isPublished = status !== 'Draft' && status !== 'Cancelled'

  return {
    id: dto.id,
    reference: dto.reference,
    buyerOrganizationId: dto.buyer_organization_id,
    title: dto.title,
    category: mapBackendCategory(dto.category),
    organizationName:
      organizationNameFallback || `Org ${dto.buyer_organization_id.slice(0, 8)}`,
    department: 'Organization Verified Scope',
    description: '',
    contactPerson: 'Authorized Procurement Representative',
    contactEmail: '',
    items: [],
    maxBudget: minorUnitsToRupees(dto.budget_minor),
    budgetMinor: dto.budget_minor,
    currency: 'LKR',
    submissionDeadline: dto.submission_deadline,
    expectedDeliveryDate: '',
    deliveryLocation: 'Not specified in summary endpoint',
    paymentTerms: 'Pending contract/escrow integration',
    commercialConditions: '',
    eligibilityRequirements: {
      verifiedBusinessRegistration: false,
      minimumYearsExperience: 0,
      minimumWarrantyYears: 0,
      maxDeliveryDays: 0,
      requiredCertifications: [],
      supportingDocuments: [],
      financialEligibilityNote: '',
    },
    evaluationCriteria: {
      primaryMethod: 'Lowest Qualified Price',
      requireMandatoryEligibility: true,
      requireTechnicalCompliance: true,
      rulesLockedInDemo: isPublished,
      futureWeightedScoringPreview: {
        technicalWeight: 0,
        priceWeight: 100,
        deliveryWeight: 0,
      },
    },
    status,
    rawBackendStatus: dto.status,
    isSummaryOnly: true,
    createdAt: dto.created_at,
    updatedAt: dto.published_at ?? dto.created_at,
    publishedAt: dto.published_at ?? undefined,
    quotationCount: null,
    progress: {
      draftCreated: true,
      tenderPublished: isPublished,
      quotationsReceived: false,
      submissionClosed: ['Closed', 'Under Evaluation', 'Awarded', 'Completed'].includes(status),
      evaluationCompleted: ['Awarded', 'Completed'].includes(status),
      supplierAwarded: ['Awarded', 'Completed'].includes(status),
      paymentSecured: status === 'Completed',
      deliveryCompleted: status === 'Completed',
    },
  }
}

export function mapTenderDetailDtoToTender(
  dto: TenderDetailResponseDto,
  organizationNameFallback?: string,
): Tender {
  const base = mapTenderSummaryDtoToTender(dto, organizationNameFallback)

  const sortedItems = [...dto.items].sort((a, b) => a.position - b.position)
  const items: TenderItem[] = sortedItems.map((item) => ({
    id: item.id,
    position: item.position,
    name: item.product_name,
    description: item.description ?? '',
    quantity: item.quantity,
    unit: item.unit,
    technicalSpecifications: formatRequiredSpecificationsSummary(
      item.required_specifications ?? {},
    ),
    requiredSpecificationsMap: { ...(item.required_specifications ?? {}) },
    minimumWarranty: formatWarrantyMonthsLabel(item.min_warranty_months),
    minWarrantyMonths: item.min_warranty_months,
    additionalRequirements:
      typeof item.required_specifications?.additional_requirements === 'string'
        ? item.required_specifications.additional_requirements
        : '',
  }))

  const sortedCriteria = [...dto.criteria].sort((a, b) => a.position - b.position)
  const hasVerifiedReg = sortedCriteria.some(
    (c) => c.criterion_type === 'supplier_registration',
  )
  const certNames = sortedCriteria.map((c) => c.name)
  const maxWarrantyMonths = items.reduce(
    (max, item) => Math.max(max, item.minWarrantyMonths ?? 0),
    0,
  )

  return {
    ...base,
    isSummaryOnly: false,
    description: dto.description,
    items,
    ruleVersion: dto.rule_version,
    ruleCommitment: dto.rule_commitment,
    frozenBidSet: dto.frozen_bid_set,
    evaluationMethodCode: dto.evaluation_method,
    criteriaRecords: sortedCriteria.map((c) => ({
      id: c.id,
      position: c.position,
      criterionType: c.criterion_type,
      name: c.name,
      description: c.description,
      parameters: { ...c.parameters },
    })),
    eligibilityRequirements: {
      verifiedBusinessRegistration: hasVerifiedReg,
      minimumYearsExperience: 0,
      minimumWarrantyYears: Math.round(maxWarrantyMonths / 12),
      maxDeliveryDays: dto.max_delivery_days ?? 0,
      requiredCertifications: certNames,
      supportingDocuments: [],
      financialEligibilityNote: '',
    },
  }
}

export function formatEditableBudgetFromTender(tender: Tender): string {
  if (typeof tender.budgetMinor === 'number') {
    return minorUnitsToEditableRupeesString(tender.budgetMinor)
  }
  return String(tender.maxBudget)
}

export function isValidCardanoTxHash(
  txId: string | null | undefined,
): boolean {
  if (typeof txId !== 'string') return false
  return /^[0-9a-f]{64}$/i.test(txId.trim())
}

export function isSafeHttpUrl(url: string | null | undefined): boolean {
  if (typeof url !== 'string' || !url.trim()) return false
  return /^https?:\/\/\S+$/i.test(url.trim())
}

export function mapPublicationStatusDtoToDomain(
  dto: PublicationStatusResponseDto,
): TenderPublicationStatus {
  return {
    tenderId: dto.tender_id,
    tenderStatus: dto.tender_status,
    ruleVersion: dto.rule_version,
    publicationState: dto.publication_state,
    ruleCommitment: dto.rule_commitment,
    operationId: dto.operation_id,
    operationState: dto.operation_state,
    anchorStatus: dto.anchor_status,
    cardanoTxId: dto.cardano_tx_id,
    confirmations:
      typeof dto.confirmations === 'number' &&
      Number.isFinite(dto.confirmations) &&
      dto.confirmations >= 0
        ? dto.confirmations
        : 0,
    network: dto.network,
    explorerUrl: dto.explorer_url,
    submissionDeadline: dto.submission_deadline,
    publishedAt: dto.published_at,
    deadlinePassed: Boolean(dto.deadline_passed),
  }
}

export const PUBLISH_REQUEST_TIMEOUT_MS = 120_000

export function mapPublishTenderRequest(
  expectedRuleVersion: number,
): TenderPublishRequestDto {
  if (
    typeof expectedRuleVersion !== 'number' ||
    !Number.isInteger(expectedRuleVersion) ||
    expectedRuleVersion < 1 ||
    expectedRuleVersion > 2147483647
  ) {
    throw new Error(
      'Latest backend tender revision (rule_version) is required before publishing.',
    )
  }

  return {
    expected_rule_version: expectedRuleVersion,
  }
}

export interface TenderPublishEligibility {
  canPublish: boolean
  isResumableState: boolean
  reason: string | null
}

const RESUMABLE_OR_INITIAL_PUBLICATION_STATES = new Set([
  'NOT_STARTED',
  'PENDING',
  'RECONCILIATION_REQUIRED',
  'CONFIRMED_AWAITING_PUBLICATION',
])

export function getTenderPublishEligibility(params: {
  tender: Tender | null | undefined
  publicationStatus: TenderPublicationStatus | null | undefined
  isLoadingStatus?: boolean
  activeRole?: UserRole | null
  activeOrganizationId?: string | null
}): TenderPublishEligibility {
  if (params.activeRole !== 'buyer' || !params.activeOrganizationId) {
    return {
      canPublish: false,
      isResumableState: false,
      reason: 'Only authorized buyer organizations may publish tenders.',
    }
  }

  if (!params.tender) {
    return {
      canPublish: false,
      isResumableState: false,
      reason: 'Tender record is unavailable.',
    }
  }

  if (params.isLoadingStatus) {
    return {
      canPublish: false,
      isResumableState: false,
      reason: 'Loading latest publication state from backend...',
    }
  }

  if (!params.publicationStatus) {
    return {
      canPublish: false,
      isResumableState: false,
      reason:
        'Refresh latest publication status before initiating tender publication.',
    }
  }

  const pub = params.publicationStatus
  if (pub.publicationState === 'PUBLISHED') {
    return {
      canPublish: false,
      isResumableState: false,
      reason: 'Tender is already published.',
    }
  }

  if (pub.deadlinePassed) {
    return {
      canPublish: false,
      isResumableState: false,
      reason: 'Submission deadline has passed; draft can no longer be published.',
    }
  }

  if (!RESUMABLE_OR_INITIAL_PUBLICATION_STATES.has(pub.publicationState)) {
    return {
      canPublish: false,
      isResumableState: false,
      reason: `Publication state "${pub.publicationState}" cannot be published and requires review.`,
    }
  }

  return {
    canPublish: true,
    isResumableState: pub.publicationState !== 'NOT_STARTED',
    reason: null,
  }
}
