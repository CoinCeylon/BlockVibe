import { useCallback, useEffect, useState } from 'react'
import { isIntegrationMode } from '../config/featureFlags'
import { aiService } from '../services/aiService'
import { getQuotationById } from '../services/quotationService'
import { closeTenderForDemoEvaluation, getTenderById } from '../services/tenderService'
import type {
  DocumentAnalysisRecord,
  ExtractedFieldKey,
  FieldReviewStatus,
  FindingResolutionStatus,
} from '../types/analysis'
import type { QuotationRecord } from '../types/quotation'
import type { Tender } from '../types/tender'

export function useAnalysisReview(quotationId: string | undefined) {
  const integrationMode = isIntegrationMode()
  const [analysis, setAnalysis] = useState<DocumentAnalysisRecord | null>(null)
  const [quotation, setQuotation] = useState<QuotationRecord | null>(null)
  const [tender, setTender] = useState<Tender | null>(null)
  const [isLoading, setIsLoading] = useState(
    !integrationMode && Boolean(quotationId),
  )
  const [isMutating, setIsMutating] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    if (integrationMode || !quotationId) return
    setIsLoading(true)
    setError(null)
    try {
      const [analysisRes, quote] = await Promise.all([
        aiService.getAnalysisByQuotationId(quotationId),
        getQuotationById(quotationId),
      ])
      setAnalysis(analysisRes.data)
      setQuotation(quote)
      if (quote) {
        const linkedTender = await getTenderById(quote.tenderId)
        setTender(linkedTender)
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load analysis details.',
      )
    } finally {
      setIsLoading(false)
    }
  }, [integrationMode, quotationId])

  useEffect(() => {
    if (integrationMode || !quotationId) return
    let active = true
    Promise.all([
      aiService.getAnalysisByQuotationId(quotationId),
      getQuotationById(quotationId),
    ])
      .then(async ([analysisRes, quote]) => {
        if (!active) return
        setAnalysis(analysisRes.data)
        setQuotation(quote)
        if (quote) {
          const linkedTender = await getTenderById(quote.tenderId)
          if (active) {
            setTender(linkedTender)
          }
        }
      })
      .catch((err: unknown) => {
        if (!active) return
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to load analysis details.',
        )
      })
      .finally(() => {
        if (active) {
          setIsLoading(false)
        }
      })

    return () => {
      active = false
    }
  }, [integrationMode, quotationId])

  const runAnalysis = useCallback(
    async (simulateFailure = false) => {
      if (integrationMode || !quotationId) return
      setIsMutating(true)
      setError(null)
      try {
        const res = await aiService.requestAnalysis({
          quotationId,
          simulateFailure,
        })
        setAnalysis(res.data)
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to run simulated analysis.',
        )
      } finally {
        setIsMutating(false)
      }
    },
    [integrationMode, quotationId],
  )

  const updateField = useCallback(
    async (
      fieldKey: ExtractedFieldKey,
      reviewedValue: string | number,
      reviewStatus: FieldReviewStatus,
      reviewNote?: string,
    ) => {
      if (integrationMode || !quotationId) return
      setIsMutating(true)
      setError(null)
      try {
        const res = await aiService.updateReviewedField({
          quotationId,
          fieldKey,
          reviewedValue,
          reviewStatus,
          reviewNote,
        })
        setAnalysis(res.data)
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Unable to update field.',
        )
      } finally {
        setIsMutating(false)
      }
    },
    [integrationMode, quotationId],
  )

  const updateFindingStatus = useCallback(
    async (
      findingId: string,
      resolutionStatus: FindingResolutionStatus,
      resolutionNote?: string,
    ) => {
      if (integrationMode || !quotationId) return
      setIsMutating(true)
      setError(null)
      try {
        const res = await aiService.resolveFinding({
          quotationId,
          findingId,
          resolutionStatus,
          resolutionNote,
        })
        setAnalysis(res.data)
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Unable to update finding.',
        )
      } finally {
        setIsMutating(false)
      }
    },
    [integrationMode, quotationId],
  )

  const completeHumanReview = useCallback(
    async (reviewerName: string, reviewerNotes: string) => {
      if (integrationMode || !quotationId) return
      setIsMutating(true)
      setError(null)
      try {
        const res = await aiService.completeReview({
          quotationId,
          reviewerName,
          reviewerNotes,
        })
        setAnalysis(res.data)
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Unable to complete review.',
        )
      } finally {
        setIsMutating(false)
      }
    },
    [integrationMode, quotationId],
  )

  const simulateDeadlineClose = useCallback(async () => {
    if (integrationMode || !tender) return
    setIsMutating(true)
    setError(null)
    try {
      await closeTenderForDemoEvaluation(tender.id)
      await reload()
    } finally {
      setIsMutating(false)
    }
  }, [integrationMode, tender, reload])

  return {
    analysis: integrationMode ? null : analysis,
    quotation: integrationMode ? null : quotation,
    tender: integrationMode ? null : tender,
    isLoading: integrationMode ? false : isLoading,
    isMutating,
    error,
    runAnalysis,
    updateField,
    updateFindingStatus,
    completeHumanReview,
    simulateDeadlineClose,
  }
}
