import { useCallback, useEffect, useState } from 'react'
import { isIntegrationMode } from '../config/featureFlags'
import { quotationAdapter } from '../services/adapters/quotationAdapter'
import { authSession } from '../services/api/authSession'
import type { QuotationRecord } from '../types/quotation'
import type { Tender } from '../types/tender'
import { extractAuthErrorMessage } from '../utils/authErrors'
import { useAuth } from './useAuth'

const DEFAULT_QUOTATION_LIMIT = 50

export function useSupplierQuotations(
  skipWhenIntegration = false,
  initialLimit = DEFAULT_QUOTATION_LIMIT,
  tendersById?: Map<string, Tender>,
) {
  const { user, activeOrganization } = useAuth()
  const integrationMode = isIntegrationMode()
  const activeRole = activeOrganization?.role ?? user?.role ?? null
  const activeOrgId =
    activeOrganization?.organizationId ?? user?.organizationId ?? null
  const isAuthorizedSupplier =
    !integrationMode || (activeRole === 'supplier' && Boolean(activeOrgId))
  const shouldSkip = (skipWhenIntegration && integrationMode) || !isAuthorizedSupplier

  const [quotations, setQuotations] = useState<QuotationRecord[]>([])
  const [limit] = useState(Math.min(100, Math.max(1, initialLimit)))
  const [offset, setOffset] = useState(0)
  const [hasMore, setHasMore] = useState(false)
  const [isLoading, setIsLoading] = useState(Boolean(user) && !shouldSkip)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const clear = () => {
      setQuotations([])
      setOffset(0)
      setHasMore(false)
      setError(null)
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

  const refresh = useCallback(
    async (targetOffset = offset) => {
      if (!user || shouldSkip) {
        setQuotations([])
        setHasMore(false)
        setIsLoading(false)
        if (integrationMode && user && !isAuthorizedSupplier) {
          setError(
            'Supplier quotation records require an active supplier organization membership.',
          )
        }
        return
      }

      setIsLoading(true)
      setError(null)
      try {
        const page = await quotationAdapter.listSupplierQuotationsPage(
          { limit, offset: targetOffset },
          {
            supplierId: user.id,
            role: activeRole,
            tendersById,
          },
        )
        setQuotations(page.items)
        setOffset(page.offset)
        setHasMore(page.hasMore)
      } catch (err) {
        setError(
          extractAuthErrorMessage(err, 'Unable to load supplier quotations.'),
        )
      } finally {
        setIsLoading(false)
      }
    },
    [
      activeRole,
      integrationMode,
      isAuthorizedSupplier,
      limit,
      offset,
      shouldSkip,
      tendersById,
      user,
    ],
  )

  useEffect(() => {
    if (!user || shouldSkip) {
      return
    }

    const controller = new AbortController()
    let active = true

    quotationAdapter
      .listSupplierQuotationsPage(
        { limit, offset },
        {
          supplierId: user.id,
          role: activeRole,
          tendersById,
        },
        controller.signal,
      )
      .then((page) => {
        if (!active) return
        setQuotations(page.items)
        setHasMore(page.hasMore)
        setError(null)
      })
      .catch((err: unknown) => {
        if (!active || controller.signal.aborted) return
        setError(
          extractAuthErrorMessage(err, 'Unable to load supplier quotations.'),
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
  }, [activeOrgId, activeRole, limit, offset, shouldSkip, tendersById, user])

  const removeDraft = useCallback(
    async (id: string) => {
      if (!user) return
      setBusyId(id)
      setError(null)
      try {
        await quotationAdapter.deleteSupplierDraft(id, user.id)
        await refresh(offset)
      } catch (err) {
        setError(
          extractAuthErrorMessage(err, 'Unable to delete draft quotation.'),
        )
      } finally {
        setBusyId(null)
      }
    },
    [offset, refresh, user],
  )

  const withdrawSubmission = useCallback(
    async (id: string) => {
      if (!user) return
      setBusyId(id)
      setError(null)
      try {
        await quotationAdapter.withdrawSupplierQuotation(id, user.id)
        await refresh(offset)
      } catch (err) {
        setError(
          extractAuthErrorMessage(err, 'Unable to withdraw quotation.'),
        )
      } finally {
        setBusyId(null)
      }
    },
    [offset, refresh, user],
  )

  return {
    quotations,
    limit,
    offset,
    hasMore,
    isLoading,
    busyId,
    error,
    refresh: () => refresh(offset),
    nextBackendPage: () => setOffset((prev) => prev + limit),
    previousBackendPage: () => setOffset((prev) => Math.max(0, prev - limit)),
    removeDraft,
    withdrawSubmission,
  }
}
