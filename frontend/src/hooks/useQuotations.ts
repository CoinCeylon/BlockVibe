import { useCallback, useEffect, useState } from 'react'
import { isIntegrationMode } from '../config/featureFlags'
import { tenderAdapter } from '../services/adapters/tenderAdapter'
import { getAllQuotations } from '../services/quotationService'
import type { QuotationRecord } from '../types/quotation'
import type { Tender } from '../types/tender'
import { extractAuthErrorMessage } from '../utils/authErrors'
import { useAuth } from './useAuth'

export function useQuotations() {
  const { activeOrganization } = useAuth()
  const orgName = activeOrganization?.organizationName

  const [quotations, setQuotations] = useState<QuotationRecord[]>([])
  const [tenders, setTenders] = useState<Tender[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [quotationsPendingIntegration, setQuotationsPendingIntegration] =
    useState(isIntegrationMode())

  const refresh = useCallback(async () => {
    setIsLoading(true)
    setError(null)
    try {
      const integrationMode = isIntegrationMode()
      setQuotationsPendingIntegration(integrationMode)

      if (integrationMode) {
        const tenderList = await tenderAdapter.getTenders(orgName)
        setTenders(tenderList)
        setQuotations([])
        return
      }

      const [quotationList, tenderList] = await Promise.all([
        getAllQuotations(),
        tenderAdapter.getTenders(orgName),
      ])
      setQuotations(quotationList)
      setTenders(tenderList)
    } catch (err) {
      setError(
        extractAuthErrorMessage(err, 'Unable to load tender and quotation data.'),
      )
    } finally {
      setIsLoading(false)
    }
  }, [orgName])

  useEffect(() => {
    let active = true
    const integrationMode = isIntegrationMode()

    const loadPromise = integrationMode
      ? tenderAdapter.getTenders(orgName).then((tenderList) => ({
          quotationList: [] as QuotationRecord[],
          tenderList,
        }))
      : Promise.all([
          getAllQuotations(),
          tenderAdapter.getTenders(orgName),
        ]).then(([quotationList, tenderList]) => ({
          quotationList,
          tenderList,
        }))

    loadPromise
      .then(({ quotationList, tenderList }) => {
        if (!active) return
        setQuotations(quotationList)
        setTenders(tenderList)
        setQuotationsPendingIntegration(integrationMode)
        setError(null)
      })
      .catch((err: unknown) => {
        if (!active) return
        setError(
          extractAuthErrorMessage(
            err,
            'Unable to load tender and quotation data.',
          ),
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
  }, [orgName])

  return {
    quotations,
    tenders,
    isLoading,
    error,
    quotationsPendingIntegration,
    refresh,
  }
}
