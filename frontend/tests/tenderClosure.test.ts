import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { INITIAL_MOCK_ANALYSIS_RESULTS } from '../src/data/mockAnalysisResults'
import { INITIAL_MOCK_QUOTATIONS } from '../src/data/mockQuotations'
import { INITIAL_MOCK_TENDERS } from '../src/data/mockTenders'
import {
  INITIAL_INTEGRITY_RECORDS,
  INITIAL_VERIFICATION_REQUIREMENTS,
} from '../src/data/mockVerifications'
import type { Tender } from '../src/types/tender'
import { evaluateTenderSubmissions } from '../src/utils/evaluationEngine'
import { evaluateTenderClosureSummary } from '../src/utils/tenderClosure'

const FT001 = INITIAL_MOCK_TENDERS.find((t) => t.reference === 'FT-2026-001')!
const FT008 = INITIAL_MOCK_TENDERS.find((t) => t.reference === 'FT-2026-008')!

describe('Tender Closure Readiness, State Transitions & Evaluation Gating', () => {
  it('disables Demo closure before submission deadline and unlocks only after deadline elapses', () => {
    const beforeDeadlineMs = Date.parse('2026-12-12T10:00:00Z')
    const afterDeadlineMs = Date.parse('2026-12-20T10:00:00Z')
    const quotes = INITIAL_MOCK_QUOTATIONS.filter((q) => q.tenderId === FT001.id)

    const preDeadline = evaluateTenderClosureSummary({
      tender: FT001,
      quotations: quotes,
      isIntegrationMode: false,
      activeRole: 'buyer',
      nowMs: beforeDeadlineMs,
    })
    assert.ok(preDeadline)
    assert.equal(preDeadline.state, 'waiting')
    assert.equal(preDeadline.deadlinePassed, false)
    assert.equal(preDeadline.canCloseInDemo, false)
    assert.equal(preDeadline.canEvaluate, false)
    assert.equal(preDeadline.isSimulated, true)
    assert.equal(
      preDeadline.checklist.find((c) => c.key === 'deadline_reached')?.status,
      'blocked',
    )

    const postDeadline = evaluateTenderClosureSummary({
      tender: FT001,
      quotations: quotes,
      isIntegrationMode: false,
      activeRole: 'buyer',
      nowMs: afterDeadlineMs,
    })
    assert.ok(postDeadline)
    assert.equal(postDeadline.state, 'waiting')
    assert.equal(postDeadline.deadlinePassed, true)
    assert.equal(postDeadline.canCloseInDemo, true)
    assert.equal(postDeadline.canEvaluate, false)
    assert.equal(postDeadline.acceptedBidCount, quotes.length)
    assert.equal(postDeadline.frozenBidSetCommitment, null)
  })

  it('supports processing, reconciliation_required, failed, and closed states with ordered snapshot and excludes drafts', () => {
    const afterDeadlineMs = Date.parse('2026-12-20T10:00:00Z')
    const baseQuotes = INITIAL_MOCK_QUOTATIONS.filter(
      (q) => q.tenderId === FT001.id,
    )
    const quotesWithDraftAndWithdrawn = [
      ...baseQuotes,
      {
        ...baseQuotes[0],
        id: 'quot-draft-excluded',
        quotationReference: 'QT-DRAFT-EXCL',
        status: 'Draft' as const,
      },
      {
        ...baseQuotes[0],
        id: 'quot-withdrawn-excluded',
        quotationReference: 'QT-WITHDRAWN-EXCL',
        status: 'Withdrawn' as const,
      },
    ]

    const processingSummary = evaluateTenderClosureSummary({
      tender: FT001,
      quotations: quotesWithDraftAndWithdrawn,
      isIntegrationMode: false,
      isProcessing: true,
      activeRole: 'buyer',
      nowMs: afterDeadlineMs,
    })
    assert.equal(processingSummary?.state, 'processing')
    assert.equal(processingSummary?.canCloseInDemo, false)
    assert.equal(processingSummary?.canEvaluate, false)
    assert.equal(
      processingSummary?.checklist.find(
        (c) => c.key === 'no_unresolved_operations',
      )?.status,
      'blocked',
    )

    const reconSummary = evaluateTenderClosureSummary({
      tender: { ...FT001, closureState: 'reconciliation_required' },
      quotations: quotesWithDraftAndWithdrawn,
      isIntegrationMode: false,
      activeRole: 'buyer',
      nowMs: afterDeadlineMs,
    })
    assert.equal(reconSummary?.state, 'reconciliation_required')
    assert.equal(reconSummary?.canCloseInDemo, false)
    assert.equal(reconSummary?.canEvaluate, false)

    const failedSummary = evaluateTenderClosureSummary({
      tender: { ...FT001, closureState: 'failed' },
      quotations: quotesWithDraftAndWithdrawn,
      isIntegrationMode: false,
      activeRole: 'buyer',
      nowMs: afterDeadlineMs,
    })
    assert.equal(failedSummary?.state, 'failed')
    assert.equal(failedSummary?.canCloseInDemo, true)
    assert.equal(failedSummary?.canEvaluate, false)

    const closedSummary = evaluateTenderClosureSummary({
      tender: {
        ...FT001,
        status: 'Closed',
        closureState: 'closed',
        progress: { ...FT001.progress, submissionClosed: true },
      },
      quotations: quotesWithDraftAndWithdrawn,
      isIntegrationMode: false,
      activeRole: 'buyer',
      nowMs: afterDeadlineMs,
    })
    assert.ok(closedSummary)
    assert.equal(closedSummary.state, 'closed')
    assert.equal(closedSummary.acceptedBidCount, baseQuotes.length)
    assert.equal(closedSummary.excludedDraftCount, 1)
    assert.equal(
      closedSummary.orderedSubmissionRefs.length,
      baseQuotes.length,
    )
    assert.match(
      closedSummary.frozenBidSetCommitment ?? '',
      /^DEMO-SIMULATED-FROZEN-SET-/,
    )
    assert.equal(closedSummary.canEvaluate, true)
  })

  it('handles empty closed tenders with 0 accepted bids and keeps evaluation blocked', () => {
    assert.ok(FT008, 'FT-2026-008 empty post-deadline fixture must exist')
    const afterDeadlineMs = Date.parse('2026-12-12T10:00:00Z')

    const waitingEmpty = evaluateTenderClosureSummary({
      tender: FT008,
      quotations: [],
      isIntegrationMode: false,
      activeRole: 'buyer',
      nowMs: afterDeadlineMs,
    })
    assert.equal(waitingEmpty?.deadlinePassed, true)
    assert.equal(waitingEmpty?.isEmptyTender, true)
    assert.equal(waitingEmpty?.acceptedBidCount, 0)
    assert.equal(waitingEmpty?.canCloseInDemo, true)
    assert.equal(waitingEmpty?.canEvaluate, false)

    const closedEmpty = evaluateTenderClosureSummary({
      tender: {
        ...FT008,
        status: 'Closed',
        closureState: 'closed',
        progress: { ...FT008.progress, submissionClosed: true },
      },
      quotations: [],
      isIntegrationMode: false,
      activeRole: 'buyer',
      nowMs: afterDeadlineMs,
    })
    assert.equal(closedEmpty?.state, 'closed')
    assert.equal(closedEmpty?.isEmptyTender, true)
    assert.equal(closedEmpty?.acceptedBidCount, 0)
    assert.equal(closedEmpty?.canEvaluate, false)
    assert.match(
      closedEmpty?.evaluationBlockReason ?? '',
      /0 accepted bids/i,
    )
  })

  it('prevents evaluation in evaluationEngine until closureState is closed', () => {
    const quotes = INITIAL_MOCK_QUOTATIONS.filter(
      (q) => q.tenderId === FT001.id,
    ).map((q) => ({ ...q, isSealedPreDeadline: false }))

    for (const incompleteState of [
      'waiting',
      'processing',
      'reconciliation_required',
      'failed',
    ] as const) {
      const blockedEval = evaluateTenderSubmissions({
        tender: {
          ...FT001,
          status: 'Closed',
          closureState: incompleteState,
          progress: { ...FT001.progress, submissionClosed: true },
        },
        quotations: quotes,
        analysisRecords: INITIAL_MOCK_ANALYSIS_RESULTS,
        verificationRequirements: INITIAL_VERIFICATION_REQUIREMENTS,
        integrityRecords: INITIAL_INTEGRITY_RECORDS,
        auditTrail: [],
        reviewerIdentity: 'Test Buyer',
      })
      assert.equal(blockedEval.isPreDeadlineLocked, true)
      assert.equal(blockedEval.readiness.submissionClosed, false)
    }
  })

  it('keeps real closure disabled and avoids fabricating counts or frozen commitments in Integration Mode', () => {
    const integrationTender: Tender = {
      ...FT001,
      id: 'backend-tender-uuid-001',
      buyerOrganizationId: 'buyer-org-001',
      ruleVersion: 1,
      ruleCommitment: `0x${'a'.repeat(64)}`,
      frozenBidSet: null,
    }

    const integrationSummary = evaluateTenderClosureSummary({
      tender: integrationTender,
      quotations: INITIAL_MOCK_QUOTATIONS, // must not leak into Integration Mode counts
      isIntegrationMode: true,
      activeRole: 'buyer',
      activeOrganizationId: 'buyer-org-001',
      nowMs: Date.parse('2026-12-20T10:00:00Z'),
    })
    assert.ok(integrationSummary)
    assert.equal(integrationSummary.isSimulated, false)
    assert.equal(integrationSummary.isIntegrationApiConfirmed, false)
    assert.equal(integrationSummary.canCloseInDemo, false)
    assert.equal(integrationSummary.canEvaluate, false)
    assert.equal(integrationSummary.acceptedBidCount, null)
    assert.equal(integrationSummary.frozenBidSetCommitment, null)
    assert.equal(
      integrationSummary.checklist.find((c) => c.key === 'accepted_bids_verified')
        ?.status,
      'pending_api',
    )
  })
})
