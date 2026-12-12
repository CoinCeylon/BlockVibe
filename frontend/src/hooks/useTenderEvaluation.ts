import { useCallback, useEffect, useState } from 'react'
import { isIntegrationMode } from '../config/featureFlags'
import { evaluationAdapter } from '../services/adapters/evaluationAdapter'
import { tenderAdapter } from '../services/adapters/tenderAdapter'
import {
  finalizeDemoDocumentReviewsForTender,
  recordEvaluationAuditStep,
} from '../services/evaluationService'
import { getQuotationsByTenderId } from '../services/quotationService'
import { closeTenderForDemoEvaluation } from '../services/tenderService'
import type { TenderEvaluationResult } from '../types/evaluation'
import type { QuotationRecord } from '../types/quotation'
import type { Tender } from '../types/tender'
import { extractAuthErrorMessage } from '../utils/authErrors'

export function useTenderEvaluation(
  tenderId: string | undefined,
  reviewerIdentity: string,
) {
  const integrationMode = isIntegrationMode()

  const [tenders, setTenders] = useState<Tender[]>([])
  const [quotations, setQuotations] = useState<QuotationRecord[]>([])
  const [evaluation, setEvaluation] = useState<TenderEvaluationResult | null>(
    null,
  )
  const [isLoading, setIsLoading] = useState(true)
  const [isMutating, setIsMutating] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    setIsLoading(true)
    setError(null)
    try {
      const tenderList = await tenderAdapter.getTenders()
      setTenders(tenderList)

      if (integrationMode) {
        // Integration Mode: keep real evaluation/award/escrow disabled until backend evaluation APIs are confirmed.
        setEvaluation(null)
        setQuotations([])
        return
      }

      if (tenderId) {
        const [result, tenderQuotes] = await Promise.all([
          evaluationAdapter.getTenderEvaluation(tenderId, reviewerIdentity),
          getQuotationsByTenderId(tenderId),
        ])
        setEvaluation(result)
        setQuotations(tenderQuotes)
      } else {
        setEvaluation(null)
        setQuotations([])
      }
    } catch (err) {
      setError(
        extractAuthErrorMessage(err, 'Unable to load tender evaluation.'),
      )
    } finally {
      setIsLoading(false)
    }
  }, [integrationMode, tenderId, reviewerIdentity])

  useEffect(() => {
    let active = true
    tenderAdapter
      .getTenders()
      .then(async (tenderList) => {
        if (!active) return
        setTenders(tenderList)

        if (integrationMode) {
          setEvaluation(null)
          setQuotations([])
          return
        }

        if (tenderId) {
          const [result, tenderQuotes] = await Promise.all([
            evaluationAdapter.getTenderEvaluation(tenderId, reviewerIdentity),
            getQuotationsByTenderId(tenderId),
          ])
          if (active) {
            setEvaluation(result)
            setQuotations(tenderQuotes)
          }
        } else {
          setEvaluation(null)
          setQuotations([])
        }
      })
      .catch((err: unknown) => {
        if (!active) return
        setError(
          extractAuthErrorMessage(err, 'Unable to load tender evaluation.'),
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
  }, [integrationMode, tenderId, reviewerIdentity])

  const runEvaluationLog = useCallback(async () => {
    if (integrationMode || !tenderId) return
    setIsMutating(true)
    try {
      const next = await recordEvaluationAuditStep(tenderId, reviewerIdentity)
      setEvaluation(next)
    } finally {
      setIsMutating(false)
    }
  }, [integrationMode, tenderId, reviewerIdentity])

  const finalizeDemoReviews = useCallback(async () => {
    if (integrationMode || !tenderId) return
    setIsMutating(true)
    try {
      await finalizeDemoDocumentReviewsForTender(tenderId, reviewerIdentity)
      await refresh()
    } finally {
      setIsMutating(false)
    }
  }, [integrationMode, tenderId, reviewerIdentity, refresh])

  const simulateDeadlineClose = useCallback(async () => {
    if (integrationMode || !tenderId) return
    setIsMutating(true)
    try {
      await closeTenderForDemoEvaluation(tenderId)
      await refresh()
    } finally {
      setIsMutating(false)
    }
  }, [integrationMode, tenderId, refresh])

  return {
    tenders,
    quotations,
    evaluation,
    isIntegrationEvaluationDisabled: integrationMode,
    isLoading,
    isMutating,
    error,
    refresh,
    runEvaluationLog,
    finalizeDemoReviews,
    simulateDeadlineClose,
  }
}
