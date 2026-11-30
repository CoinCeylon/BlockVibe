import { useCallback, useEffect, useState } from 'react'
import { aiService } from '../services/aiService'
import { closeTenderForDemoEvaluation } from '../services/tenderService'
import type { TenderComparisonResult } from '../types/comparison'

export function useQuotationComparison(tenderId: string | undefined) {
  const [comparison, setComparison] = useState<TenderComparisonResult | null>(
    null,
  )
  const [selectedQuotationIds, setSelectedQuotationIds] = useState<string[]>([])
  const [isLoading, setIsLoading] = useState(Boolean(tenderId))
  const [isMutating, setIsMutating] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const loadComparison = useCallback(
    async (filterIds?: string[]) => {
      if (!tenderId) return
      setIsLoading(true)
      setError(null)
      try {
        const res = await aiService.compareRequirements(tenderId, filterIds)
        setComparison(res.data.comparison)
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to load quotation comparison.',
        )
      } finally {
        setIsLoading(false)
      }
    },
    [tenderId],
  )

  useEffect(() => {
    if (!tenderId) return
    let active = true
    aiService
      .compareRequirements(tenderId)
      .then((res) => {
        if (!active) return
        setComparison(res.data.comparison)
        setError(null)
      })
      .catch((err: unknown) => {
        if (!active) return
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to load quotation comparison.',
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
  }, [tenderId])

  const toggleQuotationSelection = useCallback(
    (quotationId: string) => {
      setSelectedQuotationIds((prev) =>
        prev.includes(quotationId)
          ? prev.filter((id) => id !== quotationId)
          : [...prev, quotationId],
      )
    },
    [],
  )

  const simulateDeadlineClose = useCallback(async () => {
    if (!tenderId) return
    setIsMutating(true)
    try {
      await closeTenderForDemoEvaluation(tenderId)
      await loadComparison()
    } finally {
      setIsMutating(false)
    }
  }, [tenderId, loadComparison])

  return {
    comparison,
    selectedQuotationIds,
    setSelectedQuotationIds,
    toggleQuotationSelection,
    isLoading,
    isMutating,
    error,
    simulateDeadlineClose,
  }
}
