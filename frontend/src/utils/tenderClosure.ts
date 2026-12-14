import { isAppApiError } from '../services/api/apiErrors'
import type { UserRole } from '../types/common'
import type { QuotationRecord } from '../types/quotation'
import type {
  Tender,
  TenderClosureChecklistItem,
  TenderClosureStatus,
  TenderClosureSummary,
  TenderClosureUiState,
  TenderPublicationStatus,
} from '../types/tender'
import type {
  BackendClosureState,
  TenderCloseRequestDto,
  TenderClosureStatusResponseDto,
} from '../types/tenderApi'
import { isSafeHttpUrl, isValidCardanoTxHash } from './tenderMappers'

export const CLOSURE_REQUEST_TIMEOUT_MS = 120_000

const KNOWN_CLOSURE_STATES = new Set<BackendClosureState>([
  'NOT_READY',
  'READY',
  'PENDING',
  'RECONCILIATION_REQUIRED',
  'CLOSED',
  'NO_BIDS',
  'INCONSISTENT',
])

const CLOSABLE_INTEGRATION_STATES = new Set<BackendClosureState>([
  'READY',
  'PENDING',
  'RECONCILIATION_REQUIRED',
])

export function mapCloseTenderRequest(
  expectedRuleVersion: number,
): TenderCloseRequestDto {
  if (
    typeof expectedRuleVersion !== 'number' ||
    !Number.isInteger(expectedRuleVersion) ||
    expectedRuleVersion < 1 ||
    expectedRuleVersion > 2147483647
  ) {
    throw new Error(
      'Latest backend tender revision (rule_version) is required before closing.',
    )
  }

  return {
    expected_rule_version: expectedRuleVersion,
  }
}

export function normalizeBackendClosureState(
  rawState: string | null | undefined,
): TenderClosureUiState {
  const normalized =
    typeof rawState === 'string' ? rawState.trim().toUpperCase() : ''
  if (KNOWN_CLOSURE_STATES.has(normalized as BackendClosureState)) {
    return normalized as TenderClosureUiState
  }
  return 'INCONSISTENT'
}

export function mapClosureStatusDtoToDomain(
  dto: TenderClosureStatusResponseDto,
): TenderClosureStatus {
  const confirmations =
    typeof dto.confirmations === 'number' &&
    Number.isFinite(dto.confirmations) &&
    dto.confirmations >= 0
      ? Math.trunc(dto.confirmations)
      : null

  const acceptedBidCount =
    typeof dto.accepted_bid_count === 'number' &&
    Number.isInteger(dto.accepted_bid_count) &&
    dto.accepted_bid_count >= 0
      ? dto.accepted_bid_count
      : null

  return {
    tenderId: dto.tender_id,
    tenderStatus: dto.tender_status,
    ruleVersion: dto.rule_version,
    closureState: normalizeBackendClosureState(dto.closure_state),
    ruleCommitment: dto.rule_commitment ?? null,
    frozenBidSet: dto.frozen_bid_set ?? null,
    acceptedBidCount,
    cardanoTxId: dto.cardano_tx_id ?? null,
    confirmations,
    network: dto.network ?? null,
    explorerUrl: dto.explorer_url ?? null,
    submissionDeadline: dto.submission_deadline,
    closedAt: dto.closed_at ?? null,
    deadlinePassed: Boolean(dto.deadline_passed),
    isSimulated: false,
  }
}

export function shouldRefreshClosureAfterError(error: unknown): boolean {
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

export interface EvaluateTenderClosureParams {
  tender: Tender | null | undefined
  quotations?: QuotationRecord[]
  publicationStatus?: TenderPublicationStatus | null
  closureStatus?: TenderClosureStatus | null
  closureFlagEnabled?: boolean
  isLoadingStatus?: boolean
  isIntegrationMode: boolean
  isProcessing?: boolean
  activeRole?: UserRole | null
  activeOrganizationId?: string | null
  nowMs?: number
}

function resolveDeadlinePassed(
  tender: Tender,
  closureStatus: TenderClosureStatus | null | undefined,
  publicationStatus: TenderPublicationStatus | null | undefined,
  nowMs: number,
): boolean {
  if (closureStatus) {
    return closureStatus.deadlinePassed
  }
  if (publicationStatus) {
    return publicationStatus.deadlinePassed
  }
  const parsed = Date.parse(tender.submissionDeadline)
  if (Number.isNaN(parsed)) return false
  return parsed <= nowMs
}

function getOrderedAcceptedDemoQuotations(
  tenderId: string,
  quotations: QuotationRecord[],
): {
  accepted: QuotationRecord[]
  excludedDraftCount: number
} {
  const scoped = quotations.filter((q) => q.tenderId === tenderId)
  const accepted = scoped
    .filter((q) => q.status !== 'Draft' && q.status !== 'Withdrawn')
    .sort((a, b) => {
      const aMs = Date.parse(a.submittedAt || a.createdAt)
      const bMs = Date.parse(b.submittedAt || b.createdAt)
      if (!Number.isNaN(aMs) && !Number.isNaN(bMs) && aMs !== bMs) {
        return aMs - bMs
      }
      return a.quotationReference.localeCompare(b.quotationReference)
    })

  const excludedDraftCount = scoped.filter((q) => q.status === 'Draft').length
  return { accepted, excludedDraftCount }
}

function resolveIntegrationFallbackState(
  tender: Tender,
  publicationStatus: TenderPublicationStatus | null | undefined,
): TenderClosureUiState {
  if (
    tender.frozenBidSet ||
    tender.status === 'Closed' ||
    tender.status === 'Under Evaluation' ||
    tender.status === 'Awarded' ||
    tender.status === 'Completed'
  ) {
    return tender.acceptedBidCount === 0 ? 'NO_BIDS' : 'CLOSED'
  }

  const pubState = publicationStatus?.publicationState
  if (pubState === 'RECONCILIATION_REQUIRED') {
    return 'RECONCILIATION_REQUIRED'
  }
  if (pubState === 'INCONSISTENT' || pubState === 'FAILED') {
    return 'INCONSISTENT'
  }
  if (pubState === 'PENDING' || pubState === 'CONFIRMED_AWAITING_PUBLICATION') {
    return 'NOT_READY'
  }
  return 'NOT_READY'
}

export function evaluateTenderClosureSummary(
  params: EvaluateTenderClosureParams,
): TenderClosureSummary | null {
  const { tender } = params
  if (!tender) return null

  const nowMs = params.nowMs ?? Date.now()
  const closureStatus = params.closureStatus ?? null
  const deadlinePassed = resolveDeadlinePassed(
    tender,
    closureStatus,
    params.publicationStatus,
    nowMs,
  )

  const orgMatches =
    !tender.buyerOrganizationId ||
    !params.activeOrganizationId ||
    tender.buyerOrganizationId === params.activeOrganizationId
  const isAuthorizedBuyer =
    params.activeRole === 'buyer' &&
    (!params.isIntegrationMode ||
      (Boolean(params.activeOrganizationId) && orgMatches))

  if (params.isIntegrationMode) {
    const isEndpointEnabled = Boolean(params.closureFlagEnabled)
    const state: TenderClosureUiState = closureStatus
      ? closureStatus.closureState
      : resolveIntegrationFallbackState(tender, params.publicationStatus)

    const ruleVersion =
      closureStatus?.ruleVersion ?? tender.ruleVersion ?? null
    const ruleCommitment =
      closureStatus?.ruleCommitment ??
      tender.ruleCommitment ??
      params.publicationStatus?.ruleCommitment ??
      null
    const frozenBidSetCommitment =
      closureStatus?.frozenBidSet ?? tender.frozenBidSet ?? null
    const acceptedBidCount = closureStatus?.acceptedBidCount ?? null
    const closedAt = closureStatus?.closedAt ?? null
    const cardanoTxId =
      closureStatus && isValidCardanoTxHash(closureStatus.cardanoTxId)
        ? closureStatus.cardanoTxId
        : null
    const confirmations = closureStatus?.confirmations ?? null
    const network = closureStatus?.network ?? null
    const explorerUrl =
      closureStatus && isSafeHttpUrl(closureStatus.explorerUrl)
        ? closureStatus.explorerUrl
        : null
    const isEmptyTender = state === 'NO_BIDS' || acceptedBidCount === 0

    const isPublished =
      tender.status === 'Open' ||
      tender.status === 'Closed' ||
      tender.status === 'Under Evaluation' ||
      tender.status === 'Awarded' ||
      tender.status === 'Completed'
    const hasRuleCommitment = Boolean(ruleCommitment)
    const hasUnresolvedOps =
      state === 'PENDING' ||
      state === 'RECONCILIATION_REQUIRED' ||
      params.publicationStatus?.publicationState === 'PENDING' ||
      params.publicationStatus?.publicationState === 'RECONCILIATION_REQUIRED' ||
      params.publicationStatus?.publicationState ===
        'CONFIRMED_AWAITING_PUBLICATION'

    const checklist: TenderClosureChecklistItem[] = [
      {
        key: 'authorized_buyer',
        label: 'Authorized owning buyer organization',
        status: isAuthorizedBuyer ? 'passed' : 'blocked',
        detail: isAuthorizedBuyer
          ? 'Verified buyer organization owns this tender scope.'
          : 'Only the owning buyer organization may manage or execute closure.',
      },
      {
        key: 'published_revision',
        label: 'Published tender with rule revision & rule commitment',
        status: isPublished && hasRuleCommitment ? 'passed' : 'blocked',
        detail:
          isPublished && hasRuleCommitment
            ? `Published at rule revision v${ruleVersion ?? 1} with rule commitment.`
            : 'Requires a published tender with verified rule commitment.',
      },
      {
        key: 'deadline_reached',
        label: 'Submission deadline reached',
        status: deadlinePassed ? 'passed' : 'blocked',
        detail: deadlinePassed
          ? 'Submission deadline has elapsed.'
          : 'Submission window is still open; closure cannot begin before deadline.',
      },
      {
        key: 'no_existing_frozen_set',
        label: 'Frozen bid-set state',
        status: frozenBidSetCommitment
          ? state === 'CLOSED'
            ? 'passed'
            : 'blocked'
          : state === 'NO_BIDS'
            ? 'passed'
            : 'passed',
        detail: frozenBidSetCommitment
          ? 'Frozen bid-set commitment recorded on tender.'
          : state === 'NO_BIDS'
            ? 'Terminal NO_BIDS outcome with 0 accepted bids.'
            : 'No frozen bid set recorded yet.',
      },
      {
        key: 'no_unresolved_operations',
        label: 'No unresolved blockchain operations',
        status: hasUnresolvedOps
          ? 'blocked'
          : closureStatus
            ? 'passed'
            : 'pending_api',
        detail: hasUnresolvedOps
          ? `Operation state "${state}" requires confirmation or reconciliation.`
          : closureStatus
            ? 'No blocking unresolved operations reported.'
            : 'Closure endpoint gated by VITE_ENABLE_TENDER_CLOSURE=false.',
      },
      {
        key: 'accepted_bids_verified',
        label:
          'All accepted bids included prior to eligibility filtering',
        status: closureStatus
          ? state === 'CLOSED' || state === 'NO_BIDS' || state === 'READY'
            ? 'passed'
            : 'blocked'
          : 'pending_api',
        detail: closureStatus
          ? acceptedBidCount !== null
            ? `${acceptedBidCount} accepted bid(s) accounted for in closure status.`
            : 'Accepted bid count not yet populated (Null).'
          : 'Real closure endpoint disabled by VITE_ENABLE_TENDER_CLOSURE=false pending coordinated integration approval.',
      },
    ]

    let closureBlockReason: string | null = null
    if (!isEndpointEnabled) {
      closureBlockReason =
        'Confirmed tender closure endpoints (POST /tenders/{id}/close, GET /tenders/{id}/closure) remain disabled by default (VITE_ENABLE_TENDER_CLOSURE=false) until coordinated integration approval.'
    } else if (!isAuthorizedBuyer) {
      closureBlockReason =
        'Only the authorized owning buyer organization may execute tender closure.'
    } else if (params.isLoadingStatus) {
      closureBlockReason = 'Loading latest tender closure status...'
    } else if (!closureStatus) {
      closureBlockReason =
        'Refresh closure status from GET /tenders/{tender_id}/closure before closing.'
    } else if (ruleVersion === null || ruleVersion < 1) {
      closureBlockReason =
        'Valid backend rule_version is required before executing closure.'
    } else if (state === 'CLOSED') {
      closureBlockReason = 'Tender closure is already completed (CLOSED).'
    } else if (state === 'NO_BIDS') {
      closureBlockReason =
        'Tender reached terminal NO_BIDS state (0 accepted bids). No further closure action applies.'
    } else if (state === 'NOT_READY') {
      closureBlockReason =
        'Tender is not ready for closure yet (deadline or prerequisites not met).'
    } else if (state === 'INCONSISTENT') {
      closureBlockReason =
        'Closure records are INCONSISTENT and require backend inspection.'
    } else if (!CLOSABLE_INTEGRATION_STATES.has(state)) {
      closureBlockReason = `Closure state "${state}" does not allow closing.`
    }

    const canClose =
      isEndpointEnabled &&
      isAuthorizedBuyer &&
      !params.isLoadingStatus &&
      Boolean(closureStatus) &&
      ruleVersion !== null &&
      ruleVersion >= 1 &&
      CLOSABLE_INTEGRATION_STATES.has(state)

    // Backend evaluation endpoint remains unconfirmed; evaluation UI gated strictly until CLOSED.
    const evaluationBlockReason =
      state === 'NO_BIDS'
        ? 'Terminal NO_BIDS outcome: 0 accepted bids. Winner evaluation, award, and escrow cannot proceed.'
        : state !== 'CLOSED'
          ? 'Evaluation is permitted only after tender closure reaches CLOSED.'
          : 'Authoritative backend evaluation endpoints remain pending confirmation.'

    return {
      state,
      isSimulated: false,
      isEndpointEnabled,
      deadlinePassed,
      isEmptyTender,
      ruleVersion,
      ruleCommitment,
      acceptedBidCount,
      excludedDraftCount: null,
      orderedSubmissionRefs: [],
      frozenBidSetCommitment,
      cardanoTxId,
      confirmations,
      network,
      explorerUrl,
      closedAt,
      canClose,
      isResumableState:
        state === 'PENDING' || state === 'RECONCILIATION_REQUIRED',
      isRecoveryRequired: state === 'RECONCILIATION_REQUIRED',
      canEvaluate: false,
      closureBlockReason,
      evaluationBlockReason,
      checklist,
    }
  }

  // Demo Mode: clearly labelled simulated closure state & counts (real endpoints disabled).
  const { accepted, excludedDraftCount } = getOrderedAcceptedDemoQuotations(
    tender.id,
    params.quotations ?? [],
  )
  const acceptedBidCount = tender.acceptedBidCount ?? accepted.length
  const effectiveExcludedDrafts =
    tender.excludedDraftCount ?? excludedDraftCount
  const isEmptyTender = acceptedBidCount === 0

  let state: TenderClosureUiState
  if (params.isProcessing) {
    state = 'PENDING'
  } else if (tender.closureState) {
    state = tender.closureState
  } else if (
    tender.progress.submissionClosed &&
    tender.status !== 'Open' &&
    tender.status !== 'Draft' &&
    tender.status !== 'Cancelled'
  ) {
    state = isEmptyTender ? 'NO_BIDS' : 'CLOSED'
  } else {
    state = deadlinePassed && tender.status === 'Open' ? 'READY' : 'NOT_READY'
  }

  const isPublishedDemo =
    tender.status !== 'Draft' && tender.status !== 'Cancelled'
  const hasExistingFrozenSet = Boolean(tender.frozenBidSet) || state === 'CLOSED'
  const hasUnresolvedOps =
    state === 'RECONCILIATION_REQUIRED' || state === 'PENDING'

  const frozenBidSetCommitment =
    tender.frozenBidSet ??
    (state === 'CLOSED'
      ? `DEMO-SIMULATED-FROZEN-SET-${tender.reference}-${acceptedBidCount}BIDS`
      : null)

  const checklist: TenderClosureChecklistItem[] = [
    {
      key: 'authorized_buyer',
      label: 'Authorized owning buyer organization',
      status: isAuthorizedBuyer ? 'passed' : 'blocked',
      detail: isAuthorizedBuyer
        ? `Authorized demo buyer (${tender.organizationName}).`
        : 'Requires authenticated Buyer role.',
    },
    {
      key: 'published_revision',
      label: 'Published tender with locked rule revision',
      status: isPublishedDemo ? 'passed' : 'blocked',
      detail: isPublishedDemo
        ? `Published (${tender.status}) at revision v${tender.ruleVersion ?? 1} (Simulated).`
        : `Tender must be published before closure (current status: ${tender.status}).`,
    },
    {
      key: 'deadline_reached',
      label: 'Submission deadline reached',
      status: deadlinePassed ? 'passed' : 'blocked',
      detail: deadlinePassed
        ? 'Submission deadline has passed â€” Demo closure is unlocked.'
        : 'Waiting for submission deadline. Demo closure stays disabled until deadline elapses.',
    },
    {
      key: 'no_existing_frozen_set',
      label: 'No existing frozen bid set',
      status: hasExistingFrozenSet ? 'blocked' : 'passed',
      detail: hasExistingFrozenSet
        ? 'Simulated frozen bid-set snapshot already exists.'
        : state === 'NO_BIDS'
          ? 'Terminal NO_BIDS outcome â€” no frozen bid set required.'
          : 'No existing frozen bid set.',
    },
    {
      key: 'no_unresolved_operations',
      label: 'No unresolved blockchain operations',
      status: hasUnresolvedOps ? 'blocked' : 'passed',
      detail:
        state === 'RECONCILIATION_REQUIRED'
          ? 'Simulated unresolved operation requires reconciliation before closure.'
          : state === 'PENDING'
            ? 'Demo closure snapshot processing in progress.'
            : 'No unresolved simulated operations.',
    },
    {
      key: 'accepted_bids_verified',
      label:
        'All accepted bids included regardless of eligibility (drafts excluded)',
      status: isPublishedDemo ? 'passed' : 'blocked',
      detail: isEmptyTender
        ? `0 accepted bids (${effectiveExcludedDrafts} draft excluded) â€” terminal NO_BIDS outcome.`
        : `${acceptedBidCount} accepted bid(s) ordered by submission sequence (${effectiveExcludedDrafts} unsubmitted draft(s) excluded).`,
    },
  ]

  let closureBlockReason: string | null = null
  if (!isAuthorizedBuyer) {
    closureBlockReason = 'Only authorized buyer accounts may close a tender.'
  } else if (!isPublishedDemo) {
    closureBlockReason = `${tender.status} tenders cannot enter closure.`
  } else if (state === 'CLOSED') {
    closureBlockReason = 'Tender closure is already completed (CLOSED).'
  } else if (state === 'NO_BIDS') {
    closureBlockReason =
      'Tender closed in terminal NO_BIDS state (0 accepted bids). No winner, award, or escrow allowed.'
  } else if (state === 'PENDING') {
    closureBlockReason = 'Tender closure snapshot is currently PENDING.'
  } else if (state === 'RECONCILIATION_REQUIRED') {
    closureBlockReason =
      'Unresolved operation requires reconciliation before closure can proceed.'
  } else if (!deadlinePassed) {
    closureBlockReason =
      'Closure is disabled until the submission deadline has passed.'
  }

  const canClose =
    isAuthorizedBuyer &&
    tender.status === 'Open' &&
    deadlinePassed &&
    !hasExistingFrozenSet &&
    !hasUnresolvedOps &&
    (state === 'READY' || state === 'INCONSISTENT')

  let evaluationBlockReason: string | null = null
  if (state === 'NO_BIDS' || (state === 'CLOSED' && isEmptyTender)) {
    evaluationBlockReason =
      'Terminal NO_BIDS outcome: 0 accepted bids. Winner evaluation, contract award, and escrow are permanently disabled.'
  } else if (state !== 'CLOSED') {
    evaluationBlockReason =
      'Evaluation is permitted only after tender closure reaches CLOSED.'
  }

  return {
    state,
    isSimulated: true,
    isEndpointEnabled: false,
    deadlinePassed,
    isEmptyTender,
    ruleVersion: tender.ruleVersion ?? 1,
    ruleCommitment: tender.ruleCommitment ?? null,
    acceptedBidCount,
    excludedDraftCount: effectiveExcludedDrafts,
    orderedSubmissionRefs: accepted.map(
      (q, idx) =>
        `#${idx + 1} Â· ${q.submissionReference || q.quotationReference}`,
    ),
    frozenBidSetCommitment,
    cardanoTxId: null,
    confirmations: null,
    network: 'Demo Mode (Simulated)',
    explorerUrl: null,
    closedAt: tender.closureUpdatedAt ?? null,
    canClose,
    isResumableState: false,
    isRecoveryRequired: state === 'RECONCILIATION_REQUIRED',
    canEvaluate: state === 'CLOSED' && !isEmptyTender && isPublishedDemo,
    closureBlockReason,
    evaluationBlockReason,
    checklist,
  }
}

