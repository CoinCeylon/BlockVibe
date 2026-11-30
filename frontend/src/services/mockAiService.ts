import { createAnalysisRecordForQuotation } from '../data/mockAnalysisResults'
import type {
  DocumentAnalysisRecord,
  DocumentAnalysisStatus,
} from '../types/analysis'
import type { QuotationRecord } from '../types/quotation'
import type { Tender } from '../types/tender'
import { buildTenderComparison } from '../utils/quotationComparison'
import {
  detectAnalysisFindings,
  matchTenderRequirements,
} from '../utils/requirementMatcher'
import type {
  AIServiceAdapter,
  AIServiceResponse,
  CompleteReviewInput,
  RequestAnalysisInput,
  ResolveFindingInput,
  UpdateReviewedFieldInput,
} from './aiService'
import {
  getProcurementStoreState,
  updateProcurementStoreState,
} from './mockProcurementStore'
import { getSessionDocumentFile } from './quotationService'

function simulateAiDelay(ms = 240): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms)
  })
}

function wrapMockResponse<T>(data: T, message?: string): AIServiceResponse<T> {
  return {
    data,
    isSimulatedDemo: true,
    message,
  }
}

function ensureAnalysisRecordsSynced(): DocumentAnalysisRecord[] {
  const state = getProcurementStoreState()
  const existingByQuotationId = new Map(
    state.analysisRecords.map((r) => [r.quotationId, r]),
  )

  const missingRecords: DocumentAnalysisRecord[] = []
  for (const quotation of state.quotations) {
    if (quotation.status === 'Draft') continue
    if (!existingByQuotationId.has(quotation.id)) {
      const tender = state.tenders.find((t) => t.id === quotation.tenderId)
      if (tender) {
        const created = createAnalysisRecordForQuotation(
          quotation,
          tender,
          'Not Analyzed',
        )
        const firstDoc = quotation.documents[0]
        if (firstDoc && getSessionDocumentFile(firstDoc.id)) {
          created.hasOriginalLocalFile = true
        }
        missingRecords.push(created)
      }
    }
  }

  if (missingRecords.length > 0) {
    const nextState = updateProcurementStoreState((prev) => ({
      ...prev,
      analysisRecords: [...missingRecords, ...prev.analysisRecords],
    }))
    return nextState.analysisRecords
  }

  return state.analysisRecords
}

function recomputeMatchesAndFindings(
  record: DocumentAnalysisRecord,
  tender: Tender,
  quotation: QuotationRecord | undefined,
): DocumentAnalysisRecord {
  const matches = matchTenderRequirements(
    tender,
    record.extractedFields,
    quotation,
  )
  const findings = detectAnalysisFindings(
    tender,
    record.extractedFields,
    matches,
    quotation,
    record.findings,
  )
  return {
    ...record,
    requirementMatches: matches,
    findings,
  }
}

export const mockAiService: AIServiceAdapter = {
  async getAnalysisResults(tenderId?: string) {
    await simulateAiDelay(160)
    const records = ensureAnalysisRecordsSynced()
    const filtered = tenderId
      ? records.filter((r) => r.tenderId === tenderId)
      : records
    return wrapMockResponse(
      [...filtered].sort(
        (a, b) =>
          new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
      ),
    )
  },

  async getAnalysisByQuotationId(quotationId: string) {
    await simulateAiDelay(140)
    const records = ensureAnalysisRecordsSynced()
    const found = records.find((r) => r.quotationId === quotationId) ?? null
    if (!found) {
      return wrapMockResponse(null)
    }
    const state = getProcurementStoreState()
    const quotation = state.quotations.find((q) => q.id === quotationId)
    const primaryDoc = quotation?.documents[0]
    const hasLocalFile = Boolean(
      primaryDoc && getSessionDocumentFile(primaryDoc.id),
    )

    return wrapMockResponse({
      ...found,
      hasOriginalLocalFile: hasLocalFile,
    })
  },

  async requestAnalysis({ quotationId, simulateFailure }: RequestAnalysisInput) {
    await simulateAiDelay(360)
    ensureAnalysisRecordsSynced()

    const state = getProcurementStoreState()
    const quotation = state.quotations.find((q) => q.id === quotationId)
    const tender = quotation
      ? state.tenders.find((t) => t.id === quotation.tenderId)
      : undefined

    if (!quotation || !tender) {
      throw new Error('Associated quotation or tender record was not found.')
    }

    if (quotation.isSealedPreDeadline || tender.status === 'Open') {
      throw new Error(
        'Demo confidentiality guard: AI document analysis cannot be executed before the submission deadline.',
      )
    }

    const nextStatus: DocumentAnalysisStatus = simulateFailure
      ? 'Failed'
      : 'Review Required'

    const regenerated = createAnalysisRecordForQuotation(
      quotation,
      tender,
      nextStatus,
      {
        errorMessage: simulateFailure
          ? 'Simulated document parser timeout (demo failure state for retry testing).'
          : undefined,
      },
    )

    const primaryDoc = quotation.documents[0]
    regenerated.hasOriginalLocalFile = Boolean(
      primaryDoc && getSessionDocumentFile(primaryDoc.id),
    )
    regenerated.updatedAt = new Date().toISOString()

    updateProcurementStoreState((prev) => ({
      ...prev,
      analysisRecords: prev.analysisRecords.map((r) =>
        r.quotationId === quotationId ? regenerated : r,
      ),
    }))

    return wrapMockResponse(
      regenerated,
      simulateFailure
        ? 'Simulated analysis failed as requested.'
        : 'Simulated extraction complete; ready for human review.',
    )
  },

  async getAnalysisStatus(quotationId: string) {
    await simulateAiDelay(100)
    const records = ensureAnalysisRecordsSynced()
    const found = records.find((r) => r.quotationId === quotationId)
    return wrapMockResponse(found?.status ?? 'Not Analyzed')
  },

  async updateReviewedField({
    quotationId,
    fieldKey,
    reviewedValue,
    reviewStatus,
    reviewNote,
  }: UpdateReviewedFieldInput) {
    await simulateAiDelay(160)
    ensureAnalysisRecordsSynced()

    const state = getProcurementStoreState()
    const quotation = state.quotations.find((q) => q.id === quotationId)
    const tender = quotation
      ? state.tenders.find((t) => t.id === quotation.tenderId)
      : undefined

    if (!tender) {
      throw new Error('Linked tender not found.')
    }

    let updatedRecord: DocumentAnalysisRecord | null = null
    const now = new Date().toISOString()

    updateProcurementStoreState((prev) => ({
      ...prev,
      analysisRecords: prev.analysisRecords.map((record) => {
        if (record.quotationId !== quotationId) return record

        const nextFields = record.extractedFields.map((field) =>
          field.key === fieldKey
            ? {
                ...field,
                reviewedValue:
                  reviewStatus === 'Confirmed' && field.reviewedValue === null
                    ? field.originalExtractedValue
                    : reviewedValue,
                reviewStatus,
                reviewNote: reviewNote ?? field.reviewNote,
              }
            : field,
        )

        const baseNext: DocumentAnalysisRecord = {
          ...record,
          extractedFields: nextFields,
          updatedAt: now,
        }
        updatedRecord = recomputeMatchesAndFindings(baseNext, tender, quotation)
        return updatedRecord
      }),
    }))

    if (!updatedRecord) {
      throw new Error('Analysis record not found.')
    }

    return wrapMockResponse(updatedRecord)
  },

  async resolveFinding({
    quotationId,
    findingId,
    resolutionStatus,
    resolutionNote,
  }: ResolveFindingInput) {
    await simulateAiDelay(140)
    let updatedRecord: DocumentAnalysisRecord | null = null
    const now = new Date().toISOString()

    updateProcurementStoreState((prev) => ({
      ...prev,
      analysisRecords: prev.analysisRecords.map((record) => {
        if (record.quotationId !== quotationId) return record
        updatedRecord = {
          ...record,
          findings: record.findings.map((finding) =>
            finding.id === findingId
              ? {
                  ...finding,
                  resolutionStatus,
                  resolutionNote: resolutionNote ?? finding.resolutionNote,
                }
              : finding,
          ),
          updatedAt: now,
        }
        return updatedRecord
      }),
    }))

    if (!updatedRecord) {
      throw new Error('Analysis record not found.')
    }

    return wrapMockResponse(updatedRecord)
  },

  async completeReview({
    quotationId,
    reviewerName,
    reviewerNotes,
  }: CompleteReviewInput) {
    await simulateAiDelay(200)
    let updatedRecord: DocumentAnalysisRecord | null = null
    const now = new Date().toISOString()

    updateProcurementStoreState((prev) => ({
      ...prev,
      analysisRecords: prev.analysisRecords.map((record) => {
        if (record.quotationId !== quotationId) return record
        updatedRecord = {
          ...record,
          status: 'Review Completed',
          reviewerNotes,
          reviewedBy: reviewerName,
          reviewCompletedAt: now,
          updatedAt: now,
          processingStages: {
            ...record.processingStages,
            humanReviewRequired: true,
            reviewCompleted: true,
          },
          extractedFields: record.extractedFields.map((field) =>
            field.reviewStatus === 'Unreviewed'
              ? {
                  ...field,
                  reviewStatus: 'Confirmed',
                  reviewedValue:
                    field.reviewedValue ?? field.originalExtractedValue,
                }
              : field,
          ),
        }
        return updatedRecord
      }),
    }))

    if (!updatedRecord) {
      throw new Error('Analysis record not found.')
    }

    return wrapMockResponse(updatedRecord)
  },

  async getDocumentFindings(quotationId: string) {
    await simulateAiDelay(120)
    const records = ensureAnalysisRecordsSynced()
    const found = records.find((r) => r.quotationId === quotationId)
    return wrapMockResponse(found?.findings ?? [])
  },

  async compareRequirements(
    tenderId: string,
    selectedQuotationIds?: string[],
  ) {
    await simulateAiDelay(180)
    const records = ensureAnalysisRecordsSynced()
    const state = getProcurementStoreState()
    const tender = state.tenders.find((t) => t.id === tenderId)
    if (!tender) {
      throw new Error('Tender not found for comparison.')
    }

    const comparison = buildTenderComparison(
      tender,
      state.quotations,
      records,
      selectedQuotationIds,
    )

    const matchesByQuotationId: Record<
      string,
      typeof comparison.rows[number]['requirementMatches']
    > = {}
    for (const row of comparison.rows) {
      matchesByQuotationId[row.quotationId] = row.requirementMatches
    }

    return wrapMockResponse({
      comparison,
      matchesByQuotationId,
    })
  },
}
