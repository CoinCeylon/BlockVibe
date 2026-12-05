import { createAnalysisRecordForQuotation } from '../data/mockAnalysisResults'
import type {
  EvaluationAuditEvent,
  TenderEvaluationResult,
} from '../types/evaluation'
import { evaluateTenderSubmissions } from '../utils/evaluationEngine'
import {
  getProcurementStoreState,
  updateProcurementStoreState,
} from './mockProcurementStore'
import { mockVerificationService } from './mockVerificationService'

function simulateDelay(ms = 180): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms)
  })
}

export async function getTenderEvaluation(
  tenderId: string,
  reviewerIdentity = 'Buyer Demo Officer',
): Promise<TenderEvaluationResult> {
  await simulateDelay(160)
  // Ensure verification & integrity records exist for all submitted quotations
  await mockVerificationService.getVerificationRequirements({ tenderId })

  const state = getProcurementStoreState()
  const tender = state.tenders.find((t) => t.id === tenderId)
  if (!tender) {
    throw new Error('Tender not found for evaluation.')
  }

  const tenderAudits = state.evaluationAudits
    .filter((a) => a.tenderId === tenderId)
    .sort(
      (a, b) =>
        new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
    )

  return evaluateTenderSubmissions({
    tender,
    quotations: state.quotations,
    analysisRecords: state.analysisRecords,
    verificationRequirements: state.verificationRequirements,
    integrityRecords: state.integrityRecords,
    auditTrail: tenderAudits,
    reviewerIdentity,
  })
}

export async function recordEvaluationAuditStep(
  tenderId: string,
  reviewerIdentity: string,
): Promise<TenderEvaluationResult> {
  const result = await getTenderEvaluation(tenderId, reviewerIdentity)
  const now = new Date().toISOString()

  const events: EvaluationAuditEvent[] = [
    {
      id: `eaud-${Date.now()}-1`,
      tenderId,
      eventType: 'Evaluation Started',
      reference: result.tenderReference,
      timestamp: now,
      actor: reviewerIdentity,
      outcome: `${result.consideredCount} submission(s) included`,
      description: `Deterministic Lowest Qualified Price check executed across all valid submissions (${result.excludedSubmissions.length} excluded).`,
    },
    {
      id: `eaud-${Date.now()}-2`,
      tenderId,
      eventType: result.recommendedQuotationId
        ? 'Recommended Supplier Identified'
        : 'Evaluation Completed',
      reference: result.recommendedSupplierName ?? result.tenderReference,
      timestamp: now,
      actor: 'Deterministic Demo Engine',
      outcome: result.recommendedSupplierName
        ? `Rank 1: ${result.recommendedSupplierName}`
        : 'Pending / Tie',
      description: result.recommendedSupplierName
        ? `Recommended supplier calculated from shared demo tender & quotation values.`
        : 'Evaluation awaits completion of pending prerequisites or tie resolution.',
    },
  ]

  updateProcurementStoreState((prev) => ({
    ...prev,
    evaluationAudits: [...events, ...prev.evaluationAudits],
  }))

  return getTenderEvaluation(tenderId, reviewerIdentity)
}

/**
 * Demo convenience helper: marks remaining unreviewed quotation documents on a closed
 * tender as Review Completed (using their existing synthetic extracted fields) so
 * evaluation readiness can be tested smoothly without visiting all 5 pages one by one.
 */
export async function finalizeDemoDocumentReviewsForTender(
  tenderId: string,
  reviewerName: string,
): Promise<void> {
  await simulateDelay(220)
  const now = new Date().toISOString()

  updateProcurementStoreState((prev) => {
    const tender = prev.tenders.find((t) => t.id === tenderId)
    if (!tender) return prev

    const existingByQid = new Map(
      prev.analysisRecords.map((r) => [r.quotationId, r]),
    )

    const tenderQuotes = prev.quotations.filter(
      (q) =>
        q.tenderId === tenderId &&
        q.status !== 'Draft' &&
        q.status !== 'Withdrawn',
    )

    const updatedAnalysis = [...prev.analysisRecords]
    for (const quotation of tenderQuotes) {
      const existing = existingByQid.get(quotation.id)
      if (!existing || existing.status !== 'Review Completed') {
        const completed = createAnalysisRecordForQuotation(
          quotation,
          tender,
          'Review Completed',
        )
        completed.reviewedBy = reviewerName
        completed.reviewCompletedAt = now
        const idx = updatedAnalysis.findIndex(
          (r) => r.quotationId === quotation.id,
        )
        if (idx >= 0) {
          updatedAnalysis[idx] = completed
        } else {
          updatedAnalysis.unshift(completed)
        }
      }
    }

    return {
      ...prev,
      analysisRecords: updatedAnalysis,
    }
  })
}
