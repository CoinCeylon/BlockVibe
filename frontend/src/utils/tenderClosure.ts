import type { UserRole } from '../types/common'
import type { QuotationRecord } from '../types/quotation'
import type {
  Tender,
  TenderClosureChecklistItem,
  TenderClosureSummary,
  TenderClosureUiState,
  TenderPublicationStatus,
} from '../types/tender'

export interface EvaluateTenderClosureParams {
  tender: Tender | null | undefined
  quotations?: QuotationRecord[]
  publicationStatus?: TenderPublicationStatus | null
  isIntegrationMode: boolean
  isProcessing?: boolean
  activeRole?: UserRole | null
  activeOrganizationId?: string | null
  nowMs?: number
}

function resolveDeadlinePassed(
  tender: Tender,
  publicationStatus: TenderPublicationStatus | null | undefined,
  nowMs: number,
): boolean {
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

function resolveIntegrationClosureState(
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
    return 'closed'
  }

  const pubState = publicationStatus?.publicationState
  if (pubState === 'RECONCILIATION_REQUIRED' || pubState === 'INCONSISTENT') {
    return 'reconciliation_required'
  }
  if (pubState === 'FAILED' || pubState === 'EXPIRED') {
    return 'failed'
  }

  return 'waiting'
}

export function evaluateTenderClosureSummary(
  params: EvaluateTenderClosureParams,
): TenderClosureSummary | null {
  const { tender } = params
  if (!tender) return null

  const nowMs = params.nowMs ?? Date.now()
  const deadlinePassed = resolveDeadlinePassed(
    tender,
    params.publicationStatus,
    nowMs,
  )

  const orgMatches =
    !tender.buyerOrganizationId ||
    !params.activeOrganizationId ||
    tender.buyerOrganizationId === params.activeOrganizationId
  const isAuthorizedBuyer =
    params.activeRole === 'buyer' &&
    (!params.isIntegrationMode || (Boolean(params.activeOrganizationId) && orgMatches))

  if (params.isIntegrationMode) {
    const state = resolveIntegrationClosureState(tender, params.publicationStatus)
    const isPublished =
      tender.status === 'Open' ||
      tender.status === 'Closed' ||
      tender.status === 'Under Evaluation' ||
      tender.status === 'Awarded' ||
      tender.status === 'Completed'
    const hasRuleCommitment = Boolean(
      tender.ruleCommitment ?? params.publicationStatus?.ruleCommitment,
    )
    const hasUnresolvedPubOps =
      params.publicationStatus?.publicationState === 'PENDING' ||
      params.publicationStatus?.publicationState === 'RECONCILIATION_REQUIRED' ||
      params.publicationStatus?.publicationState === 'CONFIRMED_AWAITING_PUBLICATION'

    const checklist: TenderClosureChecklistItem[] = [
      {
        key: 'authorized_buyer',
        label: 'Authorized buyer & matching tender ownership',
        status: isAuthorizedBuyer ? 'passed' : 'blocked',
        detail: isAuthorizedBuyer
          ? 'Verified buyer organization owns this tender scope.'
          : 'Active buyer organization membership matching this tender is required.',
      },
      {
        key: 'published_revision',
        label: 'Published tender with matching rule revision & verified anchor',
        status: isPublished && hasRuleCommitment ? 'passed' : 'blocked',
        detail:
          isPublished && hasRuleCommitment
            ? `Published at revision v${tender.ruleVersion ?? 1} with rule commitment.`
            : 'Requires a published tender with verified rule commitment and Cardano anchor.',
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
        label: 'No existing frozen bid set',
        status: tender.frozenBidSet ? 'blocked' : 'passed',
        detail: tender.frozenBidSet
          ? 'A frozen bid set commitment is already recorded on the tender.'
          : 'No frozen bid set recorded yet.',
      },
      {
        key: 'no_unresolved_operations',
        label: 'No unresolved blockchain operations',
        status: hasUnresolvedPubOps ? 'blocked' : 'pending_api',
        detail: hasUnresolvedPubOps
          ? `Unresolved operation detected (${params.publicationStatus?.publicationState}).`
          : 'Full closure operation verification awaits buyer-facing closure endpoint confirmation.',
      },
      {
        key: 'accepted_bids_verified',
        label:
          'Accepted bid commitments, anchors, and submission sequences verified',
        status: 'pending_api',
        detail:
          'Pending confirmed buyer closure endpoint and frozen bid-set payload contract (docs/tender-closure.md).',
      },
    ]

    return {
      state,
      isSimulated: false,
      isIntegrationApiConfirmed: false,
      deadlinePassed,
      isEmptyTender: false,
      acceptedBidCount: null,
      excludedDraftCount: null,
      orderedSubmissionRefs: [],
      frozenBidSetCommitment: tender.frozenBidSet ?? null,
      canCloseInDemo: false,
      canEvaluate: false,
      closureBlockReason:
        'Buyer-facing tender closure API and frozen bid-set anchor are not yet confirmed on the backend (docs/tender-closure.md). Real closure actions remain disabled in Integration Mode.',
      evaluationBlockReason:
        'Tender closure and evaluation endpoints remain pending backend integration.',
      checklist,
    }
  }

  // Demo Mode deterministic evaluation of closure state
  const { accepted, excludedDraftCount } = getOrderedAcceptedDemoQuotations(
    tender.id,
    params.quotations ?? [],
  )
  const acceptedBidCount = tender.acceptedBidCount ?? accepted.length
  const effectiveExcludedDrafts = tender.excludedDraftCount ?? excludedDraftCount
  const isEmptyTender = acceptedBidCount === 0

  let state: TenderClosureUiState
  if (params.isProcessing) {
    state = 'processing'
  } else if (tender.closureState) {
    state = tender.closureState
  } else if (
    tender.progress.submissionClosed &&
    tender.status !== 'Open' &&
    tender.status !== 'Draft' &&
    tender.status !== 'Cancelled'
  ) {
    state = 'closed'
  } else {
    state = 'waiting'
  }

  const isPublishedDemo =
    tender.status !== 'Draft' && tender.status !== 'Cancelled'
  const hasExistingFrozenSet =
    Boolean(tender.frozenBidSet) || state === 'closed'
  const hasUnresolvedOps =
    state === 'reconciliation_required' || state === 'processing'

  const frozenBidSetCommitment =
    tender.frozenBidSet ??
    (state === 'closed'
      ? `DEMO-SIMULATED-FROZEN-SET-${tender.reference}-${acceptedBidCount}BIDS`
      : null)

  const checklist: TenderClosureChecklistItem[] = [
    {
      key: 'authorized_buyer',
      label: 'Authorized buyer & matching tender ownership',
      status: isAuthorizedBuyer ? 'passed' : 'blocked',
      detail: isAuthorizedBuyer
        ? `Authorized demo buyer (${tender.organizationName}).`
        : 'Requires authenticated Buyer demo role.',
    },
    {
      key: 'published_revision',
      label: 'Published tender with locked rule revision',
      status: isPublishedDemo ? 'passed' : 'blocked',
      detail: isPublishedDemo
        ? `Published (${tender.status}) with demo evaluation rules locked.`
        : `Tender must be published before closure (current status: ${tender.status}).`,
    },
    {
      key: 'deadline_reached',
      label: 'Submission deadline reached',
      status: deadlinePassed ? 'passed' : 'blocked',
      detail: deadlinePassed
        ? 'Submission deadline has passed — Demo closure is unlocked.'
        : 'Waiting for submission deadline. Demo closure stays disabled until deadline elapses.',
    },
    {
      key: 'no_existing_frozen_set',
      label: 'No existing frozen bid set',
      status: hasExistingFrozenSet ? 'blocked' : 'passed',
      detail: hasExistingFrozenSet
        ? 'Simulated frozen bid-set snapshot already exists.'
        : 'No existing frozen bid set.',
    },
    {
      key: 'no_unresolved_operations',
      label: 'No unresolved blockchain operations',
      status: hasUnresolvedOps ? 'blocked' : 'passed',
      detail:
        state === 'reconciliation_required'
          ? 'Simulated unresolved operation requires reconciliation before closure.'
          : state === 'processing'
            ? 'Demo closure snapshot processing in progress.'
            : 'No unresolved simulated operations.',
    },
    {
      key: 'accepted_bids_verified',
      label:
        'Accepted bids ordered by sequence (unsubmitted drafts excluded)',
      status: isPublishedDemo ? 'passed' : 'blocked',
      detail: isEmptyTender
        ? `0 accepted bids (${effectiveExcludedDrafts} draft excluded) — Empty Tender closure outcome.`
        : `${acceptedBidCount} accepted bid(s) ordered by submission sequence (${effectiveExcludedDrafts} unsubmitted draft(s) excluded).`,
    },
  ]

  let closureBlockReason: string | null = null
  if (!isAuthorizedBuyer) {
    closureBlockReason = 'Only authorized buyer accounts may close a tender.'
  } else if (!isPublishedDemo) {
    closureBlockReason = `${tender.status} tenders cannot enter closure.`
  } else if (state === 'closed') {
    closureBlockReason = 'Tender closure is already completed.'
  } else if (state === 'processing') {
    closureBlockReason = 'Tender closure snapshot is currently processing.'
  } else if (state === 'reconciliation_required') {
    closureBlockReason =
      'Unresolved operation requires reconciliation before closure can proceed.'
  } else if (!deadlinePassed) {
    closureBlockReason =
      'Closure is disabled until the submission deadline has passed.'
  }

  const canCloseInDemo =
    isAuthorizedBuyer &&
    tender.status === 'Open' &&
    deadlinePassed &&
    !hasExistingFrozenSet &&
    !hasUnresolvedOps &&
    (state === 'waiting' || state === 'failed')

  let evaluationBlockReason: string | null = null
  if (state !== 'closed') {
    evaluationBlockReason =
      'Evaluation is blocked until tender closure is completed.'
  } else if (isEmptyTender) {
    evaluationBlockReason =
      'Tender closed with 0 accepted bids (Empty Tender). Winner evaluation cannot run without accepted quotations.'
  }

  return {
    state,
    isSimulated: true,
    isIntegrationApiConfirmed: false,
    deadlinePassed,
    isEmptyTender,
    acceptedBidCount,
    excludedDraftCount: effectiveExcludedDrafts,
    orderedSubmissionRefs: accepted.map(
      (q, idx) =>
        `#${idx + 1} · ${q.submissionReference || q.quotationReference}`,
    ),
    frozenBidSetCommitment,
    canCloseInDemo,
    canEvaluate: state === 'closed' && !isEmptyTender && isPublishedDemo,
    closureBlockReason,
    evaluationBlockReason,
    checklist,
  }
}
