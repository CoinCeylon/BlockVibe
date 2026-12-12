import { isAppApiError } from '../services/api/apiErrors'
import type { UserRole } from '../types/common'
import type {
  BackendTenderVerificationStatus,
  BackendVerificationSelectionStatus,
  TenderMidnightVerificationSummary,
} from '../types/verification'
import type {
  TenderVerificationRequestDto,
  TenderVerificationResponseDto,
} from '../types/verificationApi'
import { extractAuthErrorMessage } from './authErrors'

export const TENDER_VERIFICATION_REQUEST_TIMEOUT_MS = 120_000

const KNOWN_VERIFICATION_STATUSES = new Set<BackendTenderVerificationStatus>([
  'NOT_STARTED',
  'PENDING',
  'GENERATED',
  'VERIFIED',
  'FAILED',
  'NOT_APPLICABLE',
])

export function mapTriggerTenderVerificationRequest(input: {
  expectedEvaluationId: string | null | undefined
  expectedFrozenBidSet: string | null | undefined
}): TenderVerificationRequestDto {
  const evalId =
    typeof input.expectedEvaluationId === 'string'
      ? input.expectedEvaluationId.trim()
      : ''
  const frozenSet =
    typeof input.expectedFrozenBidSet === 'string'
      ? input.expectedFrozenBidSet.trim()
      : ''

  if (!evalId) {
    throw new Error(
      'Completed backend evaluation ID (expected_evaluation_id) is required before requesting Midnight verification.',
    )
  }
  if (!frozenSet) {
    throw new Error(
      'Frozen bid-set commitment (expected_frozen_bid_set) is required before requesting Midnight verification.',
    )
  }

  return {
    expected_evaluation_id: evalId,
    expected_frozen_bid_set: frozenSet,
  }
}

export function normalizeTenderVerificationStatus(
  rawStatus: string | null | undefined,
): BackendTenderVerificationStatus {
  const normalized =
    typeof rawStatus === 'string' ? rawStatus.trim().toUpperCase() : ''
  if (
    KNOWN_VERIFICATION_STATUSES.has(
      normalized as BackendTenderVerificationStatus,
    )
  ) {
    return normalized as BackendTenderVerificationStatus
  }
  return 'FAILED'
}

export function normalizeVerificationSelectionStatus(
  rawSelectionStatus: string | null | undefined,
): BackendVerificationSelectionStatus | null {
  const normalized =
    typeof rawSelectionStatus === 'string'
      ? rawSelectionStatus.trim().toUpperCase()
      : ''
  if (normalized === 'WINNER_SELECTED') return 'WINNER_SELECTED'
  if (normalized === 'NO_ELIGIBLE_BID') return 'NO_ELIGIBLE_BID'
  return null
}

export function isDemoVerificationSource(
  source: string | null | undefined,
): boolean {
  if (typeof source !== 'string') return false
  const normalized = source.trim().toUpperCase()
  if (!normalized) return false
  return (
    normalized === 'DEMO' ||
    normalized.startsWith('DEMO_') ||
    normalized.startsWith('DEMO-') ||
    normalized === 'SIMULATED' ||
    normalized === 'MOCK'
  )
}

function isGenuineMidnightSource(source: string | null | undefined): boolean {
  if (typeof source !== 'string') return false
  const trimmed = source.trim()
  if (!trimmed) return false
  return !isDemoVerificationSource(trimmed)
}

function normalizeOptionalString(value: string | null | undefined): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : null
}

function normalizeBidCount(value: number | null | undefined): number | null {
  if (typeof value === 'number' && Number.isInteger(value) && value >= 0) {
    return value
  }
  return null
}

export function getVerificationStatusLabel(options: {
  status: BackendTenderVerificationStatus
  isDemoAuthorized: boolean
  isGenuineMidnightVerified: boolean
  hasCommitmentMismatch: boolean
}): string {
  if (options.hasCommitmentMismatch) {
    return 'Commitment Mismatch — Review Required'
  }
  if (options.status === 'VERIFIED') {
    if (options.isGenuineMidnightVerified) {
      return 'Verified (Genuine Midnight ZK)'
    }
    if (options.isDemoAuthorized) {
      return 'DEMO Authorized (Not Genuine Midnight Proof)'
    }
    return 'Verified (Unconfirmed Proof Source)'
  }
  if (options.status === 'GENERATED') {
    return 'Proof Generated (Not Verified Yet)'
  }
  if (options.status === 'PENDING') {
    return 'Verification Pending'
  }
  if (options.status === 'NOT_APPLICABLE') {
    return 'Not Applicable'
  }
  if (options.status === 'FAILED') {
    return 'Verification Failed'
  }
  return 'Not Verified (Pending Midnight)'
}

export interface MapTenderVerificationOptions {
  isSimulated?: boolean
  isEndpointEnabled?: boolean
  activeRole?: UserRole | null
  expectedEvaluationId?: string | null
  expectedFrozenBidSet?: string | null
  isLoadingStatus?: boolean
}

export function mapTenderVerificationDtoToSummary(
  dto: TenderVerificationResponseDto,
  options: MapTenderVerificationOptions = {},
): TenderMidnightVerificationSummary {
  const status = normalizeTenderVerificationStatus(dto.status)
  const rawSelectionStatus = normalizeOptionalString(dto.selection_status)
  const selectionStatus = normalizeVerificationSelectionStatus(rawSelectionStatus)
  const verificationSource = normalizeOptionalString(dto.verification_source)
  const evaluationId = normalizeOptionalString(dto.evaluation_id)
  const frozenBidSet = normalizeOptionalString(dto.frozen_bid_set)
  const errorCode = normalizeOptionalString(dto.error_code)

  const expectedEval = normalizeOptionalString(options.expectedEvaluationId)
  const expectedFrozen = normalizeOptionalString(options.expectedFrozenBidSet)

  const mismatchReasons: string[] = []
  if (expectedEval && evaluationId && expectedEval !== evaluationId) {
    mismatchReasons.push(
      `Evaluation ID mismatch (expected ${expectedEval}, got ${evaluationId})`,
    )
  }
  if (expectedFrozen && frozenBidSet && expectedFrozen !== frozenBidSet) {
    mismatchReasons.push(
      `Frozen bid-set commitment mismatch (expected ${expectedFrozen}, got ${frozenBidSet})`,
    )
  }
  if (
    errorCode &&
    (errorCode.toUpperCase().includes('MISMATCH') ||
      errorCode.toUpperCase().includes('COMMITMENT'))
  ) {
    mismatchReasons.push(`Backend reported commitment error (${errorCode})`)
  }

  const hasCommitmentMismatch = mismatchReasons.length > 0
  const commitmentMismatchReason =
    mismatchReasons.length > 0 ? mismatchReasons.join('; ') : null

  const isSimulated = Boolean(options.isSimulated)
  const isDemoAuthorized =
    isSimulated || isDemoVerificationSource(verificationSource)
  const isGeneratedOnly = status === 'GENERATED'
  const isVerified = status === 'VERIFIED'
  const isGenuineMidnightVerified =
    isVerified &&
    !isSimulated &&
    !isDemoAuthorized &&
    !hasCommitmentMismatch &&
    isGenuineMidnightSource(verificationSource)

  const winnerQuotationId =
    selectionStatus === 'NO_ELIGIBLE_BID'
      ? null
      : normalizeOptionalString(dto.winner_quotation_id)

  const isEndpointEnabled = options.isEndpointEnabled ?? true
  const isBuyerAuthorized =
    options.activeRole === undefined || options.activeRole === 'buyer'

  const effectiveEvalForTrigger = expectedEval ?? evaluationId
  const effectiveFrozenForTrigger = expectedFrozen ?? frozenBidSet

  let verificationBlockReason: string | null = null
  if (!isEndpointEnabled) {
    verificationBlockReason =
      'Proposed tender-level Midnight verification endpoints (POST /tenders/{id}/verification, GET /tenders/{id}/verification) are disabled by default (VITE_ENABLE_MIDNIGHT_VERIFICATION=false) until backend confirmation.'
  } else if (!isBuyerAuthorized) {
    verificationBlockReason =
      'Only authorized owning buyer accounts can view or trigger tender verification.'
  } else if (options.isLoadingStatus) {
    verificationBlockReason = 'Loading latest verification status...'
  } else if (hasCommitmentMismatch) {
    verificationBlockReason =
      commitmentMismatchReason ??
      'Evaluation or frozen bid-set commitment mismatch detected. Refresh evaluation and verification records before retrying.'
  } else if (!effectiveEvalForTrigger || !effectiveFrozenForTrigger) {
    verificationBlockReason =
      'Completed backend evaluation with evaluation_id and frozen_bid_set is required before requesting Midnight verification.'
  } else if (status === 'PENDING') {
    verificationBlockReason =
      'Verification is currently PENDING. Refresh status rather than submitting duplicate POST /verification requests.'
  } else if (status === 'GENERATED') {
    verificationBlockReason =
      'Proof has reached GENERATED state and is awaiting Midnight network verification (must not be treated as VERIFIED).'
  } else if (status === 'VERIFIED') {
    verificationBlockReason = isGenuineMidnightVerified
      ? 'Genuine Midnight verification completed.'
      : 'Verification record is marked VERIFIED via DEMO authorization (not genuine Midnight proof).'
  } else if (status === 'NOT_APPLICABLE') {
    verificationBlockReason =
      'Verification status is NOT_APPLICABLE for this tender outcome.'
  }

  const canVerify =
    isEndpointEnabled &&
    isBuyerAuthorized &&
    !options.isLoadingStatus &&
    !hasCommitmentMismatch &&
    Boolean(effectiveEvalForTrigger) &&
    Boolean(effectiveFrozenForTrigger) &&
    (status === 'NOT_STARTED' || status === 'FAILED')

  return {
    verificationId: normalizeOptionalString(dto.verification_id),
    evaluationId,
    tenderId: dto.tender_id,
    status,
    verificationSource,
    isDemoAuthorized,
    isGeneratedOnly,
    isVerified,
    isGenuineMidnightVerified,
    proofRef: normalizeOptionalString(dto.proof_ref),
    ruleCommitment: normalizeOptionalString(dto.rule_commitment),
    frozenBidSet,
    eligibilityAttestationDigest: normalizeOptionalString(
      dto.eligibility_attestation_digest,
    ),
    winnerQuotationId,
    selectionStatus,
    rawSelectionStatus,
    bidCount: normalizeBidCount(dto.bid_count),
    circuitVersion: normalizeOptionalString(dto.circuit_version),
    network: normalizeOptionalString(dto.network),
    midnightTxId: normalizeOptionalString(dto.midnight_tx_id),
    generatedAt: normalizeOptionalString(dto.generated_at),
    verifiedAt: normalizeOptionalString(dto.verified_at),
    errorCode,
    hasCommitmentMismatch,
    commitmentMismatchReason,
    isEndpointEnabled,
    canVerify,
    canAward: false,
    canInitializeEscrow: false,
    verificationBlockReason,
    isSimulated,
    statusSummaryLabel: getVerificationStatusLabel({
      status,
      isDemoAuthorized,
      isGenuineMidnightVerified,
      hasCommitmentMismatch,
    }),
  }
}

export function shouldRefreshTenderVerificationAfterError(
  error: unknown,
): boolean {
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

export function formatTenderVerificationError(
  error: unknown,
  fallback: string,
): string {
  if (isAppApiError(error)) {
    if (error.details.statusCode === 409 || error.details.code === 'CONFLICT') {
      return `Verification conflict / commitment mismatch (HTTP 409): ${error.details.message}`
    }
    if (
      error.details.statusCode === 503 ||
      error.details.code === 'SERVICE_UNAVAILABLE'
    ) {
      return `Midnight verification service unavailable (HTTP 503): ${error.details.message}`
    }
  }
  return extractAuthErrorMessage(error, fallback)
}
