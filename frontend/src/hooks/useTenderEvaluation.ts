import { useCallback, useEffect, useState } from 'react'
import {
  finalizeDemoDocumentReviewsForTender,
  getTenderEvaluation,
  recordEvaluationAuditStep,
} from '../services/evaluationService'
import { closeTenderForDemoEvaluation, getTenders } from '../services/tenderService'
import type { TenderEvaluationResult } from '../types/evaluation'
import type { Tender } from '../types/tender'

export function useTenderEvaluation(
  tenderId: string | undefined,
  reviewerIdentity: string,
) {
  const [tenders, setTenders] = useState<Tender[]>([])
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
      const tenderList = await getTenders()
      setTenders(tenderList)
      if (tenderId) {
        const result = await getTenderEvaluation(tenderId, reviewerIdentity)
        setEvaluation(result)
      } else {
        setEvaluation(null)
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load tender evaluation.',
      )
    } finally {
      setIsLoading(false)
    }
  }, [tenderId, reviewerIdentity])

  useEffect(() => {
    let active = true
    getTenders()
      .then(async (tenderList) => {
        if (!active) return
        setTenders(tenderList)
        if (tenderId) {
          const result = await getTenderEvaluation(tenderId, reviewerIdentity)
          if (active) {
            setEvaluation(result)
          }
        } else {
          setEvaluation(null)
        }
      })
      .catch((err: unknown) => {
        if (!active) return
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to load tender evaluation.',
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
  }, [tenderId, reviewerIdentity])

  const runEvaluationLog = useCallback(async () => {
    if (!tenderId) return
    setIsMutating(true)
    try {
      const next = await recordEvaluationAuditStep(tenderId, reviewerIdentity)
      setEvaluation(next)
    } finally {
      setIsMutating(false)
    }
  }, [tenderId, reviewerIdentity])

  const finalizeDemoReviews = useCallback(async () => {
    if (!tenderId) return
    setIsMutating(true)
    try {
      await finalizeDemoDocumentReviewsForTender(tenderId, reviewerIdentity)
      await refresh()
    } finally {
      setIsMutating(false)
    }
  }, [tenderId, reviewerIdentity, refresh])

  const simulateDeadlineClose = useCallback(async () => {
    if (!tenderId) return
    setIsMutating(true)
    try {
      await closeTenderForDemoEvaluation(tenderId)
      await refresh()
    } finally {
      setIsMutating(false)
    }
  }, [tenderId, refresh])

  return {
    tenders,
    evaluation,
    isLoading,
    isMutating,
    error,
    refresh,
    runEvaluationLog,
    finalizeDemoReviews,
    simulateDeadlineClose,
  }
}
