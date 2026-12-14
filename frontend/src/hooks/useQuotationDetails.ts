import { useCallback, useEffect, useState } from 'react'
import { isIntegrationMode } from '../config/featureFlags'
import { quotationAdapter } from '../services/adapters/quotationAdapter'
import { isAppApiError } from '../services/api/apiErrors'
import { authSession } from '../services/api/authSession'
import type { QuotationRecord } from '../types/quotation'
import { extractAuthErrorMessage } from '../utils/authErrors'
import { useAuth } from './useAuth'

export function useQuotationDetails(quotationId?: string) {
  const { user, activeOrganization } = useAuth()
  const activeRole = activeOrganization?.role ?? user?.role ?? null
  const activeOrgId =
    activeOrganization?.organizationId ?? user?.organizationId ?? null

  const [quotation, setQuotation] = useState<QuotationRecord | null>(null)
  const [isLoading, setIsLoading] = useState(Boolean(quotationId && user))
  const [error, setError] = useState<string | null>(null)
  const [notFound, setNotFound] = useState(false)
  const [accessDenied, setAccessDenied] = useState(false)

  useEffect(() => {
    const clear = () => {
      setQuotation(null)
      setError(null)
      setNotFound(false)
      setAccessDenied(false)
    }

    const unsubSession = authSession.subscribeSessionCleared(clear)
    const unsubOrg = authSession.subscribeOrganizationChanged(() => {
      clear()
    })

    return () => {
      unsubSession()
      unsubOrg()
    }
  }, [])

  const fetchDetails = useCallback(
    async (signal?: AbortSignal) => {
      if (!quotationId || !user) {
        return {
          quotation: null as QuotationRecord | null,
          accessDenied: false,
          notFound: false,
          error: null as string | null,
        }
      }

      if (isIntegrationMode() && (activeRole !== 'supplier' || !activeOrgId)) {
        return {
          quotation: null,
          accessDenied: true,
          notFound: false,
          error:
            'Quotation details require an active supplier organization membership.',
        }
      }

      const result = await quotationAdapter.getSupplierQuotationDetails(
        quotationId,
        {
          supplierId: user.id,
          role: activeRole,
        },
        signal,
      )

      return {
        quotation: result.quotation,
        accessDenied: result.accessDenied,
        notFound: !result.quotation && !result.accessDenied,
        error: null,
      }
    },
    [activeOrgId, activeRole, quotationId, user],
  )

  const refresh = useCallback(
    async (options: { silent?: boolean } = {}) => {
      if (!quotationId || !user) {
        setQuotation(null)
        setIsLoading(false)
        return
      }

      if (!options.silent) {
        setIsLoading(true)
      }
      setError(null)
      setNotFound(false)
      setAccessDenied(false)

      try {
        const result = await fetchDetails()
        setQuotation(result.quotation)
        setAccessDenied(result.accessDenied)
        setNotFound(result.notFound)
        setError(result.error)
      } catch (err) {
        if (isAppApiError(err) && err.details.statusCode === 404) {
          setQuotation(null)
          setNotFound(true)
          setAccessDenied(false)
          setError(null)
        } else if (isAppApiError(err) && err.details.statusCode === 403) {
          setQuotation(null)
          setAccessDenied(true)
          setNotFound(false)
          setError(err.message)
        } else {
          setError(
            extractAuthErrorMessage(err, 'Unable to load quotation details.'),
          )
        }
      } finally {
        if (!options.silent) {
          setIsLoading(false)
        }
      }
    },
    [fetchDetails, quotationId, user],
  )

  useEffect(() => {
    if (!quotationId || !user) {
      return
    }

    const controller = new AbortController()
    let active = true

    fetchDetails(controller.signal)
      .then((result) => {
        if (!active) return
        setQuotation(result.quotation)
        setAccessDenied(result.accessDenied)
        setNotFound(result.notFound)
        setError(result.error)
      })
      .catch((err: unknown) => {
        if (!active || controller.signal.aborted) return
        if (isAppApiError(err) && err.details.statusCode === 404) {
          setQuotation(null)
          setNotFound(true)
          setAccessDenied(false)
          setError(null)
          return
        }
        if (isAppApiError(err) && err.details.statusCode === 403) {
          setQuotation(null)
          setAccessDenied(true)
          setNotFound(false)
          setError(err.message)
          return
        }
        setError(
          extractAuthErrorMessage(err, 'Unable to load quotation details.'),
        )
      })
      .finally(() => {
        if (active) {
          setIsLoading(false)
        }
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [fetchDetails, quotationId, user])

  return {
    quotation,
    isLoading,
    error,
    notFound,
    accessDenied,
    refresh,
  }
}
