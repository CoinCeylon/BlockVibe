import { useCallback, useEffect, useState } from 'react'
import { isIntegrationMode } from '../config/featureFlags'
import { aiService } from '../services/aiService'
import { closeTenderForDemoEvaluation } from '../services/tenderService'
import type { TenderComparisonResult } from '../types/comparison'

export function useQuotationComparison(tenderId: string | undefined) {
  const integrationMode = isIntegrationMode()
  const [comparison, setComparison] = useState<TenderComparisonResult | null>(
    null,
  )
  const [selectedQuotationIds, setSelectedQuotationIds] = useState<string[]>([])
  const [isLoading, setIsLoading] = useState(
    !integrationMode && Boolean(tenderId),
  )
  const [isMutating, setIsMutating] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const loadComparison = useCallback(
    async (filterIds?: string[]) => {
      if (integrationMode || !tenderId) return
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
    [integrationMode, tenderId],
  )

  useEffect(() => {
    if (integrationMode || !tenderId) return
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
  }, [integrationMode, tenderId])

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
    if (integrationMode || !tenderId) return
    setIsMutating(true)
    try {
      await closeTenderForDemoEvaluation(tenderId)
      await loadComparison()
    } finally {
      setIsMutating(false)
    }
  }, [integrationMode, tenderId, loadComparison])

  return {
    comparison: integrationMode ? null : comparison,
    selectedQuotationIds,
    setSelectedQuotationIds,
    toggleQuotationSelection,
    isLoading: integrationMode ? false : isLoading,
    isMutating,
    error,
    simulateDeadlineClose,
  }
}
