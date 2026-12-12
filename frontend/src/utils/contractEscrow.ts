import { isAppApiError } from '../services/api/apiErrors'
import type { UserRole } from '../types/common'
import type {
  BackendEscrowOperationState,
  BackendEscrowStatus,
  ContractEscrowSummary,
} from '../types/escrow'
import type {
  ContractEscrowResponseDto,
  EscrowActionAckRequestDto,
} from '../types/escrowApi'
import { extractAuthErrorMessage } from './authErrors'
import { isDemoAwardAuthorizationMode } from './contractAward'
import { minorUnitsToRupees } from './money'

export const ESCROW_ACTION_TIMEOUT_MS = 120_000
export const DEMO_ESCROW_LOVELACE = 5_000_000

const KNOWN_ESCROW_STATUSES = new Set<BackendEscrowStatus>([
  'NOT_FOUND',
  'PENDING',
  'LOCKED',
  'RELEASED',
  'REFUNDED',
  'SPENT_UNVERIFIED',
])

const KNOWN_OPERATION_STATES = new Set<BackendEscrowOperationState>([
  'NOT_STARTED',
  'PENDING',
  'RECONCILIATION_REQUIRED',
  'COMPLETED',
  'FAILED',
])

export function mapEscrowActionRequest(
  acknowledged: boolean,
): EscrowActionAckRequestDto {
  if (acknowledged !== true) {
    throw new Error(
      'Explicit buyer acknowledgement ({ acknowledged: true }) is required before submitting escrow transactions.',
    )
  }

  return {
    acknowledged: true,
  }
}

export function normalizeBackendEscrowStatus(
  rawStatus: string | null | undefined,
): BackendEscrowStatus {
  const normalized =
    typeof rawStatus === 'string' ? rawStatus.trim().toUpperCase() : ''
  if (!normalized) return 'NOT_FOUND'
  if (KNOWN_ESCROW_STATUSES.has(normalized as BackendEscrowStatus)) {
    return normalized as BackendEscrowStatus
  }
  return 'SPENT_UNVERIFIED'
}

export function normalizeEscrowOperationState(
  rawState: string | null | undefined,
): BackendEscrowOperationState {
  const normalized =
    typeof rawState === 'string' ? rawState.trim().toUpperCase() : ''
  if (!normalized) return 'NOT_STARTED'
  if (KNOWN_OPERATION_STATES.has(normalized as BackendEscrowOperationState)) {
    return normalized as BackendEscrowOperationState
  }
  return 'FAILED'
}

export function formatLovelaceAsTestAda(
  amountLovelace: number | null | undefined,
): string {
  const validLovelace =
    typeof amountLovelace === 'number' &&
    Number.isSafeInteger(amountLovelace) &&
    amountLovelace >= 0
      ? amountLovelace
      : DEMO_ESCROW_LOVELACE

  const wholeAda = Math.floor(validLovelace / 1_000_000)
  const remainder = validLovelace % 1_000_000
  const adaString =
    remainder === 0
      ? `${wholeAda}`
      : `${wholeAda}.${String(remainder).padStart(6, '0').replace(/0+$/, '')}`

  const formattedLovelace = new Intl.NumberFormat('en-US').format(validLovelace)
  return `${adaString} test ADA (${formattedLovelace} lovelace)`
}

function normalizeOptionalString(value: string | null | undefined): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : null
}

function normalizeSafeIntegerOrNull(
  value: number | null | undefined,
): number | null {
  if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0) {
    return value
  }
  return null
}

function sanitizeSafeExplorerUrl(
  rawUrl: string | null | undefined,
  isSimulated: boolean,
): string | null {
  if (isSimulated) return null
  const trimmed = normalizeOptionalString(rawUrl)
  if (!trimmed) return null
  try {
    const parsed = new URL(trimmed)
    return parsed.protocol === 'https:' ? parsed.toString() : null
  } catch {
    return null
  }
}

export function mapEscrowDtoToSummary(
  dto: ContractEscrowResponseDto,
  options: {
    isEndpointEnabled?: boolean
    activeRole?: UserRole | null
    isSimulated?: boolean
  } = {},
): ContractEscrowSummary {
  const isSimulated = Boolean(options.isSimulated)
  const isEndpointEnabled = options.isEndpointEnabled ?? true
  const isBuyerAuthorized =
    options.activeRole === undefined || options.activeRole === 'buyer'

  const status = normalizeBackendEscrowStatus(dto.status)
  const operationState = normalizeEscrowOperationState(dto.operation_state)

  const amountLovelace =
    normalizeSafeIntegerOrNull(dto.amount_lovelace) ?? DEMO_ESCROW_LOVELACE
  const contractValueMinor = normalizeSafeIntegerOrNull(dto.contract_value_minor)
  const contractValueLkr =
    contractValueMinor !== null ? minorUnitsToRupees(contractValueMinor) : null

  const authorizationMode = normalizeOptionalString(dto.authorization_mode)
  const isDemoAuthorized =
    isSimulated || isDemoAwardAuthorizationMode(authorizationMode)
  const isGenuineMidnightAuthorized =
    !isSimulated && Boolean(authorizationMode) && !isDemoAuthorized

  const lockTxId = normalizeOptionalString(dto.lock_tx_id)
  const releaseTxId = normalizeOptionalString(dto.release_tx_id)
  const refundTxId = normalizeOptionalString(dto.refund_tx_id)
  const activeTxId = refundTxId ?? releaseTxId ?? lockTxId

  const canMutateUi =
    isEndpointEnabled &&
    isBuyerAuthorized &&
    operationState !== 'PENDING' &&
    operationState !== 'RECONCILIATION_REQUIRED'

  const isReconciliationRequired = operationState === 'RECONCILIATION_REQUIRED'
  const isSpentUnverified = status === 'SPENT_UNVERIFIED'
  const isSettlementSuccess =
    !isSimulated &&
    (status === 'RELEASED' || status === 'REFUNDED') &&
    operationState === 'COMPLETED'

  return {
    escrowId: normalizeOptionalString(dto.escrow_id),
    contractId: dto.contract_id,
    tenderId: normalizeOptionalString(dto.tender_id),
    status,
    operationState,
    amountLovelace,
    amountAdaDisplay: formatLovelaceAsTestAda(amountLovelace),
    contractValueMinor,
    contractValueLkr,
    currency: normalizeOptionalString(dto.currency) ?? 'LKR',
    network: normalizeOptionalString(dto.network) ?? 'preprod',
    scriptAddress: normalizeOptionalString(dto.script_address),
    escrowCommitment: normalizeOptionalString(dto.escrow_commitment),
    ruleCommitment: normalizeOptionalString(dto.rule_commitment),
    datumHash: normalizeOptionalString(dto.datum_hash),
    authorizationMode,
    isDemoAuthorized,
    isGenuineMidnightAuthorized,
    deadlineAt: normalizeOptionalString(dto.deadline_at),
    lockTxId,
    releaseTxId,
    refundTxId,
    activeTxId,
    explorerUrl: sanitizeSafeExplorerUrl(dto.explorer_url, isSimulated),
    confirmations: normalizeSafeIntegerOrNull(dto.confirmations),
    canLock: canMutateUi && dto.can_lock === true,
    canRelease: canMutateUi && dto.can_release === true,
    canRefund: canMutateUi && dto.can_refund === true,
    lockedAt: normalizeOptionalString(dto.locked_at),
    releasedAt: normalizeOptionalString(dto.released_at),
    refundedAt: normalizeOptionalString(dto.refunded_at),
    updatedAt: normalizeOptionalString(dto.updated_at),
    errorCode: normalizeOptionalString(dto.error_code),
    isReconciliationRequired,
    isSpentUnverified,
    isSettlementSuccess,
    isEndpointEnabled,
    isSimulated,
  }
}

export function shouldRefreshEscrowAfterError(error: unknown): boolean {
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

export function formatEscrowIntegrationError(
  error: unknown,
  fallback: string,
): string {
  if (isAppApiError(error)) {
    if (error.details.statusCode === 409 || error.details.code === 'CONFLICT') {
      return `Escrow state conflict (HTTP 409): ${error.details.message}`
    }
    if (error.details.statusCode === 403 || error.details.code === 'FORBIDDEN') {
      return `Not authorized for escrow operation (HTTP 403): ${error.details.message}`
    }
    if (
      error.details.statusCode === 503 ||
      error.details.code === 'SERVICE_UNAVAILABLE'
    ) {
      return `Cardano escrow service unavailable (HTTP 503): ${error.details.message}`
    }
  }
  return extractAuthErrorMessage(error, fallback)
}
