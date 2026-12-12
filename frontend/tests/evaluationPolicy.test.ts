import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { INITIAL_MOCK_ANALYSIS_RESULTS } from '../src/data/mockAnalysisResults'
import { INITIAL_MOCK_QUOTATIONS } from '../src/data/mockQuotations'
import { INITIAL_MOCK_TENDERS } from '../src/data/mockTenders'
import {
  INITIAL_INTEGRITY_RECORDS,
  INITIAL_VERIFICATION_REQUIREMENTS,
} from '../src/data/mockVerifications'
import { evaluateTenderSubmissions } from '../src/utils/evaluationEngine'

const BASE_TENDER = INITIAL_MOCK_TENDERS.find(
  (t) => t.reference === 'FT-2026-001',
)!

function buildClosedTender() {
  return {
    ...BASE_TENDER,
    status: 'Closed' as const,
    closureState: 'CLOSED' as const,
    progress: { ...BASE_TENDER.progress, submissionClosed: true },
  }
}

function buildReadyFixturesForFt001() {
  const closedTender = buildClosedTender()
  const quotations = INITIAL_MOCK_QUOTATIONS.filter(
    (q) => q.tenderId === closedTender.id,
  ).map((q, idx) => ({
    ...q,
    isSealedPreDeadline: false,
    status: 'Under Review' as const,
    submissionSequence: idx + 1,
    validUntil: '2026-12-30',
  }))

  const analysisRecords = INITIAL_MOCK_ANALYSIS_RESULTS.filter(
    (a) => a.tenderId === closedTender.id,
  ).map((a) => ({
    ...a,
    status: 'Review Completed' as const,
  }))

  const verificationRequirements = INITIAL_VERIFICATION_REQUIREMENTS.filter(
    (v) => v.tenderId === closedTender.id,
  ).map((v) => ({
    ...v,
    status: 'Verified' as const,
  }))

  const integrityRecords = INITIAL_INTEGRITY_RECORDS.filter(
    (i) => i.tenderId === closedTender.id,
  ).map((i) => ({
    ...i,
    integrityStatus: 'Intact (Local Hash Match)' as const,
  }))

  return {
    closedTender,
    quotations,
    analysisRecords,
    verificationRequirements,
    integrityRecords,
  }
}

describe('Deterministic Evaluation Engine Provisional Backend Policy', () => {
  it('breaks equal-price ties among eligible bids by earliest accepted submission_sequence and separates Midnight verification status', () => {
    const {
      closedTender,
      quotations,
      analysisRecords,
      verificationRequirements,
      integrityRecords,
    } = buildReadyFixturesForFt001()

    // Make quot-001-4 (seq 4) match quot-001-2 (seq 2) at LKR 2,100,000
    const tiedQuotes = quotations.map((q) =>
      q.id === 'quot-001-4'
        ? {
            ...q,
            submissionSequence: 4,
            pricing: { ...q.pricing, totalAmount: 2_100_000 },
          }
        : q.id === 'quot-001-2'
          ? { ...q, submissionSequence: 2 }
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
                    originalExtractedValue: 2_100_000,
                    reviewedValue: 2_100_000,
                  }
                : f,
            ),
          }
        : a,
    )

    const result = evaluateTenderSubmissions({
      tender: closedTender,
      quotations: tiedQuotes,
      analysisRecords: tiedAnalyses,
      verificationRequirements,
      integrityRecords,
      auditTrail: [],
      reviewerIdentity: 'Test Buyer',
    })

    assert.equal(result.isPreDeadlineLocked, false)
    assert.equal(result.algorithmVersion, 'draft-1')
    assert.equal(result.isSimulated, true)
    assert.equal(
      result.midnightVerificationStatus,
      'Not Verified (Pending Midnight)',
    )
    assert.equal(result.hasTieRequiringResolution, false)
    assert.equal(result.recommendedQuotationId, 'quot-001-2')
    assert.equal(result.recommendedAmountLkr, 2_100_000)
    assert.match(result.tieResolutionNote ?? '', /submission_sequence \(#2\)/)

    const rank1 = result.rows.find((r) => r.quotationId === 'quot-001-2')
    const rank2 = result.rows.find((r) => r.quotationId === 'quot-001-4')
    assert.equal(rank1?.rank, 1)
    assert.equal(rank1?.tieBreakApplied, true)
    assert.equal(rank2?.rank, 2)
    assert.equal(result.consideredCount, tiedQuotes.length)
    assert.equal(
      result.rows.filter((r) => r.finalStatus === 'Qualified').length,
      2,
    )
    assert.equal(
      result.rows.filter((r) => r.finalStatus === 'Disqualified').length,
      3,
    )
  })

  it('handles no eligible bids without selecting a winner and records disqualification reasons', () => {
    const {
      closedTender,
      quotations,
      analysisRecords,
      verificationRequirements,
      integrityRecords,
    } = buildReadyFixturesForFt001()

    // Cause previously qualified bids to fail: one expired validity, one failed verification
    const allIneligibleQuotes = quotations.map((q) =>
      q.id === 'quot-001-2'
        ? { ...q, validUntil: '2026-12-01' } // expired before 2026-12-18 deadline
        : q,
    )
    const failedVerifications = verificationRequirements.map((v) =>
      v.quotationId === 'quot-001-4' ? { ...v, status: 'Failed' as const } : v,
    )

    const result = evaluateTenderSubmissions({
      tender: closedTender,
      quotations: allIneligibleQuotes,
      analysisRecords,
      verificationRequirements: failedVerifications,
      integrityRecords,
      auditTrail: [],
      reviewerIdentity: 'Test Buyer',
    })

    assert.equal(result.noEligibleBids, true)
    assert.equal(result.recommendedQuotationId, undefined)
    assert.equal(result.recommendedSupplierName, undefined)
    assert.equal(result.isReadyToAward, false)
    assert.equal(
      result.rows.filter((r) => r.finalStatus === 'Qualified').length,
      0,
    )

    const expiredRow = result.rows.find((r) => r.quotationId === 'quot-001-2')
    assert.equal(expiredRow?.finalStatus, 'Disqualified')
    assert.ok(
      expiredRow?.reasons.some((r) => /Validity at Submission Deadline/i.test(r)),
    )
  })

  it('rejects duplicate supplier quotations and duplicate submission sequences into excludedSubmissions', () => {
    const {
      closedTender,
      quotations,
      analysisRecords,
      verificationRequirements,
      integrityRecords,
    } = buildReadyFixturesForFt001()

    const dupQuotes = [
      ...quotations,
      {
        ...quotations[1],
        id: 'quot-dup-supplier',
        quotationReference: 'QT-DUP-SUP',
        submissionSequence: 99,
      },
      {
        ...quotations[2],
        id: 'quot-dup-seq',
        supplierId: 'distinct-supplier-99',
        quotationReference: 'QT-DUP-SEQ',
        submissionSequence: 1, // duplicates quotations[0].submissionSequence
      },
    ]

    const result = evaluateTenderSubmissions({
      tender: closedTender,
      quotations: dupQuotes,
      analysisRecords,
      verificationRequirements,
      integrityRecords,
      auditTrail: [],
      reviewerIdentity: 'Test Buyer',
    })

    assert.equal(result.consideredCount, quotations.length)
    assert.ok(
      result.excludedSubmissions.some(
        (e) =>
          e.quotationId === 'quot-dup-supplier' &&
          /duplicate supplier quotation/i.test(e.reason),
      ),
    )
    assert.ok(
      result.excludedSubmissions.some(
        (e) =>
          e.quotationId === 'quot-dup-seq' &&
          /duplicate accepted submission sequence/i.test(e.reason),
      ),
    )
  })
})
