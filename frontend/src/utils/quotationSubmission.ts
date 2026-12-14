import { isAppApiError } from '../services/api/apiErrors'
import type { UserRole } from '../types/common'
import type {
  QuotationBidSubmissionState,
  QuotationBidSubmissionStatus,
  QuotationRecord,
} from '../types/quotation'
import type {
  QuotationSubmissionStatusResponseDto,
  QuotationSubmitRequestDto,
} from '../types/quotationApi'
import type { Tender } from '../types/tender'
import { isTenderEligibleForQuotationDraft } from './quotationMappers'
import { isSafeHttpUrl, isValidCardanoTxHash } from './tenderMappers'

export const BID_SUBMISSION_REQUEST_TIMEOUT_MS = 120_000

const RESUMABLE_OR_INITIAL_SUBMISSION_STATES = new Set<string>([
  'NOT_STARTED',
  'PENDING',
  'RECONCILIATION_REQUIRED',
])

const KNOWN_SUBMISSION_STATES = new Set<QuotationBidSubmissionState>([
  'NOT_STARTED',
  'PENDING',
  'RECONCILIATION_REQUIRED',
  'ACCEPTED',
  'EXPIRED',
  'INCONSISTENT',
])

export { isSafeHttpUrl, isValidCardanoTxHash }

export function mapSubmitQuotationRequest(
  expectedUpdatedAt: string,
): QuotationSubmitRequestDto {
  if (!expectedUpdatedAt || !expectedUpdatedAt.trim()) {
    throw new Error(
      'Exact quotation revision timestamp (updated_at) is required before submitting your bid.',
    )
  }

  return {
    expected_updated_at: expectedUpdatedAt,
  }
}

export function normalizeBackendSubmissionState(
  rawState: string | null | undefined,
): QuotationBidSubmissionState {
  const normalized =
    typeof rawState === 'string' ? rawState.trim().toUpperCase() : ''
  if (KNOWN_SUBMISSION_STATES.has(normalized as QuotationBidSubmissionState)) {
    return normalized as QuotationBidSubmissionState
  }
  return 'INCONSISTENT'
}

export function mapSubmissionStatusDtoToDomain(
  dto: QuotationSubmissionStatusResponseDto,
): QuotationBidSubmissionStatus {
  const confirmations =
    typeof dto.confirmations === 'number' &&
    Number.isFinite(dto.confirmations) &&
    dto.confirmations >= 0
      ? Math.trunc(dto.confirmations)
      : null

  const submissionSequence =
    typeof dto.submission_sequence === 'number' &&
    Number.isInteger(dto.submission_sequence) &&
    dto.submission_sequence >= 1
      ? dto.submission_sequence
      : null

  if (!dto.quotation_updated_at || !dto.quotation_updated_at.trim()) {
    throw new Error(
      'Backend submission status response is missing exact quotation_updated_at.',
    )
  }

  return {
    quotationId: dto.quotation_id,
    tenderId: dto.tender_id,
    status: dto.status,
    submissionState: normalizeBackendSubmissionState(dto.submission_state),
    isConfirmed: Boolean(dto.is_confirmed),
    deadlinePassed: Boolean(dto.deadline_passed),
    // Preserve raw microsecond & timezone timestamp untouched for subsequent requests.
    quotationUpdatedAt: dto.quotation_updated_at,
    bidCommitment: dto.bid_commitment ?? null,
    submissionSequence,
    submittedAt: dto.submitted_at ?? null,
    cardanoTxId: dto.cardano_tx_id ?? null,
    confirmations,
    explorerUrl: dto.explorer_url ?? null,
  }
}

export function shouldRefreshSubmissionAfterError(error: unknown): boolean {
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
  return status === 409 || (typeof status === 'number' && status >= 500)
}

export interface QuotationBidSubmissionEligibility {
  canSubmit: boolean
  isResumableState: boolean
  isRecoveryRequired: boolean
  effectiveUpdatedAt: string | null
  reason: string | null
}

export function resolveEffectiveSubmissionRevisionToken(
  submissionStatus: QuotationBidSubmissionStatus | null | undefined,
  quotation: QuotationRecord | null | undefined,
): string | null {
  const token =
    submissionStatus?.quotationUpdatedAt ??
    quotation?.rawUpdatedAt ??
    quotation?.updatedAt ??
    null
  return token && token.trim() ? token : null
}

export function getQuotationBidSubmissionEligibility(params: {
  featureEnabled: boolean
  quotation: QuotationRecord | null | undefined
  linkedTender: Tender | null | undefined
  submissionStatus: QuotationBidSubmissionStatus | null | undefined
  isLoadingStatus?: boolean
  activeRole?: UserRole | null
  activeOrganizationId?: string | null
}): QuotationBidSubmissionEligibility {
  const effectiveUpdatedAt = resolveEffectiveSubmissionRevisionToken(
    params.submissionStatus,
    params.quotation,
  )

  if (!params.featureEnabled) {
    return {
      canSubmit: false,
      isResumableState: false,
      isRecoveryRequired: false,
      effectiveUpdatedAt,
      reason:
        'Sealed bid submission endpoints remain disabled by default (VITE_ENABLE_BID_SUBMISSION=false) until the coordinated integration session.',
    }
  }

  if (params.activeRole !== 'supplier' || !params.activeOrganizationId) {
    return {
      canSubmit: false,
      isResumableState: false,
      isRecoveryRequired: false,
      effectiveUpdatedAt,
      reason:
        'Only authenticated accounts with an active supplier organization membership may submit sealed bids.',
    }
  }

  if (!params.quotation || !params.quotation.isIntegrationRecord) {
    return {
      canSubmit: false,
      isResumableState: false,
      isRecoveryRequired: false,
      effectiveUpdatedAt,
      reason: 'Integration quotation record is unavailable.',
    }
  }

  if (
    params.quotation.supplierOrganizationId &&
    params.quotation.supplierOrganizationId !== params.activeOrganizationId
  ) {
    return {
      canSubmit: false,
      isResumableState: false,
      isRecoveryRequired: false,
      effectiveUpdatedAt,
      reason: 'This quotation belongs to a different supplier organization.',
    }
  }

  if (
    params.quotation.backendStatus === 'cancelled' ||
    params.quotation.status === 'Cancelled'
  ) {
    return {
      canSubmit: false,
      isResumableState: false,
      isRecoveryRequired: false,
      effectiveUpdatedAt,
      reason: 'Cancelled quotations cannot be submitted.',
    }
  }

  if (
    params.quotation.backendStatus === 'accepted' ||
    params.quotation.status === 'Accepted'
  ) {
    return {
      canSubmit: false,
      isResumableState: false,
      isRecoveryRequired: false,
      effectiveUpdatedAt,
      reason: 'Bid submission has already been accepted.',
    }
  }

  if (params.isLoadingStatus) {
    return {
      canSubmit: false,
      isResumableState: false,
      isRecoveryRequired: false,
      effectiveUpdatedAt,
      reason: 'Loading latest bid submission status from backend...',
    }
  }

  if (!params.submissionStatus) {
    return {
      canSubmit: false,
      isResumableState: false,
      isRecoveryRequired: false,
      effectiveUpdatedAt,
      reason:
        'Refresh latest bid submission status before submitting your sealed bid.',
    }
  }

  if (!effectiveUpdatedAt) {
    return {
      canSubmit: false,
      isResumableState: false,
      isRecoveryRequired: false,
      effectiveUpdatedAt: null,
      reason:
        'Exact server revision timestamp (quotation_updated_at) is required. Reload submission status first.',
    }
  }

  const state = params.submissionStatus.submissionState
  if (state === 'ACCEPTED') {
    return {
      canSubmit: false,
      isResumableState: false,
      isRecoveryRequired: false,
      effectiveUpdatedAt,
      reason: 'Bid submission has already been accepted.',
    }
  }

  if (state === 'EXPIRED') {
    return {
      canSubmit: false,
      isResumableState: false,
      isRecoveryRequired: false,
      effectiveUpdatedAt,
      reason:
        'Tender submission deadline has passed or tender is no longer open; submission cannot proceed.',
    }
  }

  if (state === 'INCONSISTENT') {
    return {
      canSubmit: false,
      isResumableState: false,
      isRecoveryRequired: false,
      effectiveUpdatedAt,
      reason:
        'Submission state is inconsistent and requires backend inspection before retrying.',
    }
  }

  if (!RESUMABLE_OR_INITIAL_SUBMISSION_STATES.has(state)) {
    return {
      canSubmit: false,
      isResumableState: false,
      isRecoveryRequired: false,
      effectiveUpdatedAt,
      reason: `Submission state "${state}" cannot be submitted and requires backend review.`,
    }
  }

  // Backend enforces is_confirmed == true on all NOT_STARTED, PENDING, and RECONCILIATION_REQUIRED dispatches.
  if (!params.submissionStatus.isConfirmed || !params.quotation.confirmedBy) {
    return {
      canSubmit: false,
      isResumableState: false,
      isRecoveryRequired: false,
      effectiveUpdatedAt,
      reason:
        'Quotation must be explicitly confirmed before submitting a sealed bid.',
    }
  }

  // Respect backend deadline restrictions:
  // NOT_STARTED and untouched PENDING cannot proceed once deadline_passed is true.
  // RECONCILIATION_REQUIRED recovery verifies an already-attempted pre-deadline operation per backend rules.
  const isRecoveryRequired = state === 'RECONCILIATION_REQUIRED'
  if (!isRecoveryRequired) {
    if (params.submissionStatus.deadlinePassed) {
      return {
        canSubmit: false,
        isResumableState: false,
        isRecoveryRequired: false,
        effectiveUpdatedAt,
        reason:
          'Tender submission deadline has passed; initial or pending bid submission is blocked.',
      }
    }

    const tenderEligibility = isTenderEligibleForQuotationDraft(
      params.linkedTender,
    )
    if (!tenderEligibility.eligible) {
      return {
        canSubmit: false,
        isResumableState: false,
        isRecoveryRequired: false,
        effectiveUpdatedAt,
        reason:
          tenderEligibility.reason ??
          'Associated tender must be open, anchored, and within its submission deadline.',
      }
    }
  }

  if (state === 'NOT_STARTED' && Boolean(params.quotation.submittedAt)) {
    return {
      canSubmit: false,
      isResumableState: false,
      isRecoveryRequired: false,
      effectiveUpdatedAt,
      reason: 'Quotation already records a submitted timestamp.',
    }
  }

  return {
    canSubmit: true,
    isResumableState: state !== 'NOT_STARTED',
    isRecoveryRequired,
    effectiveUpdatedAt,
    reason: null,
  }
}
