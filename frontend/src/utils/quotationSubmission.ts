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
  const normalized = typeof rawState === 'string' ? rawState.trim().toUpperCase() : ''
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

  return {
    quotationId: dto.quotation_id,
    tenderId: dto.tender_id,
    status: dto.status,
    submissionState: normalizeBackendSubmissionState(dto.submission_state),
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
  reason: string | null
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
  if (!params.featureEnabled) {
    return {
      canSubmit: false,
      isResumableState: false,
      reason:
        'Sealed bid submission endpoints are disabled by default (VITE_ENABLE_BID_SUBMISSION=false) pending backend confirmation.',
    }
  }

  if (params.activeRole !== 'supplier' || !params.activeOrganizationId) {
    return {
      canSubmit: false,
      isResumableState: false,
      reason:
        'Only authenticated accounts with an active supplier organization membership may submit sealed bids.',
    }
  }

  if (!params.quotation || !params.quotation.isIntegrationRecord) {
    return {
      canSubmit: false,
      isResumableState: false,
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
      reason: 'This quotation belongs to a different supplier organization.',
    }
  }

  if (!params.quotation.confirmedBy) {
    return {
      canSubmit: false,
      isResumableState: false,
      reason:
        'Quotation must be explicitly confirmed before submitting a sealed bid.',
    }
  }

  if (
    params.quotation.backendStatus === 'cancelled' ||
    params.quotation.status === 'Cancelled'
  ) {
    return {
      canSubmit: false,
      isResumableState: false,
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
      reason: 'Bid submission has already been accepted.',
    }
  }

  if (!params.quotation.rawUpdatedAt || !params.quotation.rawUpdatedAt.trim()) {
    return {
      canSubmit: false,
      isResumableState: false,
      reason:
        'Exact server revision timestamp (updated_at) is required. Reload quotation details first.',
    }
  }

  const tenderEligibility = isTenderEligibleForQuotationDraft(params.linkedTender)
  if (!tenderEligibility.eligible) {
    return {
      canSubmit: false,
      isResumableState: false,
      reason:
        tenderEligibility.reason ??
        'Associated tender must be open, anchored, and within its submission deadline.',
    }
  }

  if (params.isLoadingStatus) {
    return {
      canSubmit: false,
      isResumableState: false,
      reason: 'Loading latest bid submission status from backend...',
    }
  }

  if (!params.submissionStatus) {
    return {
      canSubmit: false,
      isResumableState: false,
      reason:
        'Refresh latest bid submission status before submitting your sealed bid.',
    }
  }

  const state = params.submissionStatus.submissionState
  if (state === 'ACCEPTED') {
    return {
      canSubmit: false,
      isResumableState: false,
      reason: 'Bid submission has already been accepted.',
    }
  }

  if (state === 'EXPIRED') {
    return {
      canSubmit: false,
      isResumableState: false,
      reason:
        'Tender submission window expired before bid acceptance.',
    }
  }

  if (state === 'INCONSISTENT') {
    return {
      canSubmit: false,
      isResumableState: false,
      reason:
        'Submission state is inconsistent and requires backend inspection before retrying.',
    }
  }

  if (!RESUMABLE_OR_INITIAL_SUBMISSION_STATES.has(state)) {
    return {
      canSubmit: false,
      isResumableState: false,
      reason: `Submission state "${state}" cannot be submitted and requires backend review.`,
    }
  }

  if (state === 'NOT_STARTED' && Boolean(params.quotation.submittedAt)) {
    return {
      canSubmit: false,
      isResumableState: false,
      reason: 'Quotation already records a submitted timestamp.',
    }
  }

  return {
    canSubmit: true,
    isResumableState: state !== 'NOT_STARTED',
    reason: null,
  }
}
