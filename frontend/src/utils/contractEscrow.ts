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
import {
  formatDemoEscrowLabel,
  getPreprodExplorerUrlForHash,
} from './transactionFormatters'

export const ESCROW_ACTION_TIMEOUT_MS = 120_000
export const DEMO_ESCROW_LOVELACE = 5_000_000
export const MIN_ESCROW_CONFIRMATIONS = 2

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
  if (!normalized) return 'SPENT_UNVERIFIED'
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
  if (!normalized) return 'RECONCILIATION_REQUIRED'
  if (KNOWN_OPERATION_STATES.has(normalized as BackendEscrowOperationState)) {
    return normalized as BackendEscrowOperationState
  }
  return 'RECONCILIATION_REQUIRED'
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

function normalizeTxHash(value: string | null | undefined): string | null {
  const hash = normalizeOptionalString(value)
  return hash && /^[0-9a-f]{64}$/.test(hash) ? hash : null
}

function normalizeDeadlineMs(value: number | null): string | null {
  if (
    typeof value !== 'number' ||
    !Number.isSafeInteger(value) ||
    value <= 0 ||
    value > 8.64e15
  ) {
    return null
  }
  return new Date(value).toISOString()
}

function resolvePreprodExplorerUrl(
  txHash: string | null,
  backendUrl: string | null | undefined,
  isSimulated: boolean,
  isPreprodNetwork: boolean,
): string | null {
  if (isSimulated || !isPreprodNetwork || !txHash) return null

  const expectedUrl = `https://preprod.cardanoscan.io/transaction/${txHash}`
  if (normalizeOptionalString(backendUrl) === expectedUrl) return expectedUrl

  const generated = getPreprodExplorerUrlForHash(txHash, isSimulated)
  return generated === expectedUrl ? generated : null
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
    options.activeRole === 'buyer'

  const status = normalizeBackendEscrowStatus(
    dto.escrow_status !== undefined ? dto.escrow_status : dto.status,
  )
  const operationState = normalizeEscrowOperationState(dto.operation_state)

  const reportedAmountLovelace = normalizeSafeIntegerOrNull(dto.amount_lovelace)
  const amountLovelace = reportedAmountLovelace ?? DEMO_ESCROW_LOVELACE
  const feesLovelace = normalizeSafeIntegerOrNull(dto.fees_lovelace)
  const contractValueMinor = normalizeSafeIntegerOrNull(dto.contract_value_minor)
  const contractValueLkr =
    contractValueMinor !== null ? minorUnitsToRupees(contractValueMinor) : null

  const network = normalizeOptionalString(dto.network) ?? (isSimulated ? 'preprod' : 'Unknown')
  const isPreprodNetwork = network.toLowerCase() === 'preprod'
  const authorizationMode = normalizeOptionalString(dto.authorization_mode)
  const isDemoAuthorized =
    isSimulated || isDemoAwardAuthorizationMode(authorizationMode)
  const isGenuineMidnightAuthorized =
    !isSimulated && authorizationMode?.toUpperCase() === 'MIDNIGHT' && !isDemoAuthorized

  const lockTxId = normalizeTxHash(
    dto.escrow_tx_id !== undefined ? dto.escrow_tx_id : dto.lock_tx_id,
  )

  const releaseTxId = normalizeTxHash(
    dto.settlement_tx_id !== undefined
      ? status === 'RELEASED' ? dto.settlement_tx_id : null
      : dto.release_tx_id,
  )

  const refundTxId = normalizeTxHash(
    dto.settlement_tx_id !== undefined
      ? status === 'REFUNDED' ? dto.settlement_tx_id : null
      : dto.refund_tx_id,
  )

  const lockedAt = normalizeOptionalString(dto.locked_at)
  const settledAt = normalizeOptionalString(dto.settled_at)
  const releasedAt = dto.settled_at !== undefined
    ? status === 'RELEASED' ? settledAt : null
    : normalizeOptionalString(dto.released_at)
  const refundedAt = dto.settled_at !== undefined
    ? status === 'REFUNDED' ? settledAt : null
    : normalizeOptionalString(dto.refunded_at)

  const settlementKind: 'release' | 'refund' | null =
    status === 'REFUNDED' || (!releaseTxId && Boolean(refundTxId))
      ? 'refund'
      : status === 'RELEASED' || Boolean(releaseTxId)
        ? 'release'
        : null

  const settlementTxId = dto.settlement_tx_id !== undefined
    ? normalizeTxHash(dto.settlement_tx_id)
    : settlementKind === 'refund'
      ? refundTxId
      : settlementKind === 'release'
        ? releaseTxId
        : null

  const settlementAt = dto.settled_at !== undefined
    ? settledAt
    : settlementKind === 'refund'
      ? refundedAt
      : settlementKind === 'release'
        ? releasedAt
        : null

  const activeTxId = settlementTxId ?? lockTxId
  const confirmations = normalizeSafeIntegerOrNull(dto.confirmations)
  const hasRequiredSettlementConfirmations =
    confirmations !== null && confirmations >= MIN_ESCROW_CONFIRMATIONS

  const isReconciliationRequired = operationState === 'RECONCILIATION_REQUIRED'
  const isSpentUnverified = status === 'SPENT_UNVERIFIED'
  const isUncertainOrPending =
    status === 'PENDING' ||
    isSpentUnverified ||
    operationState === 'PENDING' ||
    isReconciliationRequired
  const isConfirmedSettlementStatus =
    status === 'RELEASED' || status === 'REFUNDED'

  const isSettlementSuccess =
    !isSimulated &&
    isPreprodNetwork &&
    isConfirmedSettlementStatus &&
    operationState === 'COMPLETED' &&
    Boolean(lockTxId && settlementTxId && lockTxId !== settlementTxId) &&
    hasRequiredSettlementConfirmations

  const pendingStage =
    isReconciliationRequired || isSpentUnverified
      ? ('reconciliation' as const)
      : status === 'PENDING' || operationState === 'PENDING'
        ? Boolean(settlementTxId || lockedAt)
          ? ('settlement' as const)
          : ('lock' as const)
        : isConfirmedSettlementStatus && !isSettlementSuccess
          ? ('settlement' as const)
          : null

  // Strictly enforce backend permissions and disable duplicate/post-settlement mutations.
  const canMutateUi =
    isEndpointEnabled &&
    !isSimulated &&
    isBuyerAuthorized &&
    isPreprodNetwork &&
    reportedAmountLovelace === DEMO_ESCROW_LOVELACE &&
    !isUncertainOrPending &&
    !isConfirmedSettlementStatus &&
    (operationState === 'NOT_STARTED' || operationState === 'COMPLETED')

  const lockExplorerUrl = resolvePreprodExplorerUrl(
    lockTxId,
    dto.escrow_explorer !== undefined ? dto.escrow_explorer : dto.explorer_url,
    isSimulated,
    isPreprodNetwork,
  )
  const settlementExplorerUrl = resolvePreprodExplorerUrl(
    settlementTxId,
    dto.settlement_explorer !== undefined ? dto.settlement_explorer : dto.explorer_url,
    isSimulated,
    isPreprodNetwork,
  )
  const safeBackendExplorerUrl = settlementTxId ? settlementExplorerUrl : lockExplorerUrl

  const amountAdaDisplay = reportedAmountLovelace === null && !isSimulated
    ? 'Amount not reported (configured DEMO amount: 5 test ADA)'
    : formatLovelaceAsTestAda(amountLovelace)
  const escrowDepositLabel = formatDemoEscrowLabel(amountLovelace / 1_000_000)

  const canSettle = canMutateUi && status === 'LOCKED' &&
    operationState === 'COMPLETED' && Boolean(lockTxId) &&
    !settlementTxId && hasRequiredSettlementConfirmations

  return {
    escrowId: normalizeOptionalString(dto.escrow_id),
    contractId: dto.contract_id,
    tenderId: normalizeOptionalString(dto.tender_id),
    status,
    operationState,
    pendingStage,
    amountLovelace,
    amountAdaDisplay,
    escrowDepositLabel,
    feesLovelace,
    feesAdaDisplay:
      feesLovelace !== null ? formatLovelaceAsTestAda(feesLovelace) : null,
    contractValueMinor,
    contractValueLkr,
    currency: normalizeOptionalString(dto.currency) ?? 'LKR',
    network,
    scriptAddress: normalizeOptionalString(dto.script_address),
    escrowCommitment: normalizeOptionalString(dto.escrow_commitment),
    ruleCommitment: normalizeOptionalString(dto.rule_commitment),
    winnerQuotationId: normalizeOptionalString(dto.winner_quotation_id),
    frozenBidSet: normalizeOptionalString(dto.frozen_bid_set),
    proofRef: normalizeOptionalString(dto.proof_ref),
    escrowOutputIndex: normalizeSafeIntegerOrNull(dto.escrow_output_index),
    lastVerifiedAt: normalizeOptionalString(dto.last_verified_at),
    datumHash: normalizeOptionalString(dto.datum_hash),
    authorizationMode,
    isDemoAuthorized,
    isGenuineMidnightAuthorized,
    deadlineAt: dto.deadline_ms !== undefined
      ? normalizeDeadlineMs(dto.deadline_ms)
      : normalizeOptionalString(dto.deadline_at),
    lockTxId,
    lockExplorerUrl,
    releaseTxId,
    refundTxId,
    settlementKind,
    settlementTxId,
    settlementAt,
    settlementExplorerUrl,
    activeTxId,
    explorerUrl: safeBackendExplorerUrl,
    confirmations,
    minimumConfirmationsRequired: MIN_ESCROW_CONFIRMATIONS,
    hasRequiredSettlementConfirmations,
    canLock: canMutateUi && status === 'NOT_FOUND' && !lockTxId &&
      !settlementTxId && dto.can_lock === true,
    canRelease: canSettle && dto.can_release === true && dto.can_refund !== true,
    canRefund: canSettle && dto.can_refund === true && dto.can_release !== true,
    lockedAt,
    releasedAt,
    refundedAt,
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
