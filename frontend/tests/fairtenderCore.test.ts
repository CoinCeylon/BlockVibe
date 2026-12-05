import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { INITIAL_MOCK_ANALYSIS_RESULTS } from '../src/data/mockAnalysisResults'
import {
  createAwaitingPreparationDelivery,
  INITIAL_MOCK_DELIVERIES,
} from '../src/data/mockDeliveries'
import { INITIAL_MOCK_ESCROWS } from '../src/data/mockEscrows'
import { INITIAL_MOCK_QUOTATIONS } from '../src/data/mockQuotations'
import { INITIAL_MOCK_TENDERS } from '../src/data/mockTenders'
import {
  INITIAL_INTEGRITY_RECORDS,
  INITIAL_VERIFICATION_REQUIREMENTS,
} from '../src/data/mockVerifications'
import {
  canCreateDeliveryForContract,
  canStartInspection,
  canSubmitDelivery,
  canTransitionDelivery,
} from '../src/utils/deliveryStateMachine'
import {
  hasPartialDeliveryQuantity,
  validateDeliveredItemsStep,
} from '../src/utils/deliveryValidation'
import {
  canFundEscrow,
  canOpenDispute,
  canReleaseEscrow,
  canRequestRefund,
  canTransitionEscrow,
} from '../src/utils/escrowStateMachine'
import { evaluateTenderSubmissions } from '../src/utils/evaluationEngine'
import {
  createDefaultInspectionChecks,
  evaluateInspectionCompletion,
} from '../src/utils/inspectionValidator'
import { sanitizeCsvCell } from '../src/utils/reportExport'
import { matchTenderRequirements } from '../src/utils/requirementMatcher'
import { getExplorerTransactionUrl } from '../src/utils/transactionFormatters'

function buildReadyEvaluationInputsForFt001() {
  const baseTender = INITIAL_MOCK_TENDERS.find(
    (t) => t.reference === 'FT-2026-001',
  )
  assert.ok(baseTender, 'FT-2026-001 tender fixture must exist')

  const closedTender = {
    ...baseTender,
    status: 'Closed' as const,
    progress: { ...baseTender.progress, submissionClosed: true },
  }

  const quotations = INITIAL_MOCK_QUOTATIONS.filter(
    (q) => q.tenderId === closedTender.id,
  ).map((q) => ({
    ...q,
    isSealedPreDeadline: false,
    status: 'Under Review' as const,
  }))

  const analysisRecords = INITIAL_MOCK_ANALYSIS_RESULTS.filter(
    (a) => a.tenderId === closedTender.id,
  ).map((a) => ({
    ...a,
    status: 'Review Completed' as const,
  }))

  const verifications = INITIAL_VERIFICATION_REQUIREMENTS.filter(
    (v) => v.tenderId === closedTender.id,
  ).map((v) => ({
    ...v,
    status: 'Verified' as const,
  }))

  const integrity = INITIAL_INTEGRITY_RECORDS.filter(
    (i) => i.tenderId === closedTender.id,
  ).map((i) => ({
    ...i,
    integrityStatus: 'Intact (Local Hash Match)' as const,
  }))

  return {
    closedTender,
    quotations,
    analysisRecords,
    verifications,
    integrity,
  }
}

describe('FairTender Core Procurement & State Machine Suites', () => {
  it('ranks FT-2026-001 dynamically and selects LankaTech Solutions (LKR 2,100,000) over cheaper non-compliant QT-2026-003', () => {
    const {
      closedTender,
      quotations,
      analysisRecords,
      verifications,
      integrity,
    } = buildReadyEvaluationInputsForFt001()

    const result = evaluateTenderSubmissions({
      tender: closedTender,
      quotations,
      analysisRecords,
      verificationRequirements: verifications,
      integrityRecords: integrity,
      auditTrail: [],
      reviewerIdentity: 'Test Evaluator',
    })

    assert.equal(result.isPreDeadlineLocked, false)
    assert.equal(result.isReadyToAward, true)
    assert.equal(result.recommendedQuotationId, 'quot-001-2')
    assert.equal(result.recommendedAmountLkr, 2100000)

    const rank1 = result.rows.find((r) => r.quotationReference === 'QT-2026-002')
    const rank2 = result.rows.find((r) => r.quotationReference === 'QT-2026-004')
    const cheaperDisq = result.rows.find(
      (r) => r.quotationReference === 'QT-2026-003',
    )
    const lateDeliveryDisq = result.rows.find(
      (r) => r.quotationReference === 'QT-2026-005',
    )

    assert.equal(rank1?.finalStatus, 'Qualified')
    assert.equal(rank1?.rank, 1)
    assert.equal(rank2?.finalStatus, 'Qualified')
    assert.equal(rank2?.rank, 2)
    assert.equal(cheaperDisq?.finalStatus, 'Disqualified')
    assert.equal(cheaperDisq?.warrantyCompliance, 'Failed')
    assert.equal(lateDeliveryDisq?.finalStatus, 'Disqualified')
    assert.equal(lateDeliveryDisq?.deliveryCompliance, 'Failed')
  })

  it('disqualifies a supplier when mandatory verification fails or tampering is detected', () => {
    const {
      closedTender,
      quotations,
      analysisRecords,
      verifications,
      integrity,
    } = buildReadyEvaluationInputsForFt001()

    const failedVerificationList = verifications.map((v) =>
      v.quotationId === 'quot-001-2' ? { ...v, status: 'Failed' as const } : v,
    )

    const resultWithFailedVerification = evaluateTenderSubmissions({
      tender: closedTender,
      quotations,
      analysisRecords,
      verificationRequirements: failedVerificationList,
      integrityRecords: integrity,
      auditTrail: [],
      reviewerIdentity: 'Test Evaluator',
    })

    const supplierB = resultWithFailedVerification.rows.find(
      (r) => r.quotationId === 'quot-001-2',
    )
    assert.equal(supplierB?.finalStatus, 'Disqualified')
    assert.equal(resultWithFailedVerification.recommendedQuotationId, 'quot-001-4')

    const tamperedIntegrity = integrity.map((i) =>
      i.quotationId === 'quot-001-4'
        ? {
            ...i,
            integrityStatus: 'Tampering Detected (Local Mismatch)' as const,
          }
        : i,
    )

    const resultWithTampering = evaluateTenderSubmissions({
      tender: closedTender,
      quotations,
      analysisRecords,
      verificationRequirements: verifications,
      integrityRecords: tamperedIntegrity,
      auditTrail: [],
      reviewerIdentity: 'Test Evaluator',
    })

    const supplierD = resultWithTampering.rows.find(
      (r) => r.quotationId === 'quot-001-4',
    )
    assert.equal(supplierD?.finalStatus, 'Disqualified')
    assert.equal(supplierD?.quotationIntegrityStatus, 'Failed')
  })

  it('detects price ties cleanly and blocks award when AI review is pending', () => {
    const {
      closedTender,
      quotations,
      analysisRecords,
      verifications,
      integrity,
    } = buildReadyEvaluationInputsForFt001()

    const tiedQuotations = quotations.map((q) =>
      q.id === 'quot-001-4'
        ? { ...q, pricing: { ...q.pricing, totalAmount: 2100000 } }
        : q,
    )
    const tiedAnalyses = analysisRecords.map((a) =>
      a.quotationId === 'quot-001-4'
        ? {
            ...a,
            extractedFields: a.extractedFields.map((f) =>
              f.key === 'totalPrice'
                ? {
                    ...f,
                    originalExtractedValue: 2100000,
                    reviewedValue: 2100000,
                  }
                : f,
            ),
          }
        : a,
    )

    const tiedResult = evaluateTenderSubmissions({
      tender: closedTender,
      quotations: tiedQuotations,
      analysisRecords: tiedAnalyses,
      verificationRequirements: verifications,
      integrityRecords: integrity,
      auditTrail: [],
      reviewerIdentity: 'Test Evaluator',
    })

    assert.equal(tiedResult.hasTieRequiringResolution, true)
    assert.equal(tiedResult.isReadyToAward, false)

    const unreviewedAnalyses = analysisRecords.map((a) => ({
      ...a,
      status: 'Review Required' as const,
    }))
    const unreviewedResult = evaluateTenderSubmissions({
      tender: closedTender,
      quotations,
      analysisRecords: unreviewedAnalyses,
      verificationRequirements: verifications,
      integrityRecords: integrity,
      auditTrail: [],
      reviewerIdentity: 'Test Evaluator',
    })
    assert.equal(unreviewedResult.readiness.documentsReviewed, false)
    assert.equal(unreviewedResult.isReadyToAward, false)
  })

  it('matches tender requirements accurately in requirementMatcher', () => {
    const { closedTender, quotations, analysisRecords } =
      buildReadyEvaluationInputsForFt001()
    const quoteB = quotations.find((q) => q.id === 'quot-001-2')!
    const quoteC = quotations.find((q) => q.id === 'quot-001-3')!
    const analysisB = analysisRecords.find((a) => a.quotationId === quoteB.id)
    const analysisC = analysisRecords.find((a) => a.quotationId === quoteC.id)

    const matchesB = matchTenderRequirements(
      closedTender,
      analysisB?.extractedFields ?? [],
      quoteB,
    )
    const matchesC = matchTenderRequirements(
      closedTender,
      analysisC?.extractedFields ?? [],
      quoteC,
    )

    assert.ok(matchesB.length > 0)
    const warrantyMatchB = matchesB.find((m) =>
      m.requirementName.includes('Warranty'),
    )
    assert.equal(warrantyMatchB?.status, 'Meets Requirement')
    const warrantyMismatchC = matchesC.find((m) =>
      m.requirementName.includes('Warranty'),
    )
    assert.equal(warrantyMismatchC?.status, 'Does Not Meet Requirement')
  })

  it('enforces escrow state machine guards against duplicate funding, premature release, disputes, and post-release refunds', () => {
    const base = {
      ...INITIAL_MOCK_ESCROWS[0],
      id: 'esc-test',
      status: 'Awaiting Funding' as const,
      fundedAt: null,
      releasedAt: null,
      refundedAt: null,
      deliveryStatus: 'Not Confirmed' as const,
      deliveryConfirmedAt: null,
      deliveryConfirmationSource: null,
      dispute: {
        isDisputed: false,
        reason: null,
        openedByRole: null,
        openedAt: null,
        resolutionNote: null,
      },
      refundEligibility: {
        eligible: false,
        reason: 'Must be funded first',
        deadlineAt: null,
      },
    }

    assert.equal(canFundEscrow(base).allowed, true)
    assert.equal(canReleaseEscrow(base).allowed, false)
    assert.equal(canRequestRefund(base).allowed, false)

    const fundedWithoutDelivery = {
      ...base,
      status: 'Funded' as const,
      fundedAt: '2026-11-30T10:00:00Z',
      refundEligibility: { eligible: true, reason: 'Eligible', deadlineAt: null },
    }
    assert.equal(canFundEscrow(fundedWithoutDelivery).allowed, false)
    assert.equal(canReleaseEscrow(fundedWithoutDelivery).allowed, false)
    assert.equal(canRequestRefund(fundedWithoutDelivery).allowed, true)

    const disputedEscrow = {
      ...fundedWithoutDelivery,
      status: 'Disputed' as const,
      deliveryStatus: 'Confirmed' as const,
      dispute: {
        isDisputed: true,
        reason: 'Specification mismatch',
        openedByRole: 'buyer' as const,
        openedAt: '2026-11-30T10:05:00Z',
        resolutionNote: null,
      },
    }
    assert.equal(canReleaseEscrow(disputedEscrow).allowed, false)

    const readyToRelease = {
      ...fundedWithoutDelivery,
      status: 'Delivery Confirmed' as const,
      deliveryStatus: 'Confirmed' as const,
      deliveryConfirmedAt: '2026-11-30T10:10:00Z',
    }
    assert.equal(canReleaseEscrow(readyToRelease).allowed, true)
    assert.equal(canTransitionEscrow('Released', 'Refund Pending'), false)
    assert.equal(canOpenDispute(INITIAL_MOCK_ESCROWS[0]).allowed, false)
    assert.equal(canReleaseEscrow(INITIAL_MOCK_ESCROWS[0]).allowed, false)
    assert.equal(canRequestRefund(INITIAL_MOCK_ESCROWS[0]).allowed, false)
  })

  it('enforces delivery transitions, partial quantity detection, and mandatory inspection acceptance gating', () => {
    assert.equal(canCreateDeliveryForContract('Open').allowed, false)
    assert.equal(canCreateDeliveryForContract('Awarded').allowed, true)
    assert.equal(canTransitionDelivery('Accepted', 'Rejected'), false)
    assert.equal(canTransitionDelivery('Rejected', 'Submitted'), true)

    const tender = INITIAL_MOCK_TENDERS.find((t) => t.reference === 'FT-2026-001')!
    const quoteB = INITIAL_MOCK_QUOTATIONS.find((q) => q.id === 'quot-001-2')!
    const draftDelivery = createAwaitingPreparationDelivery({
      tender,
      winningQuote: quoteB,
      escrow: null,
      awardedAt: '2026-11-30T09:00:00Z',
    })

    assert.equal(canSubmitDelivery(draftDelivery).allowed, true)
    assert.equal(hasPartialDeliveryQuantity(draftDelivery.items), false)

    const partialItems = draftDelivery.items.map((item) => ({
      ...item,
      deliveredQuantity: 18,
    }))
    assert.equal(hasPartialDeliveryQuantity(partialItems), true)
    assert.deepEqual(validateDeliveredItemsStep(partialItems), {})

    const awaitingInspection = {
      ...draftDelivery,
      status: 'Under Inspection' as const,
      submittedAt: '2026-11-30T09:30:00Z',
    }
    assert.equal(canSubmitDelivery(awaitingInspection).allowed, false)
    assert.equal(canStartInspection(awaitingInspection).allowed, true)

    const checks = createDefaultInspectionChecks(awaitingInspection)
    const uninspected = {
      id: 'insp-test',
      deliveryId: awaitingInspection.id,
      deliveryReference: awaitingInspection.deliveryReference,
      contractReference: awaitingInspection.contractReference,
      tenderId: awaitingInspection.tenderId,
      tenderReference: awaitingInspection.tenderReference,
      inspectorName: 'Buyer Inspector',
      status: 'In Progress' as const,
      checks,
      flags: [],
      overallSummary: '',
      clarificationNote: null,
      startedAt: '2026-11-30T09:35:00Z',
      completedAt: null,
      updatedAt: '2026-11-30T09:35:00Z',
    }

    assert.equal(
      evaluateInspectionCompletion(awaitingInspection, uninspected).canAccept,
      false,
    )

    const allPassedChecks = checks.map((c) => ({
      ...c,
      status: 'Passed' as const,
    }))
    const passedInspection = {
      ...uninspected,
      checks: allPassedChecks,
    }
    assert.equal(
      evaluateInspectionCompletion(awaitingInspection, passedInspection).canAccept,
      true,
    )

    const flaggedInspection = {
      ...passedInspection,
      flags: ['Damaged Products' as const],
    }
    assert.equal(
      evaluateInspectionCompletion(awaitingInspection, flaggedInspection).canAccept,
      false,
    )
    assert.equal(canSubmitDelivery(INITIAL_MOCK_DELIVERIES[0]).allowed, false)
  })

  it('neutralizes CSV formula injection and hides explorer links for Demo Mode hashes', () => {
    assert.equal(sanitizeCsvCell('=CMD|calc'), '"\'=CMD|calc"')
    assert.equal(sanitizeCsvCell('+1+1'), '"\'+1+1"')
    assert.equal(sanitizeCsvCell('-SUM(A1:A2)'), '"\'-SUM(A1:A2)"')
    assert.equal(sanitizeCsvCell('@HYPERLINK'), '"\'@HYPERLINK"')
    assert.equal(sanitizeCsvCell('Safe Text "Quote"'), '"Safe Text ""Quote"""')

    assert.equal(
      getExplorerTransactionUrl('TX-DEMO-001', 'Demo Mode', true),
      null,
    )
    assert.equal(
      getExplorerTransactionUrl('a'.repeat(64), 'Cardano Preprod Testnet', true),
      null,
    )
    assert.equal(
      getExplorerTransactionUrl(
        'a'.repeat(64),
        'Cardano Preprod Testnet',
        false,
      ),
      `https://preprod.cardanoscan.io/transaction/${'a'.repeat(64)}`,
    )
  })
})
