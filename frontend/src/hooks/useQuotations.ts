import { useCallback, useEffect, useState } from 'react'
import { getAllQuotations } from '../services/quotationService'
import { getTenders } from '../services/tenderService'
import type { QuotationRecord } from '../types/quotation'
import type { Tender } from '../types/tender'

export function useQuotations() {
  const [quotations, setQuotations] = useState<QuotationRecord[]>([])
  const [tenders, setTenders] = useState<Tender[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    setIsLoading(true)
    setError(null)
    try {
      const [quotationList, tenderList] = await Promise.all([
        getAllQuotations(),
        getTenders(),
      ])
      setQuotations(quotationList)
      setTenders(tenderList)
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load quotation records.',
      )
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    Promise.all([getAllQuotations(), getTenders()])
      .then(([quotationList, tenderList]) => {
        if (!active) return
        setQuotations(quotationList)
        setTenders(tenderList)
        setError(null)
      })
      .catch((err: unknown) => {
        if (!active) return
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to load quotation records.',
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

  return {
    quotations,
    tenders,
    isLoading,
    error,
    refresh,
  }
}
