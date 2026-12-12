import { isAppApiError } from '../services/api/apiErrors'
import type { UserRole } from '../types/common'
import type {
  BackendContractStatus,
  BackendContractSummary,
  ContractAwardReadiness,
} from '../types/contract'
import type {
  ContractResponseDto,
  TenderAwardRequestDto,
} from '../types/contractApi'
import type { BackendEvaluationStateSummary } from '../types/evaluation'
import type { TenderMidnightVerificationSummary } from '../types/verification'
import { extractAuthErrorMessage } from './authErrors'
import { minorUnitsToRupees } from './money'

export const CONTRACT_AWARD_REQUEST_TIMEOUT_MS = 120_000
export const DEMO_ESCROW_AMOUNT_ADA = 5
export const DEMO_ESCROW_NETWORK_LABEL = 'Cardano Preprod' as const

const KNOWN_CONTRACT_STATUSES = new Set<BackendContractStatus>([
  'awarded',
  'in_delivery',
  'delivery_accepted',
  'completed',
  'cancelled',
  'disputed',
])

export function normalizeBackendContractStatus(
  rawStatus: string | null | undefined,
): BackendContractStatus {
  const normalized =
    typeof rawStatus === 'string' ? rawStatus.trim().toLowerCase() : ''
  if (KNOWN_CONTRACT_STATUSES.has(normalized as BackendContractStatus)) {
    return normalized as BackendContractStatus
  }
  return 'awarded'
}

export function isDemoAwardAuthorizationMode(
  mode: string | null | undefined,
): boolean {
  if (typeof mode !== 'string') return false
  const normalized = mode.trim().toUpperCase()
  if (!normalized) return false
  return (
    normalized === 'DEMO' ||
    normalized.startsWith('DEMO_') ||
    normalized.startsWith('DEMO-') ||
    normalized === 'SIMULATED' ||
    normalized === 'MOCK'
  )
}

export function mapAwardTenderRequest(input: {
  expectedEvaluationId: string | null | undefined
  expectedWinnerQuotationId: string | null | undefined
  terms?: string | null
}): TenderAwardRequestDto {
  const expectedEvaluationId =
    typeof input.expectedEvaluationId === 'string'
      ? input.expectedEvaluationId.trim()
      : ''
  const expectedWinnerQuotationId =
    typeof input.expectedWinnerQuotationId === 'string'
      ? input.expectedWinnerQuotationId.trim()
      : ''

  if (!expectedEvaluationId) {
    throw new Error(
      'Authoritative evaluation ID (expected_evaluation_id) is required before confirming contract award.',
    )
  }
  if (!expectedWinnerQuotationId) {
    throw new Error(
      'Authoritative winner quotation ID (expected_winner_quotation_id) is required before confirming contract award.',
    )
  }

  const trimmedTerms =
    typeof input.terms === 'string' ? input.terms.trim() : ''

  return trimmedTerms.length > 0
    ? {
        expected_evaluation_id: expectedEvaluationId,
        expected_winner_quotation_id: expectedWinnerQuotationId,
        terms: trimmedTerms,
      }
    : {
        expected_evaluation_id: expectedEvaluationId,
        expected_winner_quotation_id: expectedWinnerQuotationId,
      }
}

function normalizeOptionalText(value: string | null | undefined): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : null
}

function normalizeMinorUnits(value: number | null | undefined): number {
  if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0) {
    return value
  }
  return 0
}

export function mapContractDtoToSummary(
  dto: ContractResponseDto,
  options: { isSimulated?: boolean } = {},
): BackendContractSummary {
  const contractValueMinor = normalizeMinorUnits(dto.contract_value_minor)
  const authorizationMode = normalizeOptionalText(dto.authorization_mode)
  const isSimulated = Boolean(options.isSimulated)
  const isDemoAuthorized =
    isSimulated || isDemoAwardAuthorizationMode(authorizationMode)
  const isGenuineMidnightAuthorized =
    !isSimulated && Boolean(authorizationMode) && !isDemoAuthorized

  return {
    contractId: dto.contract_id,
    reference: dto.reference,
    tenderId: dto.tender_id,
    evaluationId: dto.evaluation_id,
    quotationId: dto.quotation_id,
    buyerOrganizationId: dto.buyer_organization_id,
    supplierOrganizationId: dto.supplier_organization_id,
    contractValueMinor,
    contractValueLkr: minorUnitsToRupees(contractValueMinor),
    currency: normalizeOptionalText(dto.currency) ?? 'LKR',
    terms: normalizeOptionalText(dto.terms),
    authorizationMode,
    isDemoAuthorized,
    isGenuineMidnightAuthorized,
    awardedAt: dto.awarded_at,
    deliveryDueAt: normalizeOptionalText(dto.delivery_due_at),
    status: normalizeBackendContractStatus(dto.status),
    demoEscrowAmountAda: DEMO_ESCROW_AMOUNT_ADA,
    demoEscrowNetworkLabel: DEMO_ESCROW_NETWORK_LABEL,
    isSimulated,
  }
}

export function evaluateContractAwardReadiness(input: {
  isEndpointEnabled: boolean
  activeRole?: UserRole | null
  evaluation: BackendEvaluationStateSummary | null
  verification: TenderMidnightVerificationSummary | null
  existingContract: BackendContractSummary | null
  isLoading?: boolean
}): ContractAwardReadiness {
  const expectedEvaluationId = input.evaluation?.evaluationId ?? null
  const expectedWinnerQuotationId =
    input.evaluation?.hasEligibleWinner && input.evaluation.winnerQuotationId
      ? input.evaluation.winnerQuotationId
      : null

  if (!input.isEndpointEnabled) {
    return {
      isEndpointEnabled: false,
      canAward: false,
      alreadyAwarded: Boolean(input.existingContract),
      expectedEvaluationId,
      expectedWinnerQuotationId,
      authorizationSourceLabel: 'Flag Disabled',
      isDemoAuthorizationOnly: false,
      blockReason:
        'Proposed contract award endpoints (POST /tenders/{id}/award, GET /tenders/{id}/contract, GET /contracts/{id}) are disabled by default (VITE_ENABLE_CONTRACT_AWARD=false) until backend confirmation.',
    }
  }

  if (input.activeRole !== undefined && input.activeRole !== 'buyer') {
    return {
      isEndpointEnabled: true,
      canAward: false,
      alreadyAwarded: Boolean(input.existingContract),
      expectedEvaluationId,
      expectedWinnerQuotationId,
      authorizationSourceLabel: 'Unauthorized Role',
      isDemoAuthorizationOnly: false,
      blockReason:
        'Only the authorized owning buyer account can confirm contract award.',
    }
  }

  if (input.isLoading) {
    return {
      isEndpointEnabled: true,
      canAward: false,
      alreadyAwarded: Boolean(input.existingContract),
      expectedEvaluationId,
      expectedWinnerQuotationId,
      authorizationSourceLabel: 'Loading...',
      isDemoAuthorizationOnly: false,
      blockReason: 'Checking latest contract and verification records...',
    }
  }

  if (input.existingContract) {
    return {
      isEndpointEnabled: true,
      canAward: false,
      alreadyAwarded: true,
      expectedEvaluationId,
      expectedWinnerQuotationId,
      authorizationSourceLabel: input.existingContract.isGenuineMidnightAuthorized
        ? 'Genuine Midnight Authorization'
        : input.existingContract.isDemoAuthorized
          ? 'Backend DEMO Authorization (Not Genuine Midnight)'
          : input.existingContract.authorizationMode ?? 'Recorded',
      isDemoAuthorizationOnly: input.existingContract.isDemoAuthorized,
      blockReason: `Contract ${input.existingContract.reference} is already recorded (status: ${input.existingContract.status}). Duplicate contract awards are blocked.`,
    }
  }

  if (
    !input.evaluation ||
    input.evaluation.status !== 'COMPLETED' ||
    !input.evaluation.hasEligibleWinner ||
    !expectedEvaluationId ||
    !expectedWinnerQuotationId
  ) {
    return {
      isEndpointEnabled: true,
      canAward: false,
      alreadyAwarded: false,
      expectedEvaluationId,
      expectedWinnerQuotationId,
      authorizationSourceLabel: 'Evaluation Incomplete',
      isDemoAuthorizationOnly: false,
      blockReason:
        'Contract award requires a COMPLETED backend evaluation with an eligible authoritative winner.',
    }
  }

  const ver = input.verification
  if (!ver) {
    return {
      isEndpointEnabled: true,
      canAward: false,
      alreadyAwarded: false,
      expectedEvaluationId,
      expectedWinnerQuotationId,
      authorizationSourceLabel: 'Verification Missing',
      isDemoAuthorizationOnly: false,
      blockReason:
        'Verification prerequisite missing: tender verification must reach VERIFIED (genuine Midnight proof or explicit backend DEMO authorization) before contract award.',
    }
  }

  if (ver.hasCommitmentMismatch) {
    return {
      isEndpointEnabled: true,
      canAward: false,
      alreadyAwarded: false,
      expectedEvaluationId,
      expectedWinnerQuotationId,
      authorizationSourceLabel: 'Commitment Mismatch',
      isDemoAuthorizationOnly: false,
      blockReason:
        ver.commitmentMismatchReason ??
        'Verification commitment mismatch detected. Refresh evaluation and verification before awarding.',
    }
  }

  if (ver.evaluationId && ver.evaluationId !== expectedEvaluationId) {
    return {
      isEndpointEnabled: true,
      canAward: false,
      alreadyAwarded: false,
      expectedEvaluationId,
      expectedWinnerQuotationId,
      authorizationSourceLabel: 'Evaluation Mismatch',
      isDemoAuthorizationOnly: false,
      blockReason:
        'Verification evaluation_id does not match the authoritative completed evaluation.',
    }
  }

  if (
    ver.winnerQuotationId &&
    ver.winnerQuotationId !== expectedWinnerQuotationId
  ) {
    return {
      isEndpointEnabled: true,
      canAward: false,
      alreadyAwarded: false,
      expectedEvaluationId,
      expectedWinnerQuotationId,
      authorizationSourceLabel: 'Winner Mismatch',
      isDemoAuthorizationOnly: false,
      blockReason:
        'Verification winner_quotation_id does not match the authoritative evaluation winner. Manual winner replacement is prohibited.',
    }
  }

  if (ver.selectionStatus === 'NO_ELIGIBLE_BID') {
    return {
      isEndpointEnabled: true,
      canAward: false,
      alreadyAwarded: false,
      expectedEvaluationId,
      expectedWinnerQuotationId,
      authorizationSourceLabel: 'No Eligible Bid',
      isDemoAuthorizationOnly: false,
      blockReason:
        'Verification selection_status is NO_ELIGIBLE_BID. Contract award is disabled.',
    }
  }

  if (ver.status !== 'VERIFIED') {
    return {
      isEndpointEnabled: true,
      canAward: false,
      alreadyAwarded: false,
      expectedEvaluationId,
      expectedWinnerQuotationId,
      authorizationSourceLabel: ver.statusSummaryLabel,
      isDemoAuthorizationOnly: false,
      blockReason:
        ver.status === 'GENERATED'
          ? 'Midnight proof is only GENERATED and not yet VERIFIED. Wait for VERIFIED confirmation or backend DEMO authorization.'
          : `Verification status is "${ver.status}". VERIFIED status is required before confirming contract award.`,
    }
  }

  if (!ver.isGenuineMidnightVerified && !ver.isDemoAuthorized) {
    return {
      isEndpointEnabled: true,
      canAward: false,
      alreadyAwarded: false,
      expectedEvaluationId,
      expectedWinnerQuotationId,
      authorizationSourceLabel: 'Unconfirmed Source',
      isDemoAuthorizationOnly: false,
      blockReason:
        'Verification record lacks a confirmed MIDNIGHT or backend DEMO authorization source.',
    }
  }

  return {
    isEndpointEnabled: true,
    canAward: true,
    alreadyAwarded: false,
    expectedEvaluationId,
    expectedWinnerQuotationId,
    authorizationSourceLabel: ver.isGenuineMidnightVerified
      ? 'Genuine Midnight Verification (VERIFIED)'
      : 'Backend DEMO Authorization (Not Genuine Midnight Proof)',
    isDemoAuthorizationOnly: ver.isDemoAuthorized,
    blockReason: null,
  }
}

export function shouldRefreshContractAfterError(error: unknown): boolean {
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

export function formatContractAwardError(
  error: unknown,
  fallback: string,
): string {
  if (isAppApiError(error)) {
    if (error.details.statusCode === 409 || error.details.code === 'CONFLICT') {
      return `Contract award conflict / prerequisite error (HTTP 409): ${error.details.message}`
    }
    if (error.details.statusCode === 403 || error.details.code === 'FORBIDDEN') {
      return `Not authorized for contract award (HTTP 403): ${error.details.message}`
    }
    if (
      error.details.statusCode === 503 ||
      error.details.code === 'SERVICE_UNAVAILABLE'
    ) {
      return `Contract award service unavailable (HTTP 503): ${error.details.message}`
    }
  }
  return extractAuthErrorMessage(error, fallback)
}
