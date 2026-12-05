import { useCallback, useEffect, useState } from 'react'
import { aiService } from '../services/aiService'
import { getAllQuotations } from '../services/quotationService'
import { closeTenderForDemoEvaluation, getTenders } from '../services/tenderService'
import type { DocumentAnalysisRecord } from '../types/analysis'
import type { QuotationRecord } from '../types/quotation'
import type { Tender } from '../types/tender'

export function useDocumentAnalysis() {
  const [records, setRecords] = useState<DocumentAnalysisRecord[]>([])
  const [tenders, setTenders] = useState<Tender[]>([])
  const [quotations, setQuotations] = useState<QuotationRecord[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [busyQuotationId, setBusyQuotationId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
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
  }, [])

  useEffect(() => {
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
  }, [])

  const runDemoAnalysis = useCallback(
    async (quotationId: string, simulateFailure = false) => {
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
    [refresh],
  )

  const closeTenderDeadlineDemo = useCallback(
    async (tenderId: string) => {
      setError(null)
      await closeTenderForDemoEvaluation(tenderId)
      await refresh()
    },
    [refresh],
  )

  return {
    records,
    tenders,
    quotations,
    isLoading,
    busyQuotationId,
    error,
    refresh,
    runDemoAnalysis,
    closeTenderDeadlineDemo,
  }
}
