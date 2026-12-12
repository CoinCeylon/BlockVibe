import { useCallback, useEffect, useState } from 'react'
import { isIntegrationMode } from '../config/featureFlags'
import { aiService } from '../services/aiService'
import { getAllQuotations } from '../services/quotationService'
import { closeTenderForDemoEvaluation, getTenders } from '../services/tenderService'
import type { DocumentAnalysisRecord } from '../types/analysis'
import type { QuotationRecord } from '../types/quotation'
import type { Tender } from '../types/tender'

export function useDocumentAnalysis() {
  const integrationMode = isIntegrationMode()
  const [records, setRecords] = useState<DocumentAnalysisRecord[]>([])
  const [tenders, setTenders] = useState<Tender[]>([])
  const [quotations, setQuotations] = useState<QuotationRecord[]>([])
  const [isLoading, setIsLoading] = useState(!integrationMode)
  const [busyQuotationId, setBusyQuotationId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    if (integrationMode) {
      setRecords([])
      setTenders([])
      setQuotations([])
      setIsLoading(false)
      return
    }
    setIsLoading(true)
    setError(null)
    try {
      const [analysisRes, tenderList, quotationList] = await Promise.all([
        aiService.getAnalysisResults(),
        getTenders(),
        getAllQuotations(),
      ])
      setRecords(analysisRes.data)
      setTenders(tenderList)
      setQuotations(quotationList)
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load AI document analysis records.',
      )
    } finally {
      setIsLoading(false)
    }
  }, [integrationMode])

  useEffect(() => {
    if (integrationMode) return
    let active = true
    Promise.all([
      aiService.getAnalysisResults(),
      getTenders(),
      getAllQuotations(),
    ])
      .then(([analysisRes, tenderList, quotationList]) => {
        if (!active) return
        setRecords(analysisRes.data)
        setTenders(tenderList)
        setQuotations(quotationList)
        setError(null)
      })
      .catch((err: unknown) => {
        if (!active) return
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to load AI document analysis records.',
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
  }, [integrationMode])

  const runDemoAnalysis = useCallback(
    async (quotationId: string, simulateFailure = false) => {
      if (integrationMode) return
      setBusyQuotationId(quotationId)
      setError(null)
      try {
        await aiService.requestAnalysis({ quotationId, simulateFailure })
        await refresh()
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to run simulated document analysis.',
        )
      } finally {
        setBusyQuotationId(null)
      }
    },
    [integrationMode, refresh],
  )

  const closeTenderDeadlineDemo = useCallback(
    async (tenderId: string) => {
      if (integrationMode) return
      setError(null)
      await closeTenderForDemoEvaluation(tenderId)
      await refresh()
    },
    [integrationMode, refresh],
  )

  return {
    records: integrationMode ? [] : records,
    tenders: integrationMode ? [] : tenders,
    quotations: integrationMode ? [] : quotations,
    isLoading: integrationMode ? false : isLoading,
    busyQuotationId,
    error,
    refresh,
    runDemoAnalysis,
    closeTenderDeadlineDemo,
  }
}
