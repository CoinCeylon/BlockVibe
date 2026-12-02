import { useCallback, useEffect, useState } from 'react'
import { isIntegrationMode } from '../config/featureFlags'
import { isAppApiError } from '../services/api/apiErrors'
import { tenderAdapter } from '../services/adapters/tenderAdapter'
import { getQuotationsByTenderId } from '../services/quotationService'
import type { ProcurementActivityItem } from '../types/procurement'
import type { QuotationRecord } from '../types/quotation'
import type { Tender } from '../types/tender'
import { extractAuthErrorMessage } from '../utils/authErrors'
import { useAuth } from './useAuth'

export function useTenderDetails(tenderId?: string) {
  const { activeOrganization } = useAuth()
  const orgName = activeOrganization?.organizationName

  const [tender, setTender] = useState<Tender | null>(null)
  const [quotations, setQuotations] = useState<QuotationRecord[]>([])
  const [activities, setActivities] = useState<ProcurementActivityItem[]>([])
  const [isLoading, setIsLoading] = useState(Boolean(tenderId))
  const [error, setError] = useState<string | null>(null)
  const [notFound, setNotFound] = useState(false)

  const fetchTenderPayload = useCallback(async () => {
    if (!tenderId) {
      return {
        foundTender: null as Tender | null,
        tenderQuotes: [] as QuotationRecord[],
        tenderActivities: [] as ProcurementActivityItem[],
        missing: false,
      }
    }

    const foundTender = await tenderAdapter.getTenderById(tenderId, orgName)
    if (!foundTender) {
      return {
        foundTender: null,
        tenderQuotes: [] as QuotationRecord[],
        tenderActivities: [] as ProcurementActivityItem[],
        missing: true,
      }
    }

    if (!isIntegrationMode()) {
      const [tenderQuotes, allActivities] = await Promise.all([
        getQuotationsByTenderId(tenderId),
        tenderAdapter.getProcurementActivities(),
      ])
      return {
        foundTender,
        tenderQuotes,
        tenderActivities: allActivities.filter((a) => a.tenderId === tenderId),
        missing: false,
      }
    }

    return {
      foundTender,
      tenderQuotes: [] as QuotationRecord[],
      tenderActivities: [] as ProcurementActivityItem[],
      missing: false,
    }
  }, [tenderId, orgName])

  const loadDetails = useCallback(async () => {
    if (!tenderId) {
      setIsLoading(false)
      return
    }
    setIsLoading(true)
    setError(null)
    setNotFound(false)

    try {
      const result = await fetchTenderPayload()
      setTender(result.foundTender)
      setQuotations(result.tenderQuotes)
      setActivities(result.tenderActivities)
      setNotFound(result.missing)
    } catch (err) {
      if (isAppApiError(err) && err.details.statusCode === 404) {
        setNotFound(true)
        setTender(null)
      }
      setError(extractAuthErrorMessage(err, 'Unable to load tender details.'))
    } finally {
      setIsLoading(false)
    }
  }, [fetchTenderPayload, tenderId])

  useEffect(() => {
    if (!tenderId) return
    let active = true

    fetchTenderPayload()
      .then((result) => {
        if (!active) return
        setTender(result.foundTender)
        setQuotations(result.tenderQuotes)
        setActivities(result.tenderActivities)
        setNotFound(result.missing)
        setError(null)
      })
      .catch((err: unknown) => {
        if (!active) return
        if (isAppApiError(err) && err.details.statusCode === 404) {
          setNotFound(true)
          setTender(null)
        }
        setError(
          extractAuthErrorMessage(err, 'Unable to load tender details.'),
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
  }, [fetchTenderPayload, tenderId])

  return {
    tender,
    setTender,
    quotations,
    activities,
    isLoading,
    error,
    notFound,
    quotationsModulePending: isIntegrationMode(),
    reload: loadDetails,
  }
}
