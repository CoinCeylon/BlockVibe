import { isAppApiError } from '../services/api/apiErrors'
import type { UserRole } from '../types/common'
import type {
  BackendEvaluationResultRow,
  BackendEvaluationStateSummary,
  BackendEvaluationStatus,
  ComplianceCheckOutcome,
  DisqualificationReasonItem,
  SupplierEvaluationRow,
  TenderEvaluationResult,
} from '../types/evaluation'
import type {
  TenderDisqualificationReasonDto,
  TenderEvaluateRequestDto,
  TenderEvaluationItemResultDto,
  TenderEvaluationResponseDto,
} from '../types/evaluationApi'
import type { Tender } from '../types/tender'
import { minorUnitsToRupees } from './money'
import { formatLkr } from './tenderFormatters'

export const EVALUATION_REQUEST_TIMEOUT_MS = 120_000

const KNOWN_EVALUATION_STATUSES = new Set<BackendEvaluationStatus>([
  'NOT_STARTED',
  'PENDING',
  'COMPLETED',
  'NO_ELIGIBLE_BID',
  'NO_BIDS',
  'FAILED',
])

export function mapEvaluateTenderRequest(
  expectedFrozenBidSet: string | null | undefined,
): TenderEvaluateRequestDto {
  const trimmed =
    typeof expectedFrozenBidSet === 'string' ? expectedFrozenBidSet.trim() : ''
  if (!/^[0-9a-f]{64}$/.test(trimmed)) {
    throw new Error(
      'Frozen bid-set commitment must contain exactly 64 lowercase hexadecimal characters.',
    )
  }

  return {
    expected_frozen_bid_set: trimmed,
  }
}

export function normalizeBackendEvaluationStatus(
  rawStatus: string | null | undefined,
): BackendEvaluationStatus {
  const normalized =
    typeof rawStatus === 'string' ? rawStatus.trim().toUpperCase() : ''
  if (KNOWN_EVALUATION_STATUSES.has(normalized as BackendEvaluationStatus)) {
    return normalized as BackendEvaluationStatus
  }
  return 'FAILED'
}

export function formatDisqualificationReason(
  reason: TenderDisqualificationReasonDto | DisqualificationReasonItem,
): string {
  const code = typeof reason.code === 'string' ? reason.code.trim() : ''
  const ref =
    typeof reason.reference === 'string' && reason.reference.trim().length > 0
      ? reason.reference.trim()
      : null

  if (!code && ref) return `Disqualified (${ref})`
  if (!code) return 'Disqualified by backend evaluation policy'
  return ref ? `${code} (${ref})` : code
}

function hasValidPositiveSequence(
  value: number | null | undefined,
): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1
}

function normalizePriceMinor(value: number | null | undefined): number {
  if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0) {
    return value
  }
  return 0
}

export function sortBackendEvaluationResults(
  rawResults: TenderEvaluationItemResultDto[] | null | undefined,
): BackendEvaluationResultRow[] {
  if (!Array.isArray(rawResults)) {
    return []
  }

  const mapped: BackendEvaluationResultRow[] = rawResults.map((item) => {
    const isEligible = Boolean(item.is_eligible)
    const validRank =
      isEligible &&
      typeof item.rank === 'number' &&
      Number.isInteger(item.rank) &&
      item.rank >= 1
        ? item.rank
        : null

    const reasons: DisqualificationReasonItem[] = Array.isArray(
      item.disqualification_reasons,
    )
      ? item.disqualification_reasons.map((r) => ({
          code: r.code,
          reference: r.reference ?? null,
        }))
      : []

    return {
      quotationId: item.quotation_id,
      supplierOrganizationId: item.supplier_organization_id,
      totalPriceMinor: normalizePriceMinor(item.total_price_minor),
      submissionSequence: hasValidPositiveSequence(item.submission_sequence)
        ? item.submission_sequence
        : null,
      isEligible,
      rank: validRank,
      disqualificationReasons: reasons,
    }
  })

  return [...mapped].sort((a, b) => {
    if (a.isEligible !== b.isEligible) {
      return a.isEligible ? -1 : 1
    }

    if (a.isEligible && b.isEligible) {
      if (a.rank !== null && b.rank !== null && a.rank !== b.rank) {
        return a.rank - b.rank
      }
      if (a.rank !== null && b.rank === null) return -1
      if (a.rank === null && b.rank !== null) return 1
    }

    if (a.totalPriceMinor !== b.totalPriceMinor) {
      return a.totalPriceMinor - b.totalPriceMinor
    }

    if (
      a.submissionSequence !== null &&
      b.submissionSequence !== null &&
      a.submissionSequence !== b.submissionSequence
    ) {
      return a.submissionSequence - b.submissionSequence
    }

    return a.quotationId.localeCompare(b.quotationId)
  })
}

export interface MapEvaluationSummaryOptions {
  isSimulated?: boolean
  isEndpointEnabled?: boolean
  activeRole?: UserRole | null
  expectedFrozenBidSet?: string | null
  isLoadingStatus?: boolean
}

export function mapEvaluationDtoToSummary(
  dto: TenderEvaluationResponseDto,
  options: MapEvaluationSummaryOptions = {},
): BackendEvaluationStateSummary {
  const status = normalizeBackendEvaluationStatus(dto.status)
  const results = sortBackendEvaluationResults(dto.results)
  const winnerQuotationId = dto.winner_quotation_id ?? null
  const winnerSupplierOrganizationId =
    dto.winner_supplier_organization_id ?? null
  const frozenBidSet = dto.frozen_bid_set ?? null

  const hasEligibleWinner =
    status === 'COMPLETED' &&
    Boolean(winnerQuotationId) &&
    Boolean(winnerSupplierOrganizationId) &&
    results.some(
      (r) => r.quotationId === winnerQuotationId && r.isEligible,
    )

  // Use only the authoritative backend commitment for a new evaluation.
  const hasValidFrozenSet = /^[0-9a-f]{64}$/.test(frozenBidSet ?? '')
  const expectedFrozenSet = options.expectedFrozenBidSet?.trim() || null
  const hasCommitmentMismatch =
    expectedFrozenSet !== null && expectedFrozenSet !== frozenBidSet

  const isEndpointEnabled = options.isEndpointEnabled ?? true
  const isBuyerAuthorized =
    options.activeRole === undefined || options.activeRole === 'buyer'

  let evaluationBlockReason: string | null = null
  if (!isEndpointEnabled) {
    evaluationBlockReason =
      'Confirmed tender evaluation endpoints (POST /tenders/{id}/evaluate, GET /tenders/{id}/evaluation) are disabled by default (VITE_ENABLE_TENDER_EVALUATION=false) until coordinated integration approval.'
  } else if (!isBuyerAuthorized) {
    evaluationBlockReason =
      'Only authorized owning buyer accounts can run tender evaluation.'
  } else if (options.isLoadingStatus) {
    evaluationBlockReason = 'Loading latest evaluation status...'
  } else if (status === 'NO_BIDS') {
    evaluationBlockReason =
      'Tender closed with NO_BIDS. Evaluation cannot select a winner and award is disabled.'
  } else if (!hasValidFrozenSet) {
    evaluationBlockReason =
      'Tender closure must produce a valid backend frozen_bid_set commitment before evaluation can run.'
  } else if (hasCommitmentMismatch) {
    evaluationBlockReason =
      'Frozen bid-set commitment mismatch. Refresh tender closure and evaluation status before proceeding.'
  } else if (status === 'PENDING') {
    evaluationBlockReason =
      'Backend evaluation is currently PENDING. Refresh status rather than submitting duplicate requests.'
  } else if (status === 'COMPLETED') {
    evaluationBlockReason = hasEligibleWinner
      ? 'Evaluation already COMPLETED. Backend rankings are immutable and cannot be manually overwritten.'
      : 'Evaluation COMPLETED with no eligible winner.'
  } else if (status === 'NO_ELIGIBLE_BID') {
    evaluationBlockReason =
      'Evaluation finished with NO_ELIGIBLE_BID. No winner exists and award is disabled.'
  } else if (status === 'FAILED') {
    evaluationBlockReason =
      'Evaluation failed and requires backend review. Refresh status; do not repeat the evaluation POST.'
  }

  const canEvaluate =
    isEndpointEnabled &&
    isBuyerAuthorized &&
    !options.isLoadingStatus &&
    hasValidFrozenSet &&
    !hasCommitmentMismatch &&
    status === 'NOT_STARTED'

  return {
    evaluationId: dto.evaluation_id ?? null,
    tenderId: dto.tender_id,
    status,
    ruleCommitment: dto.rule_commitment ?? null,
    frozenBidSet,
    evaluationMethod: dto.evaluation_method || 'lowest_price_eligible',
    algorithmVersion: dto.algorithm_version || 'draft-1',
    winnerQuotationId: hasEligibleWinner ? winnerQuotationId : null,
    winnerSupplierOrganizationId: hasEligibleWinner
      ? winnerSupplierOrganizationId
      : null,
    evaluatedAt: dto.evaluated_at ?? null,
    results,
    hasEligibleWinner,
    canEvaluate,
    canAward: false,
    evaluationBlockReason,
    midnightVerificationStatus: 'Not Verified (Pending Midnight)',
    isSimulated: Boolean(options.isSimulated),
  }
}

export function mapBackendEvaluationToTenderResult(
  summary: BackendEvaluationStateSummary,
  tender: Tender | null | undefined,
  reviewerIdentity = 'Backend Evaluation Service',
): TenderEvaluationResult {
  const eligibleRows = summary.results.filter((r) => r.isEligible)
  const topEligible = eligibleRows[0]
  const secondEligible = eligibleRows[1]
  const tieBreakAppliedForTop =
    Boolean(
      topEligible &&
        secondEligible &&
        topEligible.totalPriceMinor === secondEligible.totalPriceMinor &&
        topEligible.submissionSequence !== null &&
        secondEligible.submissionSequence !== null &&
        topEligible.submissionSequence < secondEligible.submissionSequence,
    )

  const rows: SupplierEvaluationRow[] = summary.results.map((item) => {
    const quotedAmountLkr = minorUnitsToRupees(item.totalPriceMinor)
    const formattedReasons =
      item.disqualificationReasons.length > 0
        ? item.disqualificationReasons.map(formatDisqualificationReason)
        : item.isEligible
          ? []
          : ['Disqualified by backend evaluation policy']

    const complianceOutcome: ComplianceCheckOutcome = item.isEligible
      ? 'Passed'
      : 'Failed'
    const isRankOne =
      summary.hasEligibleWinner &&
      item.quotationId === summary.winnerQuotationId &&
      item.isEligible

    return {
      quotationId: item.quotationId,
      submissionReference:
        item.submissionSequence !== null
          ? `SEQ-${item.submissionSequence}`
          : 'Unsequenced',
      quotationReference: item.quotationId,
      supplierId: item.supplierOrganizationId,
      supplierName: `Supplier Org ${item.supplierOrganizationId.slice(0, 8)}`,
      quotedAmountLkr,
      quantityCompliance: item.isEligible ? 'Passed' : 'Not Applicable',
      warrantyCompliance: item.isEligible ? 'Passed' : 'Not Applicable',
      deliveryCompliance: item.isEligible ? 'Passed' : 'Not Applicable',
      technicalCompliance: item.isEligible ? 'Passed' : 'Not Applicable',
      // Separate evaluation outcome from Midnight ZK status
      eligibilityVerificationStatus: 'Pending',
      quotationIntegrityStatus: complianceOutcome,
      finalStatus: item.isEligible ? 'Qualified' : 'Disqualified',
      rank: item.rank ?? undefined,
      submissionSequence: item.submissionSequence,
      tieBreakApplied: isRankOne && tieBreakAppliedForTop,
      reasons: formattedReasons,
      detailsBreakdown:
        formattedReasons.length > 0
          ? formattedReasons.map((reasonText, index) => ({
              criterion:
                item.disqualificationReasons[index]?.code ?? 'Evaluation Rule',
              required: 'Satisfy all published tender eligibility rules',
              offered:
                item.disqualificationReasons[index]?.reference ??
                'Rule failure',
              outcome: 'Failed',
              note: reasonText,
            }))
          : [
              {
                criterion: 'Backend Evaluation Policy',
                required: `${summary.evaluationMethod} (${summary.algorithmVersion})`,
                offered: `${formatLkr(quotedAmountLkr)}${item.submissionSequence !== null ? ` · Seq #${item.submissionSequence}` : ''}`,
                outcome: 'Passed',
                note: 'Marked eligible by backend evaluation service. Midnight ZK verification remains separate.',
              },
            ],
    }
  })

  const recommendedRow = summary.hasEligibleWinner
    ? rows.find((r) => r.quotationId === summary.winnerQuotationId)
    : undefined

  const isLocked =
    summary.status === 'NOT_STARTED' || summary.status === 'PENDING'
  const noEligibleBids =
    summary.status === 'NO_ELIGIBLE_BID' ||
    summary.status === 'NO_BIDS' ||
    (summary.status === 'COMPLETED' && !summary.hasEligibleWinner)

  return {
    tenderId: summary.tenderId,
    evaluationId: summary.evaluationId,
    status: summary.status,
    frozenBidSet: summary.frozenBidSet,
    winnerSupplierOrganizationId: summary.winnerSupplierOrganizationId,
    tenderReference: tender?.reference ?? summary.tenderId,
    tenderTitle: tender?.title ?? 'Tender Evaluation',
    evaluationMethod:
      tender?.evaluationCriteria.primaryMethod ?? 'Lowest Qualified Price',
    algorithmVersion: summary.algorithmVersion,
    ruleCommitmentLabel: summary.ruleCommitment
      ? `Rule Commitment: ${summary.ruleCommitment}`
      : 'Rule Commitment: Not recorded',
    isSimulated: summary.isSimulated,
    midnightVerificationStatus: 'Not Verified (Pending Midnight)',
    isPreDeadlineLocked: isLocked,
    readiness: {
      submissionClosed: Boolean(summary.frozenBidSet) || summary.status === 'NO_BIDS',
      documentsReviewed: summary.status === 'COMPLETED' || summary.status === 'NO_ELIGIBLE_BID',
      commercialConditionsEvaluated:
        summary.status === 'COMPLETED' || summary.status === 'NO_ELIGIBLE_BID',
      eligibilityVerificationsCompleted:
        summary.status === 'COMPLETED' || summary.status === 'NO_ELIGIBLE_BID',
      integrityChecksCompleted:
        summary.status === 'COMPLETED' || summary.status === 'NO_ELIGIBLE_BID',
      allValidSubmissionsIncluded: summary.results.length > 0,
    },
    isReadyToAward: false,
    noEligibleBids,
    tieResolutionNote:
      tieBreakAppliedForTop && topEligible?.submissionSequence
        ? `Equal lowest total price (${formatLkr(minorUnitsToRupees(topEligible.totalPriceMinor))}) resolved using earliest accepted submission_sequence (#${topEligible.submissionSequence}).`
        : null,
    totalSubmissionsCount: summary.results.length,
    consideredCount: summary.results.length,
    excludedSubmissions: [],
    rows,
    hasTieRequiringResolution: false,
    recommendedQuotationId: recommendedRow?.quotationId,
    recommendedSupplierName: recommendedRow?.supplierName,
    recommendedAmountLkr: recommendedRow?.quotedAmountLkr,
    evaluatedAt: summary.evaluatedAt ?? '',
    reviewerIdentity,
    isAwarded: false,
    auditTrail: [],
  }
}

export function shouldRefreshEvaluationAfterError(error: unknown): boolean {
  if (!isAppApiError(error)) return false
  if (
    error.details.code === 'TIMEOUT' ||
    error.details.code === 'NETWORK_ERROR' ||
    error.details.code === 'SERVICE_UNAVAILABLE' ||
    error.details.code === 'CONFLICT' ||
    error.details.code === 'SERVER_ERROR'
  ) {
    return true
  }
  const status = error.details.statusCode
  return status === 409 || status === 503
}
